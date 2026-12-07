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

function installLiveAdapters() {
  const bootstrap = window.__HYFE_BOOTSTRAP || {};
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
  if (login) login.addEventListener('submit', async (event) => {
    event.preventDefault();
    const loginId = document.getElementById('lgId').value.trim();
    const password = document.getElementById('lgPw').value;
    fieldMessage(login, 'lgId', loginId ? '' : '아이디를 입력하세요.');
    fieldMessage(login, 'lgPw', password ? '' : '비밀번호를 입력하세요.');
    if (!loginId || !password) return;
    try {
      const result = await request('/api/auth/login', json({ loginId, password, keep: document.getElementById('lgKeep').checked }));
      if (result.user?.role === 'PENDING_USER') {
        if (loginGate) {
          loginGate.hidden = false;
          const label = loginGate.querySelector('span');
          if (label) label.textContent = '관리자 승인 후 로그인할 수 있습니다.';
        }
        return;
      }
      if (result.user?.needsProfileSetup === true) {
        const rawNext = new URLSearchParams(location.search).get('next') || '/member';
        const safeNext = safeReturnPath(rawNext);
        const setupTarget = '/member/edit?setup=1&next=' + encodeURIComponent(safeNext);
        location.assign(setupTarget);
        return;
      }
      const rawNext = new URLSearchParams(location.search).get('next') || '/';
      location.assign(safeReturnPath(rawNext, '/'));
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
        const result = await request('/api/auth/signup', json({ name, cohort, team, loginId, password, passwordConfirm, email, privacyConsent }));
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
    try { await request('/api/auth/logout', { method: 'POST' }); } catch {}
    const protectedPath = location.pathname.startsWith('/lounge') || location.pathname.startsWith('/member/edit') || location.pathname === '/admin';
    location.assign(protectedPath ? '/' : location.href);
  }, true);

  if (typeof APPLY !== 'undefined' && typeof apBody !== 'undefined' && location.pathname === '/admin' && window.__HYFE_BOOTSTRAP?.session?.role === 'ADMIN') {
    let adminUsersRequest = null;
    const toApplicationRows = rows => rows.map(user => {
      const date = new Date(user.createdAt);
      const at = Number.isFinite(date.getTime()) ? new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(5, 10).replace('-', '.') : '';
      const teams = { DERIVATIVES: 'Derivatives', QUANT: 'Quant', IBD: 'IBD', RESEARCH: 'Research' };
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
  populateHomeReports();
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

function populateHomeReports() {
  if (typeof RPT === 'undefined') return;
  const grid = document.getElementById('reportGrid');
  if (!grid) return;
  const reports = RPT.filter((row) => row.scope === 'public').slice(0, 4);
  document.body.classList.toggle('has-reports', reports.length > 0);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  grid.innerHTML = reports.map((row) => {
    const id = encodeURIComponent(String(row.id || row.no));
    const filename = (String(row.co || '') + ' ' + String(row.title || '')).replace(/[\\/:*?"<>|]/g, '');
    return '<article class="report-card"><div class="report-card__top"><span class="badge badge--team">' + escapeHtml(row.team) + '</span><span class="report-card__term">' + escapeHtml(row.gen == null ? '기수 미등록' : row.gen + '기') + '</span></div>' +
      '<p class="report-card__company">' + escapeHtml(row.co) + '</p><h3 class="report-card__title"><a href="/reports/' + id + '">' + escapeHtml(row.title) + '</a></h3>' +
      '<div class="report-card__foot"><span class="num">' + escapeHtml(row.at) + '</span>' + (row.hasPdf === true ? '<a class="report-card__pdf" href="/api/reports/' + id + '/download" download="' + escapeHtml(filename) + '.pdf" data-pdf><svg class="icon"><use href="#i-file"/></svg>PDF</a>' : '') + '</div></article>';
  }).join('');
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
  const fillCard = (profile) => {
    const card = document.getElementById('editCard');
    if (!card) return;
    const photo = profile.photoUrl || photoPreview;
    card.innerHTML = '<div class="person__photo">' + (photo ? '<img src="' + escapeHtml(photo) + '" alt="">' : '<svg viewBox="0 0 100 110" aria-hidden="true"><circle cx="50" cy="38" r="22"/><path d="M8 110c4-26 22-40 42-40s38 14 42 40z"/></svg>') +
      '</div><div class="person__info"><p class="person__name">' + escapeHtml(profile.name) + '</p><p class="person__gen">' + escapeHtml(profile.cohort == null ? '기수 미등록' : profile.cohort + '기') + '</p><p class="person__role">' + escapeHtml(profile.roleTitle || ({ DERIVATIVES: '파생', QUANT: '퀀트', IBD: 'IBD', RESEARCH: '리서치' }[profile.team] || '')) + '</p><p class="person__dept">' + escapeHtml([profile.department || '', profile.studentYear ? (String(profile.studentYear).slice(-2) + '학번') : ''].filter(Boolean).join(' · ')) + '</p>' +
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
  const preview = () => {
    if (!selectedProfile) return;
    fillCard({ ...selectedProfile, name: document.getElementById('eName').value, cohort: document.getElementById('eGen').value, roleTitle: document.getElementById('eRole').value, department: document.getElementById('eDept').value, studentYear: studentYear?.value ? Number(studentYear.value) : null, careers: readCareers() });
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
          roleTitle: '', department: '', careers: [], photoUrl: '', publicConsentAt: null,
        };
      }
      document.getElementById('eName').value = selectedProfile.name || '';
      document.getElementById('eGen').value = selectedProfile.cohort ?? '';
      document.getElementById('eRole').value = selectedProfile.roleTitle || '';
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
    document.getElementById('eName').value, document.getElementById('eGen').value, document.getElementById('eRole').value, document.getElementById('eDept').value, studentYear?.value || '',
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
  form.addEventListener('change', checkDirty);
  document.getElementById('ePhoto')?.addEventListener('change', () => {
    const file = document.getElementById('ePhoto').files[0];
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    photoPreview = URL.createObjectURL(file);
    preview();
  });
  const cropPhoto = async (file) => {
    const image = await createImageBitmap(file);
    const width = Math.min(900, image.width, Math.round(image.height * 3 / 4));
    const height = Math.min(1200, image.height, Math.round(image.width * 4 / 3));
    const cropWidth = Math.min(image.width, Math.round(height * 3 / 4));
    const cropHeight = Math.min(image.height, Math.round(width * 4 / 3));
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const sx = Math.max(0, (image.width - cropWidth) / 2);
    const sy = Math.max(0, (image.height - cropHeight) / 2);
    canvas.getContext('2d').drawImage(image, sx, sy, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('사진은 2MB 이하로 선택하세요.');
    return new File([blob], 'profile.jpg', { type: 'image/jpeg' });
  };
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
        const photo = await cropPhoto(file);
        const data = new FormData();
        data.append('photo', photo);
        const photoBase = admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) + '/photo' : '/api/profile/me/photo';
        await api(photoBase, { method: 'POST', body: data });
      }
      selectedProfile = await api(admin ? '/api/admin/profiles/' + encodeURIComponent(profileId) : '/api/profile/me');
      fillCard(selectedProfile);
      const photoInput = document.getElementById('ePhoto');
      if (photoInput) photoInput.value = '';
      markClean();
      saved.hidden = false;
      saved.textContent = '저장되었습니다.';
      if (setupMode) {
        const target = safeReturnPath(new URLSearchParams(location.search).get('next') || '/member');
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
  const SUBKIND_LABELS = { corporate: '기업', company: '기업', '기업': '기업', industry: '산업', '산업': '산업', ipo: 'IPO', 'm&a': 'M&A', macro: '매크로', '매크로': '매크로', product: '상품', '상품': '상품', ap: 'AP', mm: 'MM', fe: 'FE' };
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
  let controller, version = 0;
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
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(event.startsAt)).map(part => [part.type, part.value]));
        const linked = (window.__HYFE_BOOTSTRAP.cases || []).find(item => item.id === event.sourcePostId);
        return { id: event.id, d: parts.year + '-' + parts.month + '-' + parts.day, t: parts.hour + ':' + parts.minute, team: event.sourcePostId ? 'cs' : teams[event.scope] || 'all', w: event.title, who: linked?.by || '', presenters: linked?.presenters || [] };
      });
      SCH.splice(0, SCH.length, ...records); renderSch();
    } catch (error) {
      if (error.name !== 'AbortError' && requestVersion === version) {
        const row = document.createElement('li'); row.className = 'sch-empty'; row.textContent = error.message;
        document.getElementById('schList').replaceChildren(row);
      }
    }
  };
  document.querySelectorAll('.sch-nav').forEach(button => button.addEventListener('click', () => void load()));
  return load();
}
