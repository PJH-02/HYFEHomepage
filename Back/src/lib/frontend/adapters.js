/* ===== 증명사진 자동 구도 (업로드할 때 원본에서 맞춰 자름) =====
   올린 원본에서 얼굴(두 눈·얼굴 폭)을 찾아, 잘 맞던 4명(김민준·한선규·신용훈·정아연) 기준으로 3:4(900×1200)를 잘라 저장한다.
   기준: 눈높이 = 사진 높이의 37.3%, 얼굴 폭 = 사진 폭의 48.75%, 눈 가운데 = 좌우 가운데.
   원본 여백이 모자라면 위·옆은 사진 배경색으로 최대 12%까지 채우고, 그보다 모자라면 조금 크게 자른다. 아래(어깨)는 비우지 않는다.
   얼굴을 못 찾으면(인식 실패·네트워크 막힘) 머리가 잘리지 않게 위쪽 기준으로 자른다. */
const PHOTO_EYE = 0.373, PHOTO_FACE = 0.4875, PHOTO_PAD = 0.12;
let photoDetectorPromise = null;
function loadPhotoDetector() {
  if (!photoDetectorPromise) {
    const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
    photoDetectorPromise = (async () => {
      const vision = await import(/* webpackIgnore: true */ base + '/vision_bundle.mjs');
      const files = await vision.FilesetResolver.forVisionTasks(base + '/wasm');
      return vision.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', delegate: 'CPU' },
        runningMode: 'IMAGE', minDetectionConfidence: 0.5,
      });
    })();
    photoDetectorPromise.catch(() => { photoDetectorPromise = null; });
  }
  return photoDetectorPromise;
}
async function detectPhotoFace(image) {
  const W = image.width, H = image.height, k = Math.min(1, 1024 / Math.max(W, H));
  const small = document.createElement('canvas');
  small.width = Math.round(W * k); small.height = Math.round(H * k);
  small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
  const detector = await Promise.race([loadPhotoDetector(), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000))]);
  const found = (detector.detect(small).detections || []).filter((d) => d.keypoints && d.keypoints.length >= 2 && d.boundingBox);
  if (!found.length) return null;
  const d = found.sort((a, b) => b.boundingBox.width - a.boundingBox.width)[0];
  const [l, r] = d.keypoints;
  const iod = Math.hypot((r.x - l.x) * W, (r.y - l.y) * H);
  return { eyeX: (l.x + r.x) / 2 * W, eyeY: (l.y + r.y) / 2 * H, faceW: (d.boundingBox.width / k + iod * PHOTO_FACE / 0.2085) / 2 };
}
async function composeProfilePhoto(file) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const W = image.width, H = image.height;
  let face = null;
  try { face = await detectPhotoFace(image); } catch (error) { face = null; }
  let rect;
  if (face && face.faceW > 8) {
    const place = (w) => { const h = w * 4 / 3; let y = face.eyeY - PHOTO_EYE * h; if (y + h > H) y = H - h; return { x: face.eyeX - w / 2, y, w, h }; };
    const fits = (r) => r.y >= -PHOTO_PAD * r.h && r.x >= -PHOTO_PAD * r.w && r.x + r.w <= W + PHOTO_PAD * r.w && r.y + r.h <= H + 0.5;
    rect = place(face.faceW / PHOTO_FACE);
    for (let i = 0; i < 80 && !fits(rect); i++) rect = place(rect.w * 0.97);
    if (!fits(rect)) face = null;
  }
  if (!face) {
    const w = Math.min(W, H * 3 / 4), h = w * 4 / 3;
    rect = { x: (W - w) / 2, y: (H - h) * 0.15, w, h };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 900; canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > W) {
    // 빈 곳은 사진 양쪽 위 모서리 색(배경)으로 채운다 — 가운데는 머리카락일 수 있어 뺀다
    const probe = document.createElement('canvas'); probe.width = 16; probe.height = 8;
    const pc = probe.getContext('2d', { willReadFrequently: true });
    const cw = Math.max(1, W * 0.12), chh = Math.max(1, H * 0.08);
    pc.drawImage(image, 0, 0, cw, chh, 0, 0, 8, 8);
    pc.drawImage(image, W - cw, 0, cw, chh, 8, 0, 8, 8);
    const px = pc.getImageData(0, 0, 16, 8).data, ch = [[], [], []];
    for (let i = 0; i < px.length; i += 4) { ch[0].push(px[i]); ch[1].push(px[i + 1]); ch[2].push(px[i + 2]); }
    const med = (a) => a.sort((m, n) => m - n)[a.length >> 1];
    ctx.fillStyle = 'rgb(' + med(ch[0]) + ',' + med(ch[1]) + ',' + med(ch[2]) + ')';
    ctx.fillRect(0, 0, 900, 1200);
  }
  const sx = Math.max(0, rect.x), sy = Math.max(0, rect.y), ex = Math.min(W, rect.x + rect.w), ey = Math.min(H, rect.y + rect.h), k = 900 / rect.w;
  ctx.drawImage(image, sx, sy, ex - sx, ey - sy, (sx - rect.x) * k, (sy - rect.y) * k, (ex - sx) * k, (ey - sy) * k);
  image.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('사진은 2MB 이하로 선택하세요.');
  const out = new File([blob], 'profile.jpg', { type: 'image/jpeg' });
  out.composed = Boolean(face);
  return out;
}
if (typeof window !== 'undefined') window.__hyfeComposePhoto = composeProfilePhoto;

function safeReturnPath(input, fallback = '/member') {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || input.includes('\\') || /[\u0000-\u001f\u007f]/.test(input)) return fallback;
  try {
    const decoded = decodeURIComponent(input);
    if (decoded.startsWith('//') || decoded.includes('\\') || /[\u0000-\u001f\u007f]/.test(decoded)) return fallback;
    const url = new URL(input, location.origin);
    if (url.origin !== location.origin || url.pathname === '/login' || url.pathname === '/member/edit' || url.pathname.startsWith('/member/edit/')) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

function markInternalNav() {
  window.__hyfeInternalNav = true;
  clearTimeout(window.__hyfeInternalNavTimer);
  window.__hyfeInternalNavTimer = setTimeout(() => { window.__hyfeInternalNav = false; }, 3000);
}

function installLiveAdapters() {
  const bootstrap = window.__HYFE_BOOTSTRAP || {};
  const hasSession = Boolean(bootstrap.session);
  let keepSession = false;
  let hasTabSession = false;
  try {
    keepSession = localStorage.getItem('hyfe_keep_session') === '1';
    hasTabSession = sessionStorage.getItem('hyfe_tab_session') === '1';
  } catch {}
  if (hasSession && !keepSession && !hasTabSession) {
    document.documentElement.style.visibility = 'hidden';
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).finally(() => {
      const protectedPath = location.pathname.startsWith('/lounge') || location.pathname.startsWith('/member/edit') || location.pathname.startsWith('/admin');
      location.replace(protectedPath ? '/' : location.href);
    });
    return;
  }
  if (hasSession && !keepSession) {
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[href]');
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const href = link.getAttribute('href') || '';
      if (href === '/logout' || href.startsWith('#')) return;
      try {
        const url = new URL(href, location.origin);
        if (url.origin === location.origin) markInternalNav();
      } catch {}
    }, true);
    document.addEventListener('submit', (event) => {
      const form = event.target;
      if (form && form.tagName === 'FORM') markInternalNav();
    }, true);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')) {
        markInternalNav();
      }
    }, true);
    // 휴대폰 · 태블릿에서는 끔: 뒤로 밀기 · 당겨서 새로고침 · 앱 전환에도 pagehide가 와서 쓰는 중에 로그아웃됐음.
    // 대신 새 탭에서 열면 위의 sessionStorage 검사가 로그아웃시키므로 '탭을 닫으면 로그아웃'은 그대로 지켜짐
    const touchDevice = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    if (!touchDevice) window.addEventListener('pagehide', () => {
      if (window.__hyfeInternalNav) return;
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/auth/logout');
      } else {
        fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {});
      }
    });
  }
  const prefetched = new Set();
  const prefetchLink = (event) => {
    const link = event.target?.closest?.('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    const raw = link.getAttribute('href') || '';
    if (!raw.startsWith('/') || raw.startsWith('//') || raw === '/logout' || raw.startsWith('/api/')) return;
    try {
      const url = new URL(raw, location.origin);
      if (url.origin !== location.origin || url.pathname === location.pathname || prefetched.has(url.pathname + url.search)) return;
      prefetched.add(url.pathname + url.search);
      const hint = document.createElement('link');
      hint.rel = 'prefetch';
      hint.href = url.pathname + url.search;
      document.head.append(hint);
    } catch {}
  };
  document.addEventListener('pointerenter', prefetchLink, true);
  document.addEventListener('focusin', prefetchLink, true);
  if (bootstrap.accessDenied) {
    const gate = document.getElementById('pageGate');
    if (gate) {
      gate.hidden = false;
      const label = gate.querySelector('span');
      if (label) label.textContent = bootstrap.accessDenied;
    }
  }
  const request = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    let payload = {};
    try { payload = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(payload.message || payload.error || '요청을 처리하지 못했습니다.');
      error.payload = payload;
      error.status = response.status;
      throw error;
    }
    return payload;
  };
  const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const showResult = (id, message, error = false) => {
    const box = document.getElementById(id);
    if (!box) { if (error) window.alert(message); return; }
    box.hidden = !message;
    box.textContent = message || '';
    box.classList.toggle('is-error', error);
  };
  const signupResult = (message, error = false) => {
    const box = document.getElementById('suResult');
    if (!box) return;
    box.hidden = !message;
    box.textContent = message || '';
    box.classList.toggle('is-error', error);
  };
  const findField = (form, name) => form ? form.querySelector('[data-f="' + name + '"]') : null;
  const fieldMessage = (form, name, message) => {
    const field = findField(form, name);
    if (!field) return;
    const helper = field.querySelector('.field__helper');
    field.classList.remove('is-ok');
    field.classList.toggle('is-error', Boolean(message));
    if (helper) { helper.hidden = !message; helper.textContent = message || ''; }
  };
  const fieldHelp = (form, name) => {
    const field = findField(form, name);
    if (!field) return;
    field.classList.remove('is-error', 'is-ok');
    const helper = field.querySelector('.field__helper');
    if (helper) { const help = helper.dataset.help || ''; helper.textContent = help; helper.hidden = !help; }
  };
  const fieldStatus = (form, name, message) => { if (message) fieldMessage(form, name, message); else fieldHelp(form, name); };
  const fieldOk = (form, name, message) => {
    const field = findField(form, name);
    if (!field) return;
    field.classList.remove('is-error');
    field.classList.add('is-ok');
    const helper = field.querySelector('.field__helper');
    if (helper) { helper.textContent = message; helper.hidden = false; }
  };
  const validEmail = (value) => value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
  document.querySelectorAll('[data-pw]').forEach((button) => {
    if (button.dataset.pwBound === '1') return;
    button.dataset.pwBound = '1';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.pw);
      if (!input) return;
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.setAttribute('aria-label', reveal ? '비밀번호 숨기기' : '비밀번호 보기');
      button.setAttribute('aria-pressed', reveal ? 'true' : 'false');
      const icon = button.querySelector('use');
      if (icon) icon.setAttribute('href', reveal ? '#i-eye-off' : '#i-eye');
    });
  });

  const login = document.getElementById('loginForm');
  const loginGate = document.getElementById('loginGate');
  const gateStatus = new URLSearchParams(location.search).get('status');
  if (loginGate && (window.__HYFE_BOOTSTRAP?.session?.role === 'PENDING_USER' || new URLSearchParams(location.search).get('gate') === '1' || gateStatus === 'forbidden')) {
    loginGate.hidden = false;
    const label = loginGate.querySelector('span');
    if (window.__HYFE_BOOTSTRAP?.session?.role === 'PENDING_USER' && label) label.textContent = '관리자 승인 후 로그인할 수 있습니다.';
    else if (gateStatus === 'forbidden' && label) label.textContent = '이 페이지를 볼 권한이 없습니다.';
  }
  const loginError = new URLSearchParams(location.search).get('error');
  if (login && loginError) showResult('loginResult', loginError === 'credentials' ? '아이디 또는 비밀번호가 올바르지 않습니다.' : '로그인 정보를 확인해 주세요.', true);
  const LOGIN_API = '/api/auth/login';
  if (login) login.addEventListener('submit', async (event) => {
    event.preventDefault();
    const loginId = document.getElementById('lgId').value.trim();
    const password = document.getElementById('lgPw').value;
    fieldMessage(login, 'lgId', loginId ? '' : '아이디를 입력하세요.');
    fieldMessage(login, 'lgPw', password ? '' : '비밀번호를 입력하세요.');
    if (!loginId || !password) return;
    try {
      const result = await request(LOGIN_API, json({ loginId, password, keep: document.getElementById('lgKeep').checked }));
      if (result.user?.role === 'PENDING_USER') {
        if (loginGate) {
          loginGate.hidden = false;
          const label = loginGate.querySelector('span');
          if (label) label.textContent = '관리자 승인 후 로그인할 수 있습니다.';
        }
        return;
      }
      const keepChecked = Boolean(document.getElementById('lgKeep')?.checked);
      try {
        sessionStorage.setItem('hyfe_tab_session', '1');
        if (keepChecked) localStorage.setItem('hyfe_keep_session', '1');
        else localStorage.removeItem('hyfe_keep_session');
      } catch {}
      // 마지막 이동은 폼 제출(페이지 이동)로: 서버가 쿠키를 심으면서 303으로 보내 주므로 휴대폰 앱 안 브라우저에서도 로그인이 유지됨
      let next;
      if (result.user?.role === 'ADMIN') next = '/admin';
      else if (result.user?.needsProfileSetup === true) next = safeReturnPath(new URLSearchParams(location.search).get('next') || '/member');
      else next = safeReturnPath(new URLSearchParams(location.search).get('next') || '/', '/');
      const navForm = document.createElement('form');
      navForm.method = 'POST';
      navForm.action = LOGIN_API;
      navForm.hidden = true;
      for (const [name, value] of [['loginId', loginId], ['password', password], ['keep', keepChecked ? '1' : '0'], ['next', next]]) {
        const input = document.createElement('input');
        input.type = 'hidden'; input.name = name; input.value = value;
        navForm.append(input);
      }
      document.body.append(navForm);
      markInternalNav();
      navForm.submit();
    } catch (error) { showResult('loginResult', error.message, true); }
  });

  const findId = document.getElementById('findIdForm');
  if (findId) findId.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = document.getElementById('fiName').value.trim();
    const email = document.getElementById('fiMail').value.trim();
    fieldMessage(findId, 'fiName', name ? '' : '이름을 입력하세요.');
    fieldMessage(findId, 'fiMail', validEmail(email) ? '' : '이메일 주소를 확인하세요.');
    if (!name || !validEmail(email)) return;
    try {
      const result = await request('/api/auth/find-id', json({ name, email }));
      showResult('fiResult', result.message || '입력한 정보와 일치하는 계정이 없거나 안내를 보낼 수 없습니다.');
    } catch (error) { showResult('fiResult', error.message, true); }
  });

  const findPassword = document.getElementById('findPwForm');
  if (findPassword) findPassword.addEventListener('submit', async (event) => {
    event.preventDefault();
    const loginId = document.getElementById('fpId').value.trim();
    const email = document.getElementById('fpMail').value.trim();
    fieldMessage(findPassword, 'fpId', loginId ? '' : '아이디를 입력하세요.');
    fieldMessage(findPassword, 'fpMail', validEmail(email) ? '' : '이메일 주소를 확인하세요.');
    if (!loginId || !validEmail(email)) return;
    try {
      const result = await request('/api/auth/password-reset/request', json({ loginId, email }));
      showResult('fpResult', result.message || '비밀번호 재설정 안내를 요청했습니다.');
    } catch (error) { showResult('fpResult', error.message, true); }
  });
  const resetPassword = document.getElementById('resetPwForm');
  if (resetPassword) resetPassword.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = document.getElementById('rpPassword').value;
    const confirmation = document.getElementById('rpPasswordConfirm').value;
    const valid = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
    fieldMessage(resetPassword, 'rpPassword', valid ? '' : '영문 · 숫자를 섞어 8자 이상으로 입력하세요.');
    fieldMessage(resetPassword, 'rpPasswordConfirm', confirmation && confirmation === password ? '' : '비밀번호가 서로 다릅니다.');
    if (!valid || confirmation !== password) return;
    const token = new URLSearchParams(location.search).get('token') || '';
    try {
      const result = await request('/api/auth/password-reset/confirm', json({ token, password, passwordConfirm: confirmation }));
      showResult('rpResult', result.message || '비밀번호를 변경했습니다.');
    } catch (error) { showResult('rpResult', error.message, true); }
  });

  const signup = document.getElementById('signupForm');
  const idCheck = document.getElementById('suIdCheck');
  const suId = document.getElementById('suId');
  let checkedLoginId = '';
  let idCheckVersion = 0;
  const idFormatMessage = '영문 · 숫자 4~16자로 입력하세요.';
  const idTakenMessage = '이미 쓰는 아이디입니다. 다른 아이디를 입력하세요.';
  const idAvailableMessage = '쓸 수 있는 아이디입니다.';
  if (idCheck && signup) idCheck.addEventListener('click', async () => {
    const loginId = suId.value.trim();
    if (!/^[A-Za-z0-9]{4,16}$/.test(loginId)) {
      checkedLoginId = '';
      fieldMessage(signup, 'suId', idFormatMessage);
      return;
    }
    const requestVersion = ++idCheckVersion;
    idCheck.disabled = true;
    try {
      const result = await request('/api/auth/check-login-id?' + new URLSearchParams({ loginId }));
      if (requestVersion !== idCheckVersion || !suId || suId.value.trim() !== loginId) return;
      if (result.ok === false) throw new Error(result.message || '아이디를 확인하지 못했습니다.');
      if (result.available) {
        checkedLoginId = loginId;
        fieldOk(signup, 'suId', idAvailableMessage);
      } else {
        checkedLoginId = '';
        fieldMessage(signup, 'suId', idTakenMessage);
      }
    } catch (error) {
      if (requestVersion === idCheckVersion) {
        checkedLoginId = '';
        fieldMessage(signup, 'suId', error.message || '아이디를 확인하지 못했습니다.');
      }
    } finally { idCheck.disabled = false; }
  });
  if (suId) suId.addEventListener('input', () => {
    idCheckVersion++;
    checkedLoginId = '';
    const field = findField(signup, 'suId');
    if (!field) return;
    field.classList.remove('is-ok');
    if (!field.classList.contains('is-error')) fieldHelp(signup, 'suId');
  });
  if (signup) {
    let signupSubmitting = false;
    const isValidPassword = (value) => value.length >= 8 && value.length <= 128 && /[A-Za-z]/.test(value) && /\d/.test(value);
    const passwordRuleMessage = '영문 · 숫자를 섞어 8자 이상 입력하세요.';
    const validatePassword = () => {
      const password = document.getElementById('suPw').value;
      if (password && !isValidPassword(password)) fieldMessage(signup, 'suPw', passwordRuleMessage);
      else fieldHelp(signup, 'suPw');
    };
    const confirmMismatch = () => {
      const password = document.getElementById('suPw').value;
      const confirmation = document.getElementById('suPw2').value;
      if (confirmation && confirmation !== password) fieldMessage(signup, 'suPw2', '비밀번호가 서로 다릅니다.');
      else fieldHelp(signup, 'suPw2');
    };
    const suPwInput = document.getElementById('suPw');
    if (suPwInput) {
      suPwInput.addEventListener('input', validatePassword);
      suPwInput.addEventListener('blur', validatePassword);
    }
    ['suPw', 'suPw2'].forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', confirmMismatch);
      input.addEventListener('blur', confirmMismatch);
    });
    signup.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (signupSubmitting) return;
      const name = document.getElementById('suName').value.trim();
      const cohortValue = document.getElementById('suGen').value;
      const cohort = Number(cohortValue);
      const currentCohort = Number(window.__HYFE_BOOTSTRAP?.latestCohort);
      const cohortValid = cohortValue !== '' && Number.isInteger(cohort) && cohort >= 0 && (!Number.isFinite(currentCohort) || cohort <= currentCohort);
      const team = document.getElementById('suTeam').value;
      const loginId = document.getElementById('suId').value.trim();
      const password = document.getElementById('suPw').value;
      const passwordConfirm = document.getElementById('suPw2').value;
      const email = document.getElementById('suMail').value.trim();
      const checks = [
        ['suName', name.length < 2 || name.length > 20 ? '이름은 2~20자로 입력하세요.' : ''],
        ['suGen', cohortValid ? '' : '입회 기수를 고르세요.'],
        ['suTeam', team ? '' : '팀을 고르세요.'],
        ['suId', !/^[A-Za-z0-9]{4,16}$/.test(loginId) ? idFormatMessage : checkedLoginId === loginId ? '' : '아이디 중복 확인을 눌러 주세요.'],
        ['suPw', isValidPassword(password) ? '' : passwordRuleMessage],
        ['suPw2', passwordConfirm && passwordConfirm === password ? '' : '비밀번호가 서로 다릅니다.'],
        ['suMail', validEmail(email) ? '' : '이메일 주소를 확인하세요.'],
      ];
      checks.forEach(([key, message]) => fieldStatus(signup, key, message));
      const privacyConsent = document.getElementById('suAgree').checked;
      const publicConsent = document.getElementById('suPublicConsent')?.checked === true;
      const consentError = document.getElementById('suAgreeErr');
      if (consentError) {
        consentError.hidden = privacyConsent;
        consentError.textContent = privacyConsent ? '' : '개인정보 수집 · 이용에 동의해야 신청할 수 있습니다.';
      }
      if (checks.some(([, message]) => message) || !privacyConsent) { signupResult(''); return; }
      signupSubmitting = true;
      const submitButton = signup.querySelector('.auth-submit');
      if (submitButton) submitButton.disabled = true;
      try {
        const result = await request('/api/auth/signup', json({ name, cohort, team, loginId, password, passwordConfirm, email, privacyConsent, publicConsent }));
        if (result.ok !== true || !result.application || typeof result.application.id !== 'string' || !result.application.id.trim() || result.application.loginId !== loginId || result.application.status !== 'PENDING') {
          signupResult('가입 신청 저장을 확인하지 못했습니다. 관리자에게 아이디로 신청 여부를 확인해 주세요.', true);
          if (submitButton) submitButton.disabled = false;
          return;
        }
        // 시안(Front/design)과 같은 구성: 굵은 첫 줄 + 줄바꿈한 안내 (고정 문구라 innerHTML 안전)
        const doneBox = document.getElementById('suResult');
        if (doneBox) { doneBox.hidden = false; doneBox.classList.remove('is-error'); doneBox.innerHTML = '<b>가입 신청이 완료되었습니다.</b><br>관리자가 승인하면 로그인할 수 있습니다.'; }
        signup.querySelectorAll('input:not([type=checkbox]), select, .auth-check').forEach((element) => { element.disabled = true; });
        const submit = signup.querySelector('.auth-submit');
        if (submit) submit.disabled = true;
      } catch (error) {
        if (submitButton) submitButton.disabled = false;
        const payload = error.payload || {};
        const fieldErrors = payload.fieldErrors || {};
        const fieldNames = { name: 'suName', loginId: 'suId', password: 'suPw', passwordConfirm: 'suPw2', team: 'suTeam', cohort: 'suGen', email: 'suMail' };
        for (const [key, message] of Object.entries(fieldErrors)) {
          if (typeof message !== 'string' || !message) continue;
          if (key === 'privacyConsent') {
            const consent = document.getElementById('suAgreeErr');
            if (consent) { consent.hidden = false; consent.textContent = message; }
          } else if (fieldNames[key]) fieldMessage(signup, fieldNames[key], message);
        }
        signupResult(payload.message || error.message || '가입 신청을 처리하지 못했습니다.', true);
      } finally { signupSubmitting = false; }
    });
  }

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('a[href="/logout"]');
    if (!link) return;
    event.preventDefault();
    try {
      sessionStorage.removeItem('hyfe_tab_session');
      localStorage.removeItem('hyfe_keep_session');
    } catch {}
    try { await request('/api/auth/logout', { method: 'POST' }); } catch {}
    const protectedPath = location.pathname.startsWith('/lounge') || location.pathname.startsWith('/member/edit') || location.pathname.startsWith('/admin');
    location.assign(protectedPath ? '/' : location.href);
  }, true);

  if (typeof APPLY !== 'undefined' && typeof apBody !== 'undefined' && location.pathname === '/admin' && window.__HYFE_BOOTSTRAP?.session?.role === 'ADMIN') {
    let adminUsersRequest = null;
    const toApplicationRows = rows => rows.map(user => {
      const date = new Date(user.createdAt);
      const at = Number.isFinite(date.getTime()) ? new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(5, 10).replace('-', '.') : '';
      const teams = { DERIVATIVES: 'Derivatives', QUANT: 'Quant', IBD: 'IBD', RESEARCH: 'Research', CORP_FINANCE: 'Corporate Finance', CORP_ANALYSIS: 'Corporate Analysis', DATA_MINING: 'Data Mining' };
      return { id: user.id, loginId: user.loginId, name: user.name, gen: user.cohort, team: teams[String(user.team || '').toUpperCase()] || user.team || '', at, s: user.rejectedAt ? 'no' : user.role === 'PENDING_USER' ? 'wait' : 'ok' };
    });
    const refreshAdminUsers = async () => {
      if (document.visibilityState === 'hidden') return;
      if (adminUsersRequest) return adminUsersRequest;
      adminUsersRequest = request('/api/admin/users').then(data => {
        if (data.ok !== true || !Array.isArray(data.users)) throw new Error('회원 목록 응답을 확인할 수 없습니다.');
        showResult('adminResult', '');
        APPLY.splice(0, APPLY.length, ...toApplicationRows(data.users));
        if (typeof renderAp === 'function') renderAp();
        const counter = document.getElementById('pendingN');
        if (counter) counter.textContent = String(APPLY.filter(row => row.s === 'wait').length);
        document.dispatchEvent(new CustomEvent('hyfe:admin-users-updated', { detail: data.users }));
      }).catch(() => { showResult('adminResult', '회원 목록을 새로고침하지 못했습니다. 기존 목록을 유지합니다.', true); }).finally(() => { adminUsersRequest = null; });
      return adminUsersRequest;
    };
    void refreshAdminUsers();
    window.addEventListener('focus', () => void refreshAdminUsers());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refreshAdminUsers(); });
    document.addEventListener('click', event => { if (event.target.closest('[data-admin-refresh]')) void refreshAdminUsers(); });
    document.addEventListener('hyfe:admin-users-updated', event => {
      const rows = event.detail;
      if (!Array.isArray(rows)) return;
      APPLY.splice(0, APPLY.length, ...toApplicationRows(rows));
      if (typeof renderAp === 'function') renderAp();
    });
    apBody.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-ap]');
      if (!button) return;
      button.disabled = true;
      const action = button.dataset.ap === 'ok' ? 'approve' : 'reject';
      try {
        const result = await request('/api/admin/users/' + encodeURIComponent(button.dataset.id) + '/' + action, action === 'reject' ? json({ reason: '관리자 반려' }) : { method: 'POST' });
        if (result.ok !== true) throw new Error('변경 결과를 확인하지 못했습니다. 회원 목록을 새로고침해 확인해 주세요.');
        await refreshAdminUsers();
      }
      catch (error) { button.disabled = false; showResult('adminResult', error.message, true); }
    });
  }
  if (window.__HYFE_BOOTSTRAP?.session?.role === 'ADMIN' && location.pathname !== '/admin' && document.getElementById('pendingN')) {
    fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' }).then(response => response.json()).then(data => {
      const count = data?.user?.pendingApprovalCount;
      if (Number.isInteger(count)) document.getElementById('pendingN').textContent = String(count);
    }).catch(() => {});
  }
  if (typeof rptBody !== 'undefined') rptBody.addEventListener('change', async (event) => {
    const select = event.target.closest('.rpt-scope');
    if (!select) return;
    select.disabled = true;
    try {
      await request('/api/admin/reports/' + encodeURIComponent(select.dataset.no) + '/visibility', { ...json({ visibility: select.value === 'public' ? 'PUBLIC' : 'PRIVATE' }), method: 'PATCH' });
      const record = RPT.find((row) => String(row.id ?? row.no) === select.dataset.no);
      if (record) record.scope = select.value;
    } catch (error) { const empty = document.getElementById('rptEmpty'); if (empty) { empty.hidden = false; empty.textContent = error.message; } renderRpt(); }
    finally { select.disabled = false; }
  });
  installSearchFormGuards();
  const profileReady = installProfileEditor();
  applyConfiguredBanners();
  window.__HYFE_DATA_READY = Promise.all([profileReady, installLiveBoardSearch(), installLiveSchedule(), installLiveReportSearch()]);
}

function applyConfiguredBanners() {
  const targets = { home: ['hero'], about: ['aboutHero'], curriculum: ['curHero'], history: ['histHero'], reports: ['rptHero'], alumni: ['alumniHero'], recruiting: ['recHero'], 'member-team': ['memberHero'], 'interview-review': ['ivHero'], auth: ['loginHero', 'signupHero', 'findIdHero', 'findPwHero'], admin: ['adminHero'] };
  const rules = [];
  for (const banner of window.__HYFE_BOOTSTRAP?.bannerOverrides || []) {
    const opacity = Number(banner.overlayOpacity);
    for (const id of targets[banner.pageKey] || []) {
      const element = document.getElementById(id);
      if (!element) continue;
      if (banner.altText) element.setAttribute('aria-description', String(banner.altText));
      if (Number.isFinite(opacity)) rules.push('#' + id + '::after{opacity:' + Math.min(0.9, Math.max(0, opacity)).toFixed(3) + '!important}');
    }
  }
  if (rules.length) {
    const style = document.createElement('style');
    style.dataset.hyfeBanners = 'configured';
    style.textContent = rules.join('\n');
    document.head.append(style);
  }
}

function installSearchFormGuards() {
  ['ivQ', 'csQ'].forEach((id) => {
    const input = document.getElementById(id);
    const form = input && input.closest('form');
    if (form) form.addEventListener('submit', (event) => event.preventDefault());
  });
}

function installProfileEditor() {
  if (location.pathname !== '/member/edit') return;
  const form = document.getElementById('editForm');
  if (!form) return;
  const bootstrap = window.__HYFE_BOOTSTRAP || {};
  // This route always edits the current session owner's own profile.
  const admin = false;
  const setupMode = new URLSearchParams(location.search).get('setup') === '1' || window.__HYFE_BOOTSTRAP?.session?.needsProfileSetup === true;
  const studentYear = document.getElementById('eStudentYear');
  const currentKoreanYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date()));
  if (studentYear) studentYear.innerHTML = '<option value="">선택 안 함</option>' + Array.from({ length: currentKoreanYear - 1949 }, (_, index) => currentKoreanYear - index).map((year) => '<option value="' + year + '">' + String(year).slice(-2) + '학번</option>').join('');
  let profileId = bootstrap.session && bootstrap.session.id;
  let selectedProfile = null;
  let photoPreview = '';
  const api = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || payload.error || '요청을 처리하지 못했습니다.');
    return payload.profile || payload;
  };
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MEMBER_TEAM_LABELS = { DERIVATIVES: '파생', QUANT: '퀀트', IBD: 'IBD', RESEARCH: '리서치', CORP_FINANCE: '기업금융', CORP_ANALYSIS: '기업분석', DATA_MINING: '데이터마이닝' };
  const fillCard = (profile) => {
    const card = document.getElementById('editCard');
    if (!card) return;
    const photo = photoPreview || profile.photoUrl;
    card.innerHTML = '<div class="person__photo">' + (photo ? '<img src="' + escapeHtml(photo) + '" alt="">' : '<svg viewBox="0 0 100 110" aria-hidden="true"><circle cx="50" cy="38" r="22"/><path d="M8 110c4-26 22-40 42-40s38 14 42 40z"/></svg>') +
      '</div><div class="person__info"><p class="person__name">' + escapeHtml(profile.name) + '</p><p class="person__gen">' + escapeHtml(profile.cohort == null ? '기수 미등록' : profile.cohort + '기') + '</p><p class="person__role">' + escapeHtml(profile.roleTitle || MEMBER_TEAM_LABELS[profile.team] || '') + '</p><p class="person__dept">' + escapeHtml([profile.department || '', profile.studentYear ? (String(profile.studentYear).slice(-2) + '학번') : ''].filter(Boolean).join(' · ')) + '</p>' +
      careerHtml(profile.careers) + '</div>';
  };
  const careerHtml = (careers) => {
    if (!Array.isArray(careers)) return '';
    const full = careers.filter((item) => item.type === 'full');
    const intern = careers.filter((item) => item.type === 'intern');
    return '<div class="person__careers">' + [['full', '정규직', full], ['intern', '인턴', intern]].map(([type, label, rows]) =>
      rows.length ? '<p class="pc__k">' + label + '</p><ul>' + rows.map((item) => '<li>' + escapeHtml(item.org) + '</li>').join('') + '</ul>' : '').join('') + '</div>';
  };
  const careerRow = (career = { org: '', type: 'intern' }) => '<div class="career-row"><input class="field__control" value="' + escapeHtml(career.org) + '" placeholder="예: 한국투자파트너스 투자지원실" aria-label="기관 · 부서"><select class="field__control" aria-label="구분"><option value="intern"' + (career.type === 'intern' ? ' selected' : '') + '>인턴</option><option value="full"' + (career.type === 'full' ? ' selected' : '') + '>정규직</option></select><button type="button" aria-label="이 경력 삭제">×</button></div>';
  const readCareers = () => [...document.querySelectorAll('#eCareers .career-row')].map((row) => ({
    org: row.querySelector('input').value.trim(),
    type: row.querySelector('select').value,
  })).filter((career) => career.org);
  const validateDepartment = () => {
    const input = document.getElementById('eDept');
    const value = input.value.trim();
    const invalid = value.length > 120 || /[\u0000-\u001f\u007f<>]/.test(value) || (value && !/[가-힣A-Za-z]/.test(value));
    const helper = document.getElementById('eDeptError');
    if (helper) helper.hidden = !invalid;
    input.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    input.closest('.field')?.classList.toggle('is-error', Boolean(invalid));
    return !invalid;
  };
  const teamSelect = document.getElementById('eTeam');
  const preview = () => {
    if (!selectedProfile) return;
    fillCard({ ...selectedProfile, name: document.getElementById('eName').value, cohort: document.getElementById('eGen').value, roleTitle: document.getElementById('eRole').value, team: teamSelect ? teamSelect.value : selectedProfile.team, department: document.getElementById('eDept').value, studentYear: studentYear?.value ? Number(studentYear.value) : null, careers: readCareers() });
  };
  const loadProfile = async () => {
    if (!profileId) { const button = form.querySelector('button[type=submit]'); if (button) button.disabled = false; return; }
    const base = admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) : '/api/profile/me';
    try {
      selectedProfile = await api(base);
      if (!selectedProfile || !selectedProfile.id) {
        selectedProfile = {
          id: profileId || '', userId: bootstrap.session?.id || '',
          name: bootstrap.session?.name || '', cohort: bootstrap.session?.cohort ?? '',
          team: selectedProfile?.team ?? '',
          roleTitle: '', department: '', careers: [], photoUrl: '', publicConsentAt: null,
        };
      }
      document.getElementById('eName').value = selectedProfile.name || '';
      document.getElementById('eGen').value = selectedProfile.cohort ?? '';
      document.getElementById('eRole').value = selectedProfile.roleTitle || '';
      if (teamSelect) teamSelect.value = selectedProfile.team || '';
      document.getElementById('eDept').value = selectedProfile.department || '';
      if (studentYear) studentYear.value = selectedProfile.studentYear == null ? '' : String(selectedProfile.studentYear);
      document.getElementById('eConsent').checked = Boolean(selectedProfile.publicConsentAt ?? selectedProfile.publicConsent);
      const careers = document.getElementById('eCareers');
      careers.innerHTML = (selectedProfile.careers || []).map(careerRow).join('');
      document.getElementById('eGen').disabled = !admin;
      document.getElementById('eRole').disabled = !admin;
      fillCard(selectedProfile);
      markClean();
    } catch (error) {
      const button = form.querySelector('button[type=submit]');
      if (button) button.disabled = false;   // 불러오기 실패 시에는 예전처럼 저장 버튼을 막지 않음
      const saved = document.getElementById('eSaved');
      saved.hidden = false;
      saved.textContent = error.message;
      saved.classList.add('is-error');
    }
  };
  const selector = document.getElementById('eWho');
  if (selector) {
    const row = selector.closest('.edit__row');
    row?.setAttribute('hidden', '');
    row?.setAttribute('inert', '');
    row?.setAttribute('aria-hidden', 'true');
    row?.setAttribute('style', 'display:none !important');
    selector.closest('.field')?.setAttribute('hidden', '');
    selector.value = profileId || '';
  }
  const setupBanner = document.getElementById('profileSetupNotice');
  if (setupMode && setupBanner) setupBanner.hidden = false;
  document.getElementById('eAdd')?.addEventListener('click', () => { document.getElementById('eCareers').insertAdjacentHTML('beforeend', careerRow()); preview(); checkDirty(); });
  document.getElementById('eCareers')?.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) { button.closest('.career-row').remove(); preview(); checkDirty(); }
  });
  // 바뀐 게 없으면 저장하기 비활성, 바뀌면 활성, 저장하면 다시 비활성 + 아래 연한 '저장되었습니다.'
  const submitButton = form.querySelector('button[type=submit]');
  const snapshot = () => JSON.stringify([
    document.getElementById('eName').value, document.getElementById('eGen').value, document.getElementById('eRole').value, teamSelect?.value || '', document.getElementById('eDept').value, studentYear?.value || '',
    document.getElementById('eConsent').checked, document.getElementById('ePhoto')?.files.length || 0,
    [...document.querySelectorAll('#eCareers .career-row')].map((row) => [row.querySelector('input').value.trim(), row.querySelector('select').value]).filter((career) => career[0]),
  ]);
  let baseline = null;
  const markClean = () => { baseline = snapshot(); if (submitButton) submitButton.disabled = !setupMode; };
  const checkDirty = () => {
    if (baseline === null || !submitButton) return;
    const dirty = snapshot() !== baseline;
    submitButton.disabled = !dirty && !setupMode;
    if (dirty) { const saved = document.getElementById('eSaved'); if (saved && !saved.classList.contains('is-error')) saved.hidden = true; }
  };
  if (submitButton) submitButton.disabled = !setupMode;
  form.addEventListener('input', () => { validateDepartment(); preview(); checkDirty(); });
  form.addEventListener('change', () => { preview(); checkDirty(); });
  let composedPhoto = null;
  document.getElementById('ePhoto')?.addEventListener('change', () => {
    const file = document.getElementById('ePhoto').files[0];
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    photoPreview = '';
    composedPhoto = null;
    if (!file) { preview(); return; }
    // 올리기 전에 얼굴 기준으로 구도를 맞춘 결과를 카드에 바로 보여 준다
    const job = composeProfilePhoto(file);
    composedPhoto = job;
    job.then((photo) => {
      if (composedPhoto !== job) return;
      photoPreview = URL.createObjectURL(photo);
      preview();
    }).catch(() => {});
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateDepartment()) return;
    const departmentValue = document.getElementById('eDept').value.trim();
    if (setupMode && (!document.getElementById('eName').value.trim() || !departmentValue)) {
      const helper = document.getElementById('eDeptError');
      if (helper) { helper.hidden = false; helper.textContent = '이름과 학과를 입력해 주세요.'; }
      document.getElementById('eDept').setAttribute('aria-invalid', 'true');
      return;
    }
    const saved = document.getElementById('eSaved');
    saved.hidden = true;
    saved.classList.remove('is-error');
    const payload = {
      name: document.getElementById('eName').value.trim(),
      team: teamSelect ? (teamSelect.value || null) : undefined,
      department: departmentValue,
      studentYear: studentYear?.value ? Number(studentYear.value) : null,
      careers: readCareers(),
      publicConsent: document.getElementById('eConsent').checked,
    };
    if (setupMode) payload.completeSetup = true;
    if (admin) {
      payload.cohort = document.getElementById('eGen').value === '' ? null : Number(document.getElementById('eGen').value);
      payload.roleTitle = document.getElementById('eRole').value.trim();
    }
    try {
      const base = admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) : '/api/profile/me';
      await api(base, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const file = document.getElementById('ePhoto').files[0];
      if (file) {
        const photo = await (composedPhoto || composeProfilePhoto(file));
        const data = new FormData();
        data.append('photo', photo);
        if (photo.composed) data.append('composed', '1');
        const photoBase = admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) + '/photo' : '/api/profile/me/photo';
        await api(photoBase, { method: 'POST', body: data });
      }
      selectedProfile = await api(admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) : '/api/profile/me');
      fillCard(selectedProfile);
      const photoInput = document.getElementById('ePhoto');
      if (photoInput) photoInput.value = '';
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      photoPreview = '';
      composedPhoto = null;
      markClean();
      saved.hidden = false;
      saved.textContent = '저장되었습니다.';
      if (setupMode) {
        const target = safeReturnPath(new URLSearchParams(location.search).get('next') || '/member');
        markInternalNav();
        window.location.assign(target);
      }
    } catch (error) {
      saved.hidden = false;
      saved.textContent = error.message;
      saved.classList.add('is-error');
    }
  });
  return loadProfile();
}

function installLiveBoardSearch() {
  const path = location.pathname;
  const prefix = path === '/lounge/interviews' ? 'iv' : path === '/lounge/case-study' ? 'cs' : null;
  if (!prefix || !window.__HYFE_BOOTSTRAP?.session || window.__HYFE_BOOTSTRAP.accessDenied) return;
  const input = document.getElementById(prefix + 'Q'), scope = document.getElementById(prefix + 'Scope');
  const filters = document.getElementById(prefix + 'Type'), list = document.getElementById(prefix + 'List');
  const empty = document.getElementById(prefix + 'Empty'), defaultEmpty = empty?.textContent;
  const rows = prefix === 'iv' ? IV : CASES;
  let internal = false, controller, version = 0, page = 0, total = 0, loading = false, timer;
  const redraw = () => { internal = true; input.dispatchEvent(new Event('input')); internal = false; };
  const observer = new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting) && !loading && rows.length < total) void load(false);
  }, { rootMargin: '250px' });
  const load = async (reset) => {
    if (!reset && loading) return;
    if (reset) { controller?.abort(); controller = new AbortController(); version++; page = 0; }
    const requestVersion = version, nextPage = reset ? 1 : page + 1;
    loading = true;
    const params = new URLSearchParams({ q: input.value.trim(), scope: scope.value, page: String(nextPage), pageSize: '50' });
    const selected = filters?.querySelector('[aria-pressed="true"]')?.dataset.t || 'all';
    if (prefix === 'iv' && selected !== 'all') params.set('type', selected === '인턴' ? 'intern' : selected === '정규직' ? 'full' : selected);
    try {
      const response = await fetch('/api/lounge/' + (prefix === 'iv' ? 'interviews' : 'case-study') + '?' + params, { signal: controller.signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '검색 결과를 불러오지 못했습니다.');
      if (requestVersion !== version) return;
      const records = Array.isArray(data.records) ? data.records : [];
      if (reset) rows.splice(0, rows.length, ...records); else rows.push(...records);
      total = Number(data.total) || 0; page = nextPage;
      if (empty) empty.textContent = defaultEmpty;
      redraw();
      observer.disconnect();
      if (list.lastElementChild && rows.length < total && records.length) observer.observe(list.lastElementChild);
    } catch (error) {
      if (error.name !== 'AbortError' && requestVersion === version && empty) { empty.hidden = false; empty.textContent = error.message; }
    } finally { if (requestVersion === version) loading = false; }
  };
  const queue = () => { if (internal) return; clearTimeout(timer); timer = setTimeout(() => void load(true), 200); };
  input.addEventListener('input', queue);
  scope.addEventListener('change', queue);
  filters?.addEventListener('click', queue);
  return load(true);
}

function installLiveReportSearch() {
  if (location.pathname !== '/reports' || typeof RPT === 'undefined') return;
  const tabs = document.getElementById('rptTabs'), segment = document.getElementById('rptSeg');
  const input = document.getElementById('rptQ'), empty = document.getElementById('rptEmpty');
  const pager = document.querySelector('.rpt-pages ol');
  const defaultEmpty = empty.innerHTML;
  const initial = new URLSearchParams(location.search);
  const teams = { RESEARCH: 'Research', DERIVATIVES: 'Derivatives', QUANT: 'Quant', IBD: 'IBD' };
  const initialTeam = teams[(initial.get('team') || '').toUpperCase()];
  if (initialTeam) rptTeam = initialTeam;
  const SUBKIND_LABELS = { corporate: '기업', company: '기업', '기업': '기업', industry: '산업', '산업': '산업', ipo: 'IPO', 'm&a': 'M&A', macro: '매크로', '매크로': '매크로', product: '상품', '상품': '상품', ap: 'AP', mm: 'MM', fe: 'FE', other: '기타', '기타': '기타' };
  const initialKind = initial.get('subKind');
  if (initialKind) rptKind = SUBKIND_LABELS[initialKind.trim().toLowerCase()] || initialKind;
  if (initial.has('q')) input.value = initial.get('q');
  renderRpt();
  let controller, version = 0, page = 1, timer;
  const pageLink = (label, target, current) => {
    const li = document.createElement('li');
    const control = document.createElement(target ? 'a' : 'span');
    control.textContent = label;
    if (target) { control.href = '#'; control.dataset.page = String(target); }
    else control.setAttribute('aria-disabled', 'true');
    if (current) control.setAttribute('aria-current', 'page');
    li.append(control); return li;
  };
  const load = async (target = 1) => {
    controller?.abort(); controller = new AbortController(); const requestVersion = ++version;
    const params = new URLSearchParams({ q: input.value.trim(), page: String(target), pageSize: '12' });
    if (rptTeam !== 'all') params.set('team', rptTeam);
    if (rptKind !== 'all') params.set('subKind', rptKind);
    if (initial.get('category')) params.set('category', initial.get('category'));
    try {
      const response = await fetch('/api/reports?' + params, { signal: controller.signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.message || '리포트를 불러오지 못했습니다.');
      if (requestVersion !== version) return;
      RPT.splice(0, RPT.length, ...(data.records || []));
      const counts = data.teamCounts || {};
      BOOTSTRAP.reportCounts = Object.fromEntries(Object.entries(teams).map(([key, value]) => [value, Number(counts[key]) || 0]));
      BOOTSTRAP.reportCounts.all = Object.values(counts).reduce((sum, count) => sum + Number(count), 0);
      empty.innerHTML = defaultEmpty; renderRpt(); page = data.page;
      const last = Math.max(1, Number(data.totalPages) || 1), first = Math.max(1, Math.min(page - 2, last - 4));
      const nodes = [pageLink('‹', page > 1 ? page - 1 : null)];
      for (let value = first; value <= Math.min(last, first + 4); value++) nodes.push(pageLink(String(value), value, value === page));
      nodes.push(pageLink('›', page < last ? page + 1 : null)); pager.replaceChildren(...nodes);
      const url = new URL(location.href); url.search = '';
      if (input.value.trim()) url.searchParams.set('q', input.value.trim());
      if (rptTeam !== 'all') url.searchParams.set('team', rptTeam);
      if (rptKind !== 'all') url.searchParams.set('subKind', rptKind);
      if (initial.get('category')) url.searchParams.set('category', initial.get('category'));
      if (page > 1) url.searchParams.set('page', String(page));
      history.replaceState(null, '', url);
      const returnTo = location.pathname + location.search;
      document.querySelectorAll('#rptBody a.table__title[href^="/reports/"]').forEach((anchor) => {
        const link = new URL(anchor.getAttribute('href'), location.origin);
        link.searchParams.set('returnTo', returnTo);
        anchor.setAttribute('href', link.pathname + link.search);
      });
    } catch (error) { if (error.name !== 'AbortError' && requestVersion === version) { empty.hidden = false; empty.textContent = error.message; } }
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => void load(1), 200); });
  tabs.addEventListener('click', event => { if (event.target.closest('[data-team]')) void load(1); });
  segment.addEventListener('click', event => { if (event.target.closest('[data-kind]')) void load(1); });
  pager.addEventListener('click', event => { const link = event.target.closest('[data-page]'); if (link) { event.preventDefault(); void load(Number(link.dataset.page)); } });
  return load(Math.max(1, Math.floor(Number(initial.get('page')) || 1)));
}
function installLiveSchedule() {
  if (!['/lounge', '/lounge/schedule'].includes(location.pathname) || !window.__HYFE_BOOTSTRAP?.session) return;
  const kstParts = (iso) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(part => [part.type, part.value]));
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdminUser = window.__HYFE_BOOTSTRAP?.session?.role === 'ADMIN';
  let controller, version = 0;

  const attachAdminButtons = () => {
    if (!isAdminUser) return;
    const listEl = document.getElementById('schList');
    if (!listEl) return;
    listEl.querySelectorAll('li.sch-item[data-id]').forEach((li) => {
      if (li.querySelector('.sch-item__actions')) return;
      const record = SCH.find((item) => item.id === li.dataset.id);
      if (!record || record.sourcePostId || (!record.editId && !record.siteRecurring)) return;
      const actions = document.createElement('span');
      actions.className = 'sch-item__actions sch-admin-only';
      // 정기 세션(사이트 설정)은 수정 없이 삭제만
      actions.innerHTML = (record.editId ? '<button type="button" class="sch-item__act" data-sch-edit="' + escapeHtml(record.id) + '">수정</button>' : '') +
        '<button type="button" class="sch-item__act sch-item__act--del" data-sch-del="' + escapeHtml(record.id) + '">삭제</button>';
      const teamEl = li.querySelector('.sch-item__team');
      if (teamEl) teamEl.append(actions);
      else li.append(actions);
    });
  };

  const load = async () => {
    controller?.abort(); controller = new AbortController(); const requestVersion = ++version;
    try {
      const month = String(schY).padStart(4, '0') + '-' + String(schM + 1).padStart(2, '0');
      const response = await fetch('/api/lounge/schedule?' + new URLSearchParams({ month }), { signal: controller.signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '일정을 불러오지 못했습니다.');
      if (requestVersion !== version) return;
      const teams = { ALL: 'all', DERIVATIVES: 'Derivatives', QUANT: 'Quant', IBD: 'IBD', RESEARCH: 'Research' };
      const records = (data.events || []).map(event => {
        const parts = kstParts(event.startsAt);
        const endParts = event.endsAt ? kstParts(event.endsAt) : null;
        const linked = (window.__HYFE_BOOTSTRAP.cases || []).find(item => item.id === event.sourcePostId);
        return {
          id: event.id,
          editId: event.baseId || (event.siteRecurring ? null : event.id),
          sourcePostId: event.sourcePostId || null,
          siteRecurring: Boolean(event.siteRecurring),
          scope: event.scope || 'ALL',
          startsAt: event.startsAt,
          endsAt: event.endsAt || null,
          endTime: endParts ? endParts.hour + ':' + endParts.minute : '',
          description: event.description || '',
          recurrence: event.recurrence || null,
          d: parts.year + '-' + parts.month + '-' + parts.day,
          t: parts.hour + ':' + parts.minute,
          team: event.sourcePostId ? 'cs' : teams[event.scope] || 'all',
          w: event.title,
          who: linked?.by || '',
          presenters: linked?.presenters || [],
        };
      });
      SCH.splice(0, SCH.length, ...records); renderSch();
      attachAdminButtons();
    } catch (error) {
      if (error.name !== 'AbortError' && requestVersion === version) {
        const row = document.createElement('li'); row.className = 'sch-empty'; row.textContent = error.message;
        document.getElementById('schList').replaceChildren(row);
      }
    }
  };

  if (isAdminUser) {
    const listEl = document.getElementById('schList');
    if (listEl) new MutationObserver(() => attachAdminButtons()).observe(listEl, { childList: true });

    const editorPanel = document.getElementById('schEditorPanel');
    const editorHeading = document.getElementById('schEditorHeading');
    const editForm = document.getElementById('schEditForm');
    const dateInput = document.getElementById('schDate');
    const startInput = document.getElementById('schStartTime');
    const endInput = document.getElementById('schEndTime');
    const scopeInput = document.getElementById('schScope');
    const titleInput = document.getElementById('schInputTitle');
    const descInput = document.getElementById('schDesc');
    const recurInput = document.getElementById('schRecur');
    const formMsg = document.getElementById('schFormMsg');
    const saveBtn = document.getElementById('schSaveBtn');

    const bulkPanel = document.getElementById('schBulkPanel');
    const bulkText = document.getElementById('schBulkText');
    const bulkPreview = document.getElementById('schBulkPreview');
    const bulkSummary = document.getElementById('schBulkSummary');
    const bulkSubmit = document.getElementById('schBulkSubmit');
    const bulkMsg = document.getElementById('schBulkMsg');

    let editingId = null;

    const showMsg = (el, text, isError = false) => {
      if (!el) return;
      el.hidden = !text;
      el.textContent = text || '';
      el.classList.toggle('is-error', isError);
    };

    const openEditor = (record = null) => {
      if (!editorPanel) return;
      if (bulkPanel) bulkPanel.hidden = true;
      editingId = record ? record.editId : null;
      if (editorHeading) editorHeading.textContent = record ? '일정 수정' : '일정 추가';
      if (dateInput) dateInput.value = record ? record.d : (schSel || SCH_TODAY);
      if (startInput) startInput.value = record ? record.t : '19:00';
      if (endInput) endInput.value = record ? (record.endTime || '') : '';
      if (scopeInput) scopeInput.value = record ? (record.scope || 'ALL') : 'ALL';
      if (titleInput) titleInput.value = record ? record.w : '';
      if (descInput) descInput.value = record ? (record.description || '') : '';
      if (recurInput) recurInput.checked = Boolean(record?.recurrence === 'WEEKLY_MON_THU');
      showMsg(formMsg, '');
      editorPanel.hidden = false;
      titleInput?.focus();
    };

    const closeEditor = () => {
      if (editorPanel) editorPanel.hidden = true;
      editingId = null;
      showMsg(formMsg, '');
    };

    document.getElementById('schAddBtn')?.addEventListener('click', () => {
      if (editorPanel && !editorPanel.hidden && !editingId) closeEditor();
      else openEditor(null);
    });
    document.getElementById('schEditorClose')?.addEventListener('click', closeEditor);
    document.getElementById('schCancelBtn')?.addEventListener('click', closeEditor);

    document.getElementById('schCal')?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-d]');
      if (btn && editorPanel && !editorPanel.hidden && !editingId && dateInput) dateInput.value = btn.dataset.d;
    });

    editForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const dateVal = dateInput?.value || '';
      const startVal = startInput?.value || '19:00';
      const endVal = endInput?.value || '';
      const titleVal = (titleInput?.value || '').trim();
      const descVal = (descInput?.value || '').trim();
      const scopeVal = scopeInput?.value || 'ALL';
      const recurrenceVal = recurInput?.checked ? 'WEEKLY_MON_THU' : null;
      if (!dateVal || titleVal.length < 2) {
        showMsg(formMsg, '날짜와 제목(2자 이상)을 입력해 주세요.', true);
        return;
      }
      const startsAt = new Date(dateVal + 'T' + startVal + ':00+09:00').toISOString();
      const endsAt = endVal ? new Date(dateVal + 'T' + endVal + ':00+09:00').toISOString() : null;
      if (endsAt && new Date(endsAt) <= new Date(startsAt)) {
        showMsg(formMsg, '종료 시간은 시작 시간보다 뒤여야 합니다.', true);
        return;
      }
      if (saveBtn) saveBtn.disabled = true;
      showMsg(formMsg, '');
      try {
        const response = await fetch('/api/admin/schedule', {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: editingId, title: titleVal, description: descVal || null, startsAt, endsAt, scope: scopeVal, recurrence: recurrenceVal }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok === false) throw new Error(data.message || '일정을 저장하지 못했습니다.');
        await load();
        closeEditor();
      } catch (error) {
        showMsg(formMsg, error.message, true);
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    });

    listEl?.addEventListener('click', async (event) => {
      const editBtn = event.target.closest('[data-sch-edit]');
      if (editBtn) {
        const record = SCH.find((item) => item.id === editBtn.dataset.schEdit);
        if (record) openEditor(record);
        return;
      }
      // 정기 세션 삭제: '이 날만' 또는 '정기 전체' 고르기
      const sendDelete = async (btn, body) => {
        btn.disabled = true;
        try {
          const response = await fetch('/api/admin/schedule', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data.ok === false) throw new Error(data.message || '일정을 삭제하지 못했습니다.');
          await load();
        } catch (error) { window.alert(error.message); btn.disabled = false; }
      };
      const oneBtn = event.target.closest('[data-sch-del-one]'), allBtn = event.target.closest('[data-sch-del-all]'), cancelBtn = event.target.closest('[data-sch-del-cancel]');
      if (oneBtn || allBtn) {
        const pick = oneBtn || allBtn, pickId = pick.dataset.schDelOne || pick.dataset.schDelAll, record = SCH.find((item) => item.id === pickId);
        if (!record) return;
        const series = record.siteRecurring ? 'site' : record.editId;
        if (oneBtn) return void sendDelete(oneBtn, { skip: { series, date: record.d } });
        if (!window.confirm('"' + record.w + '" 정기 일정을 모든 날짜에서 삭제할까요?')) return;
        return void sendDelete(allBtn, record.siteRecurring ? { siteRecurring: true } : { id: record.editId });
      }
      if (cancelBtn) { const li = cancelBtn.closest('li.sch-item'); li?.querySelector('.sch-item__actions')?.remove(); attachAdminButtons(); return; }
      const delBtn = event.target.closest('[data-sch-del]');
      if (delBtn) {
        const record = SCH.find((item) => item.id === delBtn.dataset.schDel);
        if (!record) return;
        if (record.siteRecurring || record.recurrence === 'WEEKLY_MON_THU') {
          const id = escapeHtml(record.id);
          delBtn.parentElement.innerHTML = '<button type="button" class="sch-item__act sch-item__act--del" data-sch-del-one="' + id + '">이 날만 삭제</button>' +
            '<button type="button" class="sch-item__act sch-item__act--del" data-sch-del-all="' + id + '">정기 전체 삭제</button>' +
            '<button type="button" class="sch-item__act" data-sch-del-cancel="' + id + '">취소</button>';
          return;
        }
        if (!record.editId) return;
        if (!window.confirm('"' + record.w + '" 일정을 삭제할까요?')) return;
        delBtn.disabled = true;
        try {
          const response = await fetch('/api/admin/schedule', {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: record.editId }),
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data.ok === false) throw new Error(data.message || '일정을 삭제하지 못했습니다.');
          await load();
        } catch (error) {
          window.alert(error.message);
          delBtn.disabled = false;
        }
      }
    });

    const parseBulkDate = (raw) => {
      const cleaned = raw.trim().replace(/[./]/g, '-');
      let match = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (match) return match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0');
      match = cleaned.match(/^(\d{2})-(\d{1,2})-(\d{1,2})$/);
      if (match) return '20' + match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0');
      return null;
    };

    const parseBulkScope = (raw) => {
      const token = (raw || '').trim().toLowerCase();
      if (!token || token === 'all' || token === '전체' || token === '공통' || token === '학회 공통') return 'ALL';
      if (token.includes('파생') || token === 'derivatives') return 'DERIVATIVES';
      if (token.includes('퀀트') || token === 'quant') return 'QUANT';
      if (token === 'ibd' || token === 'ib') return 'IBD';
      if (token.includes('리서치') || token === 'research') return 'RESEARCH';
      return null;
    };

    const parseBulkTime = (raw) => {
      const value = (raw || '').trim();
      if (!value || value === '종일') return { start: '09:00', end: null };
      const range = value.match(/^(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})$/);
      if (range) {
        const [sh, sm] = range[1].split(':').map((n) => n.padStart(2, '0'));
        const [eh, em] = range[2].split(':').map((n) => n.padStart(2, '0'));
        return { start: sh + ':' + sm, end: eh + ':' + em };
      }
      const single = value.match(/^(\d{1,2}):(\d{2})$/);
      if (single) return { start: single[1].padStart(2, '0') + ':' + single[2], end: null };
      return null;
    };

    const parseBulkScheduleText = (raw) => {
      const lines = String(raw || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const rows = [];
      for (let idx = 0; idx < lines.length; idx++) {
        const cols = (lines[idx].includes('\t') ? lines[idx].split('\t') : lines[idx].split(',')).map((c) => c.trim());
        if (idx === 0 && /^(날짜|date)$/i.test(cols[0])) continue;
        const date = parseBulkDate(cols[0] || '');
        let timeRaw = '', teamRaw = '', title = '';
        if (cols.length >= 4) {
          timeRaw = cols[1]; teamRaw = cols[2]; title = cols.slice(3).join(' ');
        } else if (cols.length === 3) {
          if (/^\d{1,2}:\d{2}|^종일$/.test(cols[1])) { timeRaw = cols[1]; title = cols[2]; }
          else { teamRaw = cols[1]; title = cols[2]; }
        } else if (cols.length === 2) {
          title = cols[1];
        }
        const time = timeRaw ? parseBulkTime(timeRaw) : { start: '19:00', end: null };
        const scope = parseBulkScope(teamRaw);
        const errors = [];
        if (!date) errors.push('날짜 형식 오류');
        if (!time) errors.push('시간 형식 오류');
        if (!scope) errors.push('팀 이름 오류');
        if (title.length < 2 || title.length > 180) errors.push('제목 2~180자');
        let startsAt = null, endsAt = null;
        if (date && time) {
          startsAt = new Date(date + 'T' + time.start + ':00+09:00').toISOString();
          if (time.end) {
            endsAt = new Date(date + 'T' + time.end + ':00+09:00').toISOString();
            if (new Date(endsAt) <= new Date(startsAt)) errors.push('종료 시간 오류');
          }
        }
        rows.push({ date: date || cols[0], timeLabel: time ? (time.end ? time.start + '~' + time.end : time.start) : timeRaw, scope: scope || teamRaw, title, startsAt, endsAt, error: errors.join(', ') });
      }
      return rows;
    };

    let parsedBulkRows = [];
    const renderBulkPreview = () => {
      if (!bulkPreview || !bulkSummary || !bulkSubmit) return;
      parsedBulkRows = parseBulkScheduleText(bulkText?.value || '');
      if (!parsedBulkRows.length) {
        bulkPreview.hidden = true;
        bulkPreview.innerHTML = '';
        bulkSummary.textContent = '';
        bulkSubmit.disabled = true;
        return;
      }
      const validCount = parsedBulkRows.filter((r) => !r.error).length;
      const errCount = parsedBulkRows.length - validCount;
      const scopeNames = { ALL: '전체', DERIVATIVES: 'Derivatives', QUANT: 'Quant', IBD: 'IBD', RESEARCH: 'Research' };
      bulkPreview.hidden = false;
      bulkPreview.innerHTML = '<table class="sch-bulk-table"><thead><tr><th>날짜</th><th>시간</th><th>팀</th><th>제목</th><th>상태</th></tr></thead><tbody>' +
        parsedBulkRows.map((r) => '<tr class="' + (r.error ? 'is-err' : '') + '"><td>' + escapeHtml(r.date) + '</td><td>' + escapeHtml(r.timeLabel) + '</td><td>' + escapeHtml(scopeNames[r.scope] || r.scope) + '</td><td>' + escapeHtml(r.title) + '</td><td>' + (r.error ? escapeHtml(r.error) : '정상') + '</td></tr>').join('') +
        '</tbody></table>';
      bulkSummary.textContent = '총 ' + parsedBulkRows.length + '건 중 ' + validCount + '건 등록 가능' + (errCount ? ' (오류 ' + errCount + '건)' : '');
      bulkSubmit.disabled = validCount === 0 || errCount > 0;
    };

    const closeBulk = () => {
      if (bulkPanel) bulkPanel.hidden = true;
      showMsg(bulkMsg, '');
    };

    document.getElementById('schBulkBtn')?.addEventListener('click', () => {
      if (!bulkPanel) return;
      if (editorPanel) editorPanel.hidden = true;
      bulkPanel.hidden = !bulkPanel.hidden;
      showMsg(bulkMsg, '');
      if (!bulkPanel.hidden) { renderBulkPreview(); bulkText?.focus(); }
    });
    document.getElementById('schBulkClose')?.addEventListener('click', closeBulk);
    document.getElementById('schBulkCancel')?.addEventListener('click', closeBulk);
    bulkText?.addEventListener('input', () => { showMsg(bulkMsg, ''); renderBulkPreview(); });

    bulkSubmit?.addEventListener('click', async () => {
      if (!parsedBulkRows.length || parsedBulkRows.some((r) => r.error)) return;
      bulkSubmit.disabled = true;
      showMsg(bulkMsg, '');
      try {
        const events = parsedBulkRows.map((r) => ({ title: r.title, startsAt: r.startsAt, endsAt: r.endsAt, scope: r.scope, recurrence: null }));
        const response = await fetch('/api/admin/schedule/bulk', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ events }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.ok === false) throw new Error(data.message || '일괄 등록에 실패했습니다.');
        if (bulkText) bulkText.value = '';
        renderBulkPreview();
        await load();
        showMsg(bulkMsg, (data.count || events.length) + '개의 일정을 등록했습니다.');
      } catch (error) {
        showMsg(bulkMsg, error.message, true);
      } finally {
        renderBulkPreview();
      }
    });
  }

  document.querySelectorAll('.sch-nav').forEach(button => button.addEventListener('click', () => void load()));
  return load();
}
