  document.documentElement.classList.add('js');

  // 직접 찍은 히어로 사진(img/hero.png)이 있으면 참고 사진 대신 사용
  // 히어로 인트로 (Anime.js) — 움직임 줄이기 설정이거나 도구를 못 불러오면 처음부터 완성된 제목
  if (window.anime && !matchMedia('(prefers-reduced-motion: reduce)').matches && location.pathname === '/') {
    document.documentElement.classList.add('has-intro');
    const letters = document.querySelectorAll('.hero__title b'), rests = document.querySelectorAll('.hero__title .rest');
    const from = [[-260, -140, -18], [180, -170, 14], [-150, 160, 10], [240, 120, -12]];   // H Y F E가 흩어진 자리
    anime.timeline({ easing: 'cubicBezier(0.22, 1, 0.36, 1)' })
      .add({ targets: letters, opacity: [0, 1], translateX: (el, i) => [from[i][0], 0], translateY: (el, i) => [from[i][1], 0], rotate: (el, i) => [from[i][2], 0], scale: [0.6, 1], duration: 650, delay: anime.stagger(70) })
      .add({ targets: rests, opacity: [0, 1], translateY: ['0.25em', 0], duration: 380, delay: anime.stagger(40) }, '-=180');
  }
  const heroImg = new Image(); heroImg.onload = () => document.querySelector('.hero').classList.add('has-photo'); heroImg.src = '/design/mockup/img/hero.png';

  /* ===== 페이지 이동 (시안 전용) =====
     실제 사이트 주소(/about 등)는 HTML에 그대로 두고, 파일로 열었을 때만 /about 으로 바꿔 '준비 중' 화면을 보여 줌.
     Next.js로 옮길 때는 이 블록을 지우면 됨. */
  const escapeSource = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PAGES = {
    '/about':      { en: 'About', ko: '학회 소개', plan: [
                     ['학회 소개와 가치', '설립 2007년, 학기별 40~50명'],
                     ['4개 팀 구조도', '팀마다 1명씩 4인 1조 연합 스터디 (홈에서 옮겨 옴)'],
                     ['커리큘럼 자세히', '온보딩 1~4주 → 정규 팀 배정, 팀별 Lv1~Lv3'],
                     ['연혁', '기간 탭: 최근 · 2021–2023 · 2018–2020 · 이전'],
                     ['알럼나이', '550여 명 네트워크 숫자 (홈에서 옮겨 옴), 진출 분야, 네트워킹 프로그램']] },
    '/history':    { en: 'History', ko: '연혁', parent: '/about', plan: [
                     ['기간 탭', '최근 · 이전 연도 묶음'], ['연도별 세로 타임라인', '연혁 자료를 받으면 채움']] },
    '/alumni':     { en: 'Alumni', ko: '알럼나이', parent: '/about', plan: [
                     ['현직 550여 명 · 선배와의 만남 · 홈커밍데이 · 학회 교류'], ['진출 기관 이름', '사람 이름 없이 회사·부서만, 로고 없이 글자'], ['수상 실적', '홍보자료 Awards 기준 · Bklit식 막대']] },
    '/curriculum': { en: 'Curriculum', ko: '커리큘럼', parent: '/about', plan: [
                     ['온보딩 1~4주 타임라인', '이후 정규 팀 배정'],
                     ['팀별 Lv1 교육 → Lv2 실습 → Lv3 프로젝트', '홈 펼침 패널의 자세한 버전'],
                     ['정규 세션 · 멘토링 안내', '매주 월·목 19:00~22:00']] },
    '/member':     { en: 'Member', ko: '회원 전용', plan: [
                     ['로그인한 학회원만 들어올 수 있음', '로그인 전이면 로그인 화면으로 보냄'],
                     ['일정표'], ['면접 후기', '회원 전용, 외부 공개 안 함'], ['Case Study']] },
    '/reports':    { en: 'Reports', ko: '리포트', plan: [
                     ['분류 탭 · 검색'],
                     ['리포트 표', '번호 · 분류 · 제목 · 작성자 · 발행일 · 조회수 · 자료'],
                     ['페이지 넘김 · 빈 상태 안내']] },
    '/recruiting': { en: 'Recruiting', ko: '모집', plan: [
                     ['모집 상태 배지 · 일정 3단계', '서류 접수 → 서류 발표 → 대면 면접 (관리자가 수정)'],
                     ['지원서 · 안내자료 다운로드'],
                     ['인재상 · 모집 절차 5단계 · 지원 자격'],
                     ['자주 묻는 질문']] },
    '/lounge':     { en: 'Lounge', ko: '학회원 전용', plan: [
                     ['일정표', '전체 일정 · 팀별 일정'],
                     ['면접 후기', '정규직 · 인턴십 면접 후기 · 제목/내용 검색 (학회 밖 유출 금지)'],
                     ['Case Study', '팀 연합 스터디 case study 발표 자료 · 제목/내용 검색']] },
    '/login':      { en: 'Login', ko: '로그인', plan: [['아이디 · 비밀번호 · 로그인 상태 유지'], ['아이디 찾기 · 비밀번호 찾기 · 회원가입']] },
    '/signup':     { en: 'Join', ko: '회원가입', plan: [['이름 · 입회 기수 · 팀 · 아이디 · 비밀번호 · 이메일'], ['관리자 승인 후 가입 완료']] },
    '/logout':     { en: 'Logout', ko: '로그아웃', plan: [['누른 자리에서 바로 로그아웃 · 회원 전용 페이지였으면 홈으로']] }
  };
  const SUB = { '/reports/': { en: 'Report', ko: '리포트 상세', parent: '/reports', plan: [['리포트 정보', '분류 · 제목 · 작성자 · 발행일'], ['PDF 보기 · 다운로드']] },
                '/lounge/schedule': { en: 'Schedule', ko: '일정표', parent: '/lounge', plan: [['전체 일정 · 팀별 일정']] },
                '/lounge/case-study': { en: 'Case Study', ko: '케이스 스터디', parent: '/lounge', plan: [['case study 발표 자료 목록']] },
                '/lounge/interviews': { en: 'Interviews', ko: '면접 후기', parent: '/lounge', plan: [['면접 후기 목록 (150개 이상, 회원 전용)']] } };
  const findPage = path => PAGES[path] || Object.entries(SUB).find(([k]) => path === k || (k.endsWith('/') && path.startsWith(k)))?.[1]
    || { en: 'Page', ko: '준비 중', plan: [['아직 정하지 않은 페이지']] };

  // 내부 링크(/로 시작)를 #/ 경로로 바꿈
  // Authored public hrefs remain real Next.js paths.

  const pageEl = document.getElementById('page'), main = document.getElementById('main');
  const navLinks = [...document.querySelectorAll('.nav__link')];
  let routed = false, isAbout = false, isAlumni = false, isMemberPage = false, memberGate = false, realPage = null, lastShown = null;
  const route = () => {
    const path = window.__HYFE_BOOTSTRAP?.routePath || location.pathname.replace(/\/$/, '') || '/';
    routed = path !== '/';
    document.body.classList.toggle('is-route', routed);
    const top = routed ? '/' + path.split('/')[1] : '/';
    // 회원 전용 메뉴(/member/board · /member/market · /member/interviews): 로그인하지 않았으면 로그인 화면으로. /member(멤버 소개)는 누구나 (11/26 사용자)
    if ((((top === '/member' && path !== '/member') || top === '/lounge') && !document.body.classList.contains('is-member')) || (top === '/admin' && !document.body.classList.contains('is-admin'))) { memberGate = true; location.replace('/login'); return; }
    const topKey = ['/curriculum', '/history', '/alumni'].includes(top) ? '/about' : top;
    isAbout = routed && path === '/about';
    document.body.classList.toggle('is-about', isAbout);
    isAlumni = routed && path === '/alumni';
    document.body.classList.toggle('is-alumni', isAlumni);
    const REAL = { '/signup': ['is-signup', 'signupHero', 'signupTitle', 'Join'], '/login': ['is-login', 'loginHero', 'loginTitle', 'Login'], '/find-id': ['is-findid', 'findIdHero', 'findIdTitle', 'Find ID'], '/find-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Find Password'], '/reset-password': ['is-findpw', 'findPwHero', 'findPwTitle', 'Reset Password'], '/lounge': ['is-sch', 'schHero', 'schPageTitle', 'Schedule'], '/lounge/schedule': ['is-sch', 'schHero', 'schPageTitle', 'Schedule'], '/lounge/case-study': ['is-cs', 'csHero', 'csPageTitle', 'Case Study'], '/lounge/interviews': ['is-iv', 'ivHero', 'ivPageTitle', 'Interviews'], '/reports': ['is-rpt', 'rptHero', 'rptPageTitle', 'Reports'], '/admin': ['is-adminpage', 'adminHero', 'adminTitle', 'Admin'], '/member/edit': ['is-edit', 'editHero', 'editTitle', 'My Profile'], '/curriculum': ['is-cur', 'curHero', 'curPageTitle', 'Curriculum'], '/history': ['is-hist', 'histHero', 'histPageTitle', 'History'], '/recruiting': ['is-rec', 'recHero', 'recPageTitle', 'Recruiting'] };
    realPage = routed && (!window.__HYFE_BOOTSTRAP?.accessDenied || path === '/lounge/interviews') ? REAL[path] : null;
    Object.values(REAL).forEach(([c]) => document.body.classList.toggle(c, !!realPage && realPage[0] === c));
    isMemberPage = routed && path === '/member';
    document.body.classList.toggle('is-memberpage', isMemberPage);
    navLinks.forEach(a => a.getAttribute('href') === topKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (routed) {
      const d = findPage(path), parent = d.parent && PAGES[d.parent];
      document.title = `${d.en} | HYFE 한양금융공학회`;
      pageTitle.textContent = d.en; pageKo.textContent = d.ko;
      pageCrumb.innerHTML = `<li><a href="#home">Home</a></li>` + (parent ? `<li><a href="#${d.parent}">${parent.en}</a></li>` : '') + `<li aria-current="page">${d.en}</li>`;
      pageBack.setAttribute('href', parent ? '#' + d.parent : '#home'); pageBackLabel.textContent = parent ? parent.en + ' 페이지로' : '홈으로';
      pagePlan.innerHTML = d.plan.map(([t, s]) => `<li><div>${escapeSource(t)}${s ? `<small>${escapeSource(s)}</small>` : ''}</div></li>`).join('');
      pageGate.hidden = !(memberGate && path === '/login'); loginGate.hidden = pageGate.hidden; memberGate = false;
      pageEl.dataset.top = top;   // 페이지마다 머리 사진을 따로 (v46)
      pageEl.classList.remove('is-entering'); void pageEl.offsetWidth; pageEl.classList.add('is-entering');
      scrollTo({ top: 0, behavior: 'instant' });
      if (isAbout) {
        document.title = 'About | HYFE 한양금융공학회';
        aboutTitle.focus({ preventScroll: true });
        if (window.anime && !matchMedia('(prefers-reduced-motion: reduce)').matches)   // 제목 차례로 올라오기 (Anime.js 스태거, 0.4초)
          anime({ targets: [aboutTitle, aboutTitle.nextElementSibling], translateY: [16, 0], opacity: [0, 1], duration: 400, delay: anime.stagger(80), easing: 'cubicBezier(0.22, 1, 0.36, 1)' });
      } else if (isAlumni) {
        document.title = 'Alumni | HYFE 한양금융공학회';
        alumniTitle.focus({ preventScroll: true });
        if (window.anime && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          anime({ targets: [alumniTitle, alumniTitle.nextElementSibling], translateY: [16, 0], opacity: [0, 1], duration: 400, delay: anime.stagger(80), easing: 'cubicBezier(0.22, 1, 0.36, 1)' });
      } else if (realPage) {
        const t = document.getElementById(realPage[2]);
        document.title = realPage[3] + ' | HYFE 한양금융공학회';
        t.focus({ preventScroll: true });
        if (window.anime && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          anime({ targets: [...t.parentElement.querySelectorAll('.badge, .page-hero__title, .page-hero__ko, .rec-hero__cta')], translateY: [16, 0], opacity: [0, 1], duration: 400, delay: anime.stagger(80), easing: 'cubicBezier(0.22, 1, 0.36, 1)' });
        // /curriculum#derivatives 처럼 팀이 붙어 오면 그 팀으로
        const sub = decodeURIComponent(location.hash).split('#')[2];
        if (sub) setTimeout(() => jumpTo('cur-' + sub), 120);
      } else if (isMemberPage) {
        document.title = 'Member | HYFE 한양금융공학회';
        memberTitle.focus({ preventScroll: true });
        showLatestTab();
        if (window.anime && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          anime({ targets: [memberTitle, memberTitle.nextElementSibling], translateY: [16, 0], opacity: [0, 1], duration: 400, delay: anime.stagger(80), easing: 'cubicBezier(0.22, 1, 0.36, 1)' });
      } else pageTitle.focus({ preventScroll: true });
    } else {
      document.title = 'HYFE 한양금융공학회';
    }
    // 화면 전환 (Motion): 새 화면이 살짝 아래에서 올라오며 나타남
    if (window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const shown = !routed ? main : isAbout ? aboutPage : isAlumni ? alumniPage : isMemberPage ? memberPage : realPage ? document.getElementById(realPage[1]).parentElement : pageEl;
      if (shown !== lastShown) Motion.animate(shown, { opacity: [0, 1], transform: ['translateY(14px)', 'translateY(0px)'] }, { duration: 0.35, easing: [0.22, 1, 0.36, 1] });
      lastShown = shown;
    }
    // 하위 탭이 옆으로 밀리는 좁은 화면에서 현재 탭이 보이게
    document.querySelectorAll('.subnav .tabs__list').forEach(l => { const c = l.querySelector('[aria-current]'); if (c && l.offsetParent) l.scrollLeft = c.offsetLeft - 16; });
    onScroll();
  };
  // Full page route changes are handled by Next.js.

  // 헤더: 사진 영역을 지나면 흰 배경 / 오른쪽 목차: 지금 섹션 표시, 어두운 섹션에서는 흰색
  const header = document.getElementById('siteHeader'), hero = document.getElementById('home'), pageHero = pageEl.querySelector('.page-hero');
  const side = document.getElementById('sideNav'), links = [...side.querySelectorAll('a')];
  const sections = links.map(a => document.querySelector(a.getAttribute('href')));
  function onScroll() {
    const band = routed ? (isAbout ? document.getElementById('aboutHero') : isAlumni ? document.getElementById('alumniHero') : isMemberPage ? document.getElementById('memberHero') : realPage ? document.getElementById(realPage[1]) : pageHero) : hero;
    header.classList.toggle('is-solid', band.getBoundingClientRect().bottom < header.offsetHeight + 40 || (band.classList.contains('member-hero') && band.classList.contains('is-empty')));
    if (routed) return;
    const mid = innerHeight / 2; let cur = sections[0];
    sections.forEach(s => { if (s.getBoundingClientRect().top <= mid) cur = s; });
    links.forEach((a, i) => a.setAttribute('aria-current', String(sections[i] === cur)));
    side.classList.toggle('side-nav--on-dark', cur.hasAttribute('data-dark'));
  }
  addEventListener('scroll', onScroll, { passive: true });

  // v61 (사용자): 오른쪽 목차 · 홈 버튼을 누르면 그 섹션에 딱 멈추게.
  // 부드러운 스크롤 중에 '한 화면씩 넘김(스냅)'이 끼어들어 중간 섹션에 걸리던 문제 → 이동하는 동안만 스냅을 끄고, 도착하면 다시 켬
  function goSection(el, hash) {
    const r = document.documentElement, hdr = Math.round(header.getBoundingClientRect().bottom);
    const y = Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY - (el.id === 'home' ? 0 : hdr)));
    r.style.scrollSnapType = 'none';
    if (hash) history.pushState(null, '', location.search + hash);
    let done = false;
    const end = () => { if (done) return; done = true; removeEventListener('scrollend', end); scrollTo({ top: y, behavior: 'instant' }); r.style.scrollSnapType = ''; onScroll(); };
    addEventListener('scrollend', end);
    setTimeout(end, 1400);   // scrollend가 없는 브라우저 대비
    scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    if (Math.abs(scrollY - y) < 2) end();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || routed) return;
    const id = a.getAttribute('href').slice(1); if (!id || id.startsWith('/')) return;
    const el = document.getElementById(id); if (!el || !el.closest('#main')) return;
    e.preventDefault(); goSection(el, '#' + id);
  });
  // v83 (사용자 "모집 절차 보기 누르면 이상한 곳으로"): 하위 페이지 안의 #링크는 주소를 바꾸지 않고 그 자리로 스크롤.
  // 전에는 #rec-process가 주소로 읽혀 홈으로 튕겼음
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || !routed || a.dataset.jump) return;
    const id = a.getAttribute('href').slice(1); if (!id || id.startsWith('/')) return;
    const el = document.getElementById(id); if (!el || el.closest('#main') || !el.offsetParent) return;
    e.preventDefault(); goSection(el, '');
  });

  // 모바일 메뉴
  const menu = document.getElementById('menu');
  const setMenu = open => {
    menu.classList.toggle('is-open', open); menu.setAttribute('aria-hidden', String(!open));
    document.querySelectorAll('[data-menu-open]').forEach(b => b.setAttribute('aria-expanded', String(open)));
    document.body.style.overflow = open ? 'hidden' : '';
    document.body.classList.toggle('menu-open', open);
    if (open) menu.querySelector('[data-menu-close]').focus();
    if (open && window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      Motion.animate(menu.querySelectorAll('.menu__list li, .menu__auth'), { opacity: [0, 1], transform: ['translateX(-16px)', 'translateX(0px)'] }, { duration: 0.3, delay: Motion.stagger(0.05, { startDelay: 0.15 }), easing: [0.22, 1, 0.36, 1] });
  };
  document.querySelectorAll('[data-menu-open]').forEach(b => b.addEventListener('click', () => setMenu(true)));
  menu.querySelector('[data-menu-close]').addEventListener('click', () => setMenu(false));
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('is-open')) setMenu(false); });

  // 커리큘럼 펼침 패널 (홍보자료 26-2 기준)
  const CUR = {
    research:    { en: 'Research',    ko: '리서치팀',   desc: '기업의 펀더멘털을 분석해 목표주가와 투자의견을 도출합니다.', lv1: '기업분석 세미나, Valuation 이론', lv2: 'PER · EV/EBITDA · DCF 모델링', lv3: '산업·기업 심층 보고서 작성·발표, 대회 참가', out: 'In-depth 리포트' },
    ibd:         { en: 'IBD',         ko: 'IBD팀',      desc: 'M&A·IPO 딜 구조를 익히고 투자제안서를 씁니다.', lv1: 'IB 업무 구조, LBO · Mezzanine', lv2: 'DCF 기반 Financial 모델링, M&A · IPO case study', lv3: '실제 사례 기반 IM(투자제안서) 작성', out: 'IM 투자제안서' },
    derivatives: { en: 'Derivatives', ko: '파생상품팀', desc: '파생상품 이론과 프라이싱을 익혀 FICC 피치북으로 적용하고 매크로 리포트를 작성합니다.', lv1: '옵션 · 선물 · 스왑 기초', lv2: '파생상품 프라이싱, BSM, Greeks, 변동성 표면 구현', lv3: 'FICC 솔루션 피치북, 매크로 리포트', out: 'FICC 피치북' },
    quant:       { en: 'Quant',       ko: '퀀트팀',     desc: '알파/마켓메이킹 모델을 만들고 검증합니다.', lv1: '파생상품 · 미시구조 · 자산가격 기초', lv2: '알파 개발, 이론 구현 실습', lv3: '주제별 팀 프로젝트, 트레이딩 실습', out: '퀀트 프로젝트' }
  };
  const panels = document.getElementById('panels');
  panels.querySelectorAll('.panel').forEach(p => {
    const k = p.dataset.team, d = CUR[k], open0 = p.classList.contains('is-open');
    p.innerHTML = `
      <button class="panel__btn" type="button" aria-expanded="${open0}" aria-controls="panel-${k}"><span class="sr-only">${d.ko} 커리큘럼 펼치기</span></button>
      <div class="panel__closed" aria-hidden="true"><b>${d.en}</b><span>${d.ko}</span></div>
      <div class="panel__open" id="panel-${k}">
        <div class="panel__en">${d.en}</div><p class="panel__desc">${d.desc}</p>
        <ol class="panel__lvs">
          <li><b>Lv1<small>교육</small></b><span>${d.lv1}</span></li>
          <li><b>Lv2<small>실습</small></b><span>${d.lv2}</span></li>
          <li><b>Lv3<small>프로젝트</small></b><span>${d.lv3}</span></li>
          <li class="goal"><b>Output</b><span class="goal__name">${d.out}</span><span class="goal__status">준비 중</span></li>
        </ol>
        <a class="btn btn--text btn--s panel__more" href="/curriculum#${k}"><span class="btn__label">${d.ko} 커리큘럼 자세히</span><svg class="icon btn__icon btn__icon--trailing"><use href="#i-arrow"/></svg></a>
      </div>`;
    const open = () => panels.querySelectorAll('.panel').forEach(x => { x.classList.toggle('is-open', x === p); x.querySelector('.panel__btn').setAttribute('aria-expanded', x === p); });
    p.addEventListener('mouseenter', () => matchMedia('(hover: hover) and (min-width: 1024px)').matches && open());
    p.querySelector('.panel__btn').addEventListener('click', () => { open(); p.querySelector('.panel__more').focus({ preventScroll: true }); });
  });

  const apply = () => {};

  /* ===== ABOUT 움직임 (노션 「AI 사이트 밤티 탈출」: 보여주는 것 Anime.js · 누르는 것 Motion) ===== */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const A = !reduce && window.anime;        // 보여주는 것: Anime.js
  const M = !reduce && window.Motion;       // 누르는 것: Motion
  const EASE = 'cubicBezier(0.22, 1, 0.36, 1)';

  // 설립 그림 A (Anime.js): 화면에 들어오면 줄기 → 네 갈래 → 팀 이름 순서로 한 번 그려짐. 도구가 없으면 처음부터 완성된 그림
  const fig = document.querySelector('.fig--a');
  if (A) {
    fig.querySelectorAll('.trunk, .twig').forEach(p => { const l = p.getTotalLength(); p.style.strokeDasharray = l; p.style.strokeDashoffset = l; });
    fig.querySelectorAll('.grow').forEach(el => el.style.opacity = 0);
    const figIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; figIO.disconnect();
      A.timeline({ easing: EASE })
        .add({ targets: fig.querySelector('.trunk'), strokeDashoffset: [A.setDashoffset, 0], duration: 360 })
        .add({ targets: fig.querySelectorAll('.twig'), strokeDashoffset: [A.setDashoffset, 0], duration: 400, delay: A.stagger(50) }, '-=80')
        .add({ targets: fig.querySelectorAll('.grow'), opacity: [0, 1], translateX: [-8, 0], duration: 300, delay: A.stagger(60) }, '-=200');
    }), { threshold: 0.35 });
    figIO.observe(fig);
  }

  // 숫자 카운트업 (Anime.js): 최종값이 먼저 보이고, 화면에 들어올 때 한 번 올라감 (범위 숫자 40–50은 그대로)
  if (A) {
    const countIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; countIO.unobserve(e.target);
      const el = e.target, end = +el.dataset.count, o = { v: end >= 1000 ? end - 40 : 0 };
      A({ targets: o, v: end, round: 1, duration: 1000, easing: 'easeOutExpo', update: () => el.textContent = o.v });
    }), { threshold: 0.6 });
    document.querySelectorAll('[data-count]').forEach(el => countIO.observe(el));
  }

  // 누르는 반응 (Motion): 누르면 살짝 눌렸다가 스프링으로 튕김
  if (M) {
    document.querySelectorAll('.btn, .tabs__item, .more-list a, .crumb a').forEach(el => {
      el.addEventListener('pointerdown', () => M.animate(el, { scale: 0.97 }, { duration: 0.12 }));
      const up = () => M.animate(el, { scale: 1 }, { type: 'spring', stiffness: 520, damping: 18 });
      el.addEventListener('pointerup', up); el.addEventListener('pointerleave', up);
    });
  }



  // 매주 섹션 (Anime.js): 큰 시간 글자 → 공통 세션 4칸 차례로
  if (A) {
    const wk = document.querySelector('.wk--c'), parts = wk.querySelectorAll('.big-time span, .c-acts li');
    parts.forEach(el => el.style.opacity = 0);
    const wkIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; wkIO.disconnect();
      A.timeline({ easing: EASE })
        .add({ targets: wk.querySelectorAll('.big-time span'), translateY: ['0.3em', 0], opacity: [0, 1], duration: 400, delay: A.stagger(90) })
        .add({ targets: wk.querySelectorAll('.c-acts li'), translateY: [10, 0], opacity: [0, 1], duration: 300, delay: A.stagger(60) }, '-=150');
    }), { threshold: 0.3 });
    wkIO.observe(wk);
  }

  /* ===== ALUMNI 움직임: 숫자 = Bklit식 막대가 0에서 값까지 차오름, 보여주는 것 = Anime.js (수상 줄 차례로) ===== */
  if (A) {
    const tl = document.querySelectorAll('.tl li');
    tl.forEach(li => li.style.opacity = 0);
    const tlIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; tlIO.disconnect();
      A({ targets: tl, opacity: [0, 1], translateX: [-10, 0], duration: 300, delay: A.stagger(50), easing: EASE });
    }), { threshold: 0.2 });
    tlIO.observe(document.querySelector('.tl'));
  }

  /* ===== MEMBER: 기수 탭 + 팀별 멤버 카드 =====
     실제 사이트에서는 관리자 화면에서 기수·팀·이름·사진을 올림(Supabase). 지금은 이름·사진이 없어 자리만 보여 줌 (지어내지 않음) */
  const BOOTSTRAP = window.__HYFE_BOOTSTRAP || {};
  const LATEST = BOOTSTRAP.latestCohort || 0, TEAM_ORDER = [['Derivatives', '파생상품팀'], ['Quant', '퀀트팀'], ['IBD', 'IBD팀'], ['Research', '리서치팀']];
  const EXEC = BOOTSTRAP.EXEC || {};
  const PEOPLE = BOOTSTRAP.PEOPLE || {};
  const CAREER_TYPE = { intern: '인턴', full: '정규직' };
  const careersHTML = cs => !cs || !cs.length ? '' : '<div class="person__careers">' + [['full', '정규직'], ['intern', '인턴']].map(([t, k]) => { const xs = cs.filter(c => c.type === t); return xs.length ? `<p class="pc__k">${k}</p><ul>${xs.map(c => `<li>${escapeSource(c.org)}</li>`).join('')}</ul>` : ''; }).join('') + '</div>';
  const SIL = '<svg viewBox="0 0 100 110" aria-hidden="true"><circle cx="50" cy="38" r="22"/><path d="M8 110c4-26 22-40 42-40s38 14 42 40z"/></svg>';
  const cohortTabs = document.getElementById('cohortTabs'), cohortBody = document.getElementById('cohortBody');
  for (let n = 0; n <= LATEST; n++) {   // HYFE는 0기부터 (11/26 사용자)
    const b = document.createElement('button');
    b.className = 'cohort-tab'; b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.n = n;
    b.innerHTML = `${String(n).padStart(2, '0')}기` + (PEOPLE[n] ? `<small>${PEOPLE[n].length}</small>` : '');
    cohortTabs.append(b);
  }
  // v52 (사용자): 역할(리서치팀 팀장 등)은 그 학기 임원진에서만. 입회 기수 탭에서는 역할 없이 학회원으로
  const TEAM_OF_ROLE = r => /파생/.test(r) ? 'Derivatives' : /퀀트/.test(r) ? 'Quant' : /IBD/.test(r) ? 'IBD' : /리서치/.test(r) ? 'Research' : '';
  function membersOf(n) {
    const out = [...(PEOPLE[n] || [])];
    Object.values(EXEC).flat().filter(p => (p.gen || 0) === n && !out.some(o => o.name === p.name))
      .forEach(p => out.push({ name: p.name, gen: p.gen, team: p.team || TEAM_OF_ROLE(p.role || ''), dept: p.dept, photo: p.photo, careers: p.careers }));
    return out.sort((x, y) => x.name.localeCompare(y.name, 'ko'));
  }
  let cohortPage = Math.floor(LATEST / 10);
  const LAST_PAGE = Math.floor(LATEST / 10);
  function showCohortPage(p) {
    cohortPage = Math.max(0, Math.min(LAST_PAGE, p));
    cohortTabs.querySelectorAll('.cohort-tab').forEach(t => t.hidden = Math.floor(+t.dataset.n / 10) !== cohortPage);
    const [prev, next] = document.querySelectorAll('.cohort-bar__nav');
    prev.disabled = cohortPage === 0; next.disabled = cohortPage === LAST_PAGE;
    const lo = cohortPage * 10, hi = Math.min(LATEST, lo + 9);   // v63: 새 묶음 첫 기수(예: 40기)만 있으면 그 기수만 보이고 범위도 "40기"
    cohortRange.textContent = lo === hi ? `${lo}기` : `${lo}–${hi}기`;
    cohortTabs.scrollLeft = 0;
  }
  const renderCohort = n => {
    if (Math.floor(n / 10) !== cohortPage) showCohortPage(Math.floor(n / 10));
    cohortTabs.querySelectorAll('.cohort-tab').forEach(t => t.setAttribute('aria-selected', String(+t.dataset.n === n)));
    const list = PEOPLE[n];
    const ex = EXEC[n];
    if (ex) {
      cohortBody.innerHTML = `<h3 class="exec-title">${escapeSource(n)}기 임원진</h3><ul class="people people--exec">` +
        ex.map(p => `<li class="person"><div class="person__photo">${p.photo ? `<img src="${escapeSource(p.photo)}" alt="" loading="lazy">` : SIL}</div><div class="person__info"><p class="person__name">${escapeSource(p.name)}</p><p class="person__gen">${p.gen ?? n}기</p><p class="person__role">${escapeSource(p.role)}</p><p class="person__dept">${escapeSource(p.dept || '학과 · 학번')}</p>${careersHTML(p.careers)}</div>${canEdit(p) ? `<a class="person__edit" href="/member/edit?profile=${encodeURIComponent(p.id)}" data-who="${escapeSource(p.id)}">수정</a>` : ''}</li>`).join('') + '</ul>' +
        // v34 (사용자): 임원진 아래에 그 기수 학회원 — 팀별(파생 → 퀀트 → IBD → 리서치), 명단을 받기 전에는 자리만
        `<h3 class="exec-title exec-title--members">${escapeSource(n)}기 학회원</h3>` +
        // v45 (사용자): 학회원은 팀으로 나누지 않고 이름 가나다순, 팀은 카드에 한 줄
        (() => {
          const TK = { Derivatives: '파생상품팀', Quant: '퀀트팀', IBD: 'IBD팀', Research: '리서치팀' };
          const ps = membersOf(n);
          const cards = ps.length ? ps.map(p => `<li class="person"><div class="person__photo">${p.photo ? `<img src="${escapeSource(p.photo)}" alt="" loading="lazy">` : SIL}</div><div class="person__info"><p class="person__name">${escapeSource(p.name)}</p><p class="person__gen">${p.gen ?? n}기</p><p class="person__role">${TK[p.team] || ''}</p><p class="person__dept">${escapeSource(p.dept || '')}</p>${careersHTML(p.careers)}</div></li>`).join('')
            : Array.from({ length: 12 }, () => `<li class="person is-empty"><div class="person__photo">${SIL}</div><div class="person__info"><p class="person__name">이름</p><p class="person__gen">${escapeSource(n)}기</p><p class="person__role">팀</p><p class="person__dept">학과 · 학번</p></div></li>`).join('');
          return `<ul class="people people--members">${cards}</ul>`;
        })() +
        "";   // v63 (사용자): "학회원 이름 · 사진 · 경력은 관리자가 동의를 받아 올립니다" 안내 삭제
    } else if (membersOf(n).length) {
      const TK = { Derivatives: '파생상품팀', Quant: '퀀트팀', IBD: 'IBD팀', Research: '리서치팀' };
      cohortBody.innerHTML = `<h3 class="exec-title">${escapeSource(n)}기 학회원</h3><ul class="people people--members">` + membersOf(n).map(p => `<li class="person"><div class="person__photo">${p.photo ? `<img src="${escapeSource(p.photo)}" alt="" loading="lazy">` : SIL}</div><div class="person__info"><p class="person__name">${escapeSource(p.name)}</p><p class="person__gen">${p.gen ?? n}기</p><p class="person__role">${TK[p.team] || ''}</p><p class="person__dept">${escapeSource(p.dept || '')}</p>${careersHTML(p.careers)}</div>${canEdit(p) ? `<a class="person__edit" href="/member/edit?profile=${encodeURIComponent(p.id)}" data-who="${escapeSource(p.id)}">수정</a>` : ''}</li>`).join('') + '</ul>' +
        `<p class="cohort-note">${escapeSource(n)}기 다른 학회원은 명단을 받는 대로 올립니다.</p>`;
    } else {
      cohortBody.innerHTML = `<div class="empty cohort-empty"><svg class="icon empty__icon"><use href="#i-inbox"/></svg><h3 class="empty__title">${escapeSource(n)}기 명단을 정리하고 있습니다</h3><p class="empty__desc">이전 기수의 이름과 사진은 동의를 받은 뒤 차례로 올립니다.</p></div>`;
    }
    if (A) A({ targets: cohortBody.querySelectorAll('.person, .cohort-empty'), opacity: [0, 1], translateY: [10, 0], duration: 300, delay: A.stagger(40), easing: EASE });
    centerTab();
  };
  cohortTabs.addEventListener('click', e => { const t = e.target.closest('.cohort-tab'); if (t) renderCohort(+t.dataset.n); });
  document.querySelectorAll('.cohort-bar__nav').forEach(b => b.addEventListener('click', () => showCohortPage(cohortPage + +b.dataset.dir)));   // v62: 10개씩 넘김
  // 키보드 ←/→ 로 기수 이동
  cohortTabs.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const cur = +cohortTabs.querySelector('[aria-selected="true"]').dataset.n, nx = Math.min(LATEST, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1)));
    renderCohort(nx); cohortTabs.querySelector(`[data-n="${nx}"]`).focus();
  });
  showCohortPage(LAST_PAGE); renderCohort(LATEST);
  // 선택한 기수 탭이 띠 가운데에 오게 (v22 사용자: 가운데 정렬)
  function centerTab() { const t = cohortTabs.querySelector('[aria-selected="true"]'); if (t && cohortTabs.offsetParent) cohortTabs.scrollLeft = t.offsetLeft - (cohortTabs.clientWidth - t.offsetWidth) / 2; }
  const showLatestTab = centerTab;

  /* ===== ALUMNI 진출 기관 (v13): 정규직 · 인턴십 · 전체 =====
     PLACE 한 줄 = 합격 1건. type: 'full' | 'intern' | null(구분 자료 없음). 실제 사이트에서는 Member 카드 경력을 자동으로 모음
     지금 18건은 홍보자료에 정규직/인턴 구분이 없어 null — 구분 자료를 받으면 type만 채우면 됨 */
  const SECTORS = ['증권', '자산운용', '사모펀드 · VC', '은행', '보험 · 재보험', '컨설팅 · 회계', '기타'];
  // v16: 사용자가 준 2026년 상반기 합격 현황(정규직 8 · 인턴십 39, 11/26). 실제 사이트에서는 Member 카드 경력을 자동으로 모음
  const PLACE = [
    ...[["현대글로비스","KD사업운영","기타"],["브이원프라이빗에쿼티","투자팀","사모펀드 · VC"],["신한투자증권","리서치본부","증권"],["유진투자증권","리서치센터","증권"],["키움투자자산운용","인프라금융","자산운용"],["신한자산운용","주식운용본부","자산운용"],["아진자산운용","투자팀","자산운용"],["교보증권","DCM","증권"]].map(([org, dept, sector]) => ({ org, dept, sector, type: 'full' })),
    ...[["Munich Re Korea","Life & Health Actuary","보험 · 재보험"],["MSCI","한국 커버","기타"],["Noh & Partners","사모펀드 투자팀","사모펀드 · VC"],["NICE평가정보","평가본부 기업평가실","기타"],["Rylson Private Equity","투자팀","사모펀드 · VC"],["Rebellions","Finance (IR)","기타"],["Bain & Company","Private Equity Team","컨설팅 · 회계"],["코리안리재보험","손익분석팀","보험 · 재보험"],["신한투자증권","IB 기업금융투자부","증권"],["신한투자증권","S&T기획부 법인영업부","증권"],["신한투자증권","IB (IPO)","증권"],["트러스톤자산운용","SS본부","자산운용"],["카디안자산운용","채권운용본부","자산운용"],["카디안자산운용","주식운용본부","자산운용"],["ING","Corporate Sector Coverage","은행"],["블리츠자산운용","투자부문 · 전략투자부문","자산운용"],["한국투자증권","운용","증권"],["한국투자증권","PB센터","증권"],["Roland Berger","전략컨설팅","컨설팅 · 회계"],["HB인베스트먼트","투자1본부","사모펀드 · VC"],["크레디 아그리콜","관리적 리스크 (MRO)","은행"],["삼성증권","IB (IPO)","증권"],["BNK투자증권","ECM","증권"],["삼성화재","일반계약보전파트","보험 · 재보험"],["한국투자파트너스","글로벌사업팀","사모펀드 · VC"],["한국투자파트너스","경영지원실","사모펀드 · VC"],["한국투자파트너스","펀드기획관리","사모펀드 · VC"],["슈미트","투자팀","사모펀드 · VC"],["한양대학교 기술지주회사","투자팀","사모펀드 · VC"],["EY한영회계법인","ADC","컨설팅 · 회계"],["EY한영컨설팅","리스크컨설팅","컨설팅 · 회계"],["NICE디앤비","TCB본부","기타"],["한국투자신탁운용","솔루션본부","자산운용"],["딜플러스","운영팀","기타"],["한국상장사협의회","정보사업팀","기타"],["글로벌오픈파트너스","혁신전략실","기타"],["블록웨이브랩스","퀀트리서치","기타"],["DSC인베스트먼트","경영기획본부","사모펀드 · VC"],["PwC컨설팅","Financial Service본부","컨설팅 · 회계"]].map(([org, dept, sector]) => ({ org, dept, sector, type: 'intern' }))
  ];
  if (Array.isArray(BOOTSTRAP.alumni) && BOOTSTRAP.alumni.length) PLACE.splice(0, PLACE.length, ...BOOTSTRAP.alumni);
  // v33: 정규직 · 인턴십 합쳐 업종별 비율 도넛 (Bklit식 — 숫자는 차트로, 그려지며 등장)
  const DCOL = ['#061F3A', '#0E4A84', '#3A6FA8', '#6F98C6', '#A9C1DC', '#D3DEEB', '#8A8F98'];
  (() => {
    const total = PLACE.length, svg = document.getElementById('donutSvg'), legend = document.getElementById('donutLegend'), donut = document.getElementById('donut');
    const rows = SECTORS.map(s => [s, PLACE.filter(p => p.sector === s).length]).filter(([, n]) => n).sort((a, b) => (a[0] === '기타') - (b[0] === '기타') || b[1] - a[1]);
    const R = 80, C = 2 * Math.PI * R, GAP = 1.5; let acc = 0;
    svg.setAttribute('aria-label', '업종별 비율: ' + rows.map(([s, n]) => `${escapeSource(s)} ${Math.round(n / total * 100)}%`).join(', '));
    svg.innerHTML = rows.map(([s, n], i) => { const len = n / total * C, seg = `<circle r="${R}" cx="100" cy="100" stroke="${DCOL[i % DCOL.length]}" stroke-dasharray="${Math.max(len - GAP, 0)} ${C}" stroke-dashoffset="${-acc}" data-s="${escapeSource(s)}" data-len="${Math.max(len - GAP, 0)}"></circle>`; acc += len; return seg; }).join('');
    legend.innerHTML = rows.map(([s, n], i) => `<li data-s="${escapeSource(s)}"><i style="background:${DCOL[i % DCOL.length]}"></i><span>${escapeSource(s)}</span><b>${Math.round(n / total * 100)}%</b></li>`).join('');
    const pct = Object.fromEntries(rows.map(([s, n]) => [s, Math.round(n / total * 100) + '%']));
    const hl = s => { donutTotal.textContent = s ? pct[s] : '100%'; donutName.textContent = s || '업종별 비율'; donut.classList.toggle('is-hl', !!s); svg.querySelectorAll('circle').forEach(c => c.classList.toggle('is-on', c.dataset.s === s)); legend.querySelectorAll('li').forEach(l => l.classList.toggle('is-on', l.dataset.s === s)); };
    legend.querySelectorAll('li').forEach(l => { l.addEventListener('mouseenter', () => hl(l.dataset.s)); l.addEventListener('mouseleave', () => hl(null)); });
    svg.querySelectorAll('circle').forEach(c => { c.addEventListener('mouseenter', () => hl(c.dataset.s)); c.addEventListener('mouseleave', () => hl(null)); });
    if (A) { const cs = [...svg.querySelectorAll('circle')]; cs.forEach(c => c.style.strokeDasharray = `0 ${C}`);
      const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.disconnect();
        cs.forEach((c, i) => { const o = { v: 0 }; A({ targets: o, v: +c.dataset.len, duration: 500, delay: i * 90, easing: EASE, update: () => c.style.strokeDasharray = `${o.v} ${C}` }); }); }), { threshold: 0.35 });
      io.observe(donut); }
  })();


  /* ===== ALUMNI 네트워크 (선택 A): 남색 띠 + 큰 450 + 합격 기관 로고 띠 ===== */
  const netSec = document.getElementById('network');
  // A: 흐르는 띠 (Anime.js 무한 반복, 5초 넘게 움직이므로 정지 버튼 필수 · 움직임 줄이기 설정이면 멈춘 상태)
  const tracks = [...document.querySelectorAll('.logos__track')];
  tracks.forEach(t => t.innerHTML += t.innerHTML);   // 끊김 없이 돌도록 한 번 더
  let marqs = [];
  const startMarquee = () => { if (!A || marqs.length) return; marqs = tracks.map(t => A({ targets: t, translateX: +t.dataset.dir < 0 ? ['0%', '-50%'] : ['-50%', '0%'], duration: 70000, easing: 'linear', loop: true })); };
  const marq = { play: () => marqs.forEach(m => m.play()), pause: () => marqs.forEach(m => m.pause()) };
  marqueePause.addEventListener('click', () => {
    const paused = marqueePause.getAttribute('aria-pressed') === 'true';
    marqueePause.setAttribute('aria-pressed', String(!paused)); marqueePause.setAttribute('aria-label', paused ? '흐르는 로고 멈추기' : '흐르는 로고 다시 움직이기');
    if (!marqs.length) return; paused ? marq.play() : marq.pause();
  });
  // 로고 띠: 화면에 들어오면 흐르기 시작
  const nwA = netSec.querySelector('.nw--a');
  const nwIO = A && new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { nwIO.disconnect(); startMarquee(); } }), { threshold: 0.2 });
  if (nwIO) nwIO.observe(nwA);
  if (A) startMarquee();
  dockPause.addEventListener('click', () => { marqueePause.click(); dockPause.setAttribute('aria-pressed', marqueePause.getAttribute('aria-pressed')); });

  /* ===== CURRICULUM: 팀 × 단계 표 (홈 펼침 패널과 같은 CUR 데이터 · 팀 순서 파생 → 퀀트 → IBD → 리서치) ===== */
  const matrixBody = document.getElementById('matrixBody');
  matrixBody.innerHTML = ['derivatives', 'quant', 'ibd', 'research'].map(k => { const d = CUR[k]; return `
    <div class="matrix__row matrix__body-row" role="row">
      <a class="matrix__team" role="rowheader" href="#cur-${k}" data-jump="cur-${k}">${d.en}</a>
      <span role="cell"><i class="mlv">Lv1 교육</i>${d.lv1}</span><span role="cell"><i class="mlv">Lv2 실습</i>${d.lv2}</span><span role="cell"><i class="mlv">Lv3 프로젝트</i>${d.lv3}</span>
      <span role="cell" class="matrix__out"><i class="mlv">Output</i>${d.out}</span>
    </div>`; }).join('');
  document.addEventListener('click', e => { const a = e.target.closest('[data-jump]'); if (!a) return; e.preventDefault(); jumpTo(a.dataset.jump); });
  function restoreSnapOnUser() { const r = document.documentElement, on = () => { r.style.scrollSnapType = ''; ['wheel', 'touchstart', 'keydown'].forEach(t => removeEventListener(t, on)); }; ['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, on, { passive: true, once: true })); }
  const jumpTo = id => { const el = document.getElementById(id); if (!el) return; const r = document.documentElement; r.style.scrollSnapType = 'none'; el.scrollIntoView({ behavior: 'smooth' }); restoreSnapOnUser(); el.classList.remove('is-target'); void el.offsetWidth; el.classList.add('is-target'); };

  // 커리큘럼 팀 바로가기: 지금 보이는 팀 표시
  const taLinks = [...document.querySelectorAll('.ta-jump a')];
  const taIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) taLinks.forEach(a => a.classList.toggle('is-on', a.dataset.jump === e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('.ta').forEach(s => taIO.observe(s));
  // 결과물 차례로 펼쳐지기 (Anime.js, 화면에 들어올 때 한 번)
  if (A) document.querySelectorAll('.works').forEach(w => { const ps = w.querySelectorAll('.works__p, .works__stamp'); ps.forEach(p => p.style.opacity = 0);
    const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.disconnect(); A({ targets: ps, opacity: [0, 1], duration: 400, delay: A.stagger(90), easing: EASE, complete: () => ps.forEach(p => p.style.opacity = '') }); }), { threshold: 0.3 }); io.observe(w); });

  /* ===== HISTORY: 연도 타임라인 (최신부터) + 기간 탭. 연혁 자료를 받으면 HIST에 줄만 추가 ===== */
  const HIST = [
    { y: '2026', items: [['Recruit', '39기 모집 · 파생상품 · 퀀트 · IBD · 리서치 4개 팀'], ['Session', '팀별 타 학회 교류 세션 (하반기 예정)']] },
    { y: '2025–26', items: [['Award', 'CFA Research Challenge', '한국 본선 진출']] },
    { y: '2025', items: [['Award', 'WorldQuant International Quant Championship', '한국 본선 2팀 진출']] },
    { y: '2024–25', items: [['Award', 'CFA Research Challenge', '한국 본선 진출']] },
    { y: '2023', items: [['Award', 'WorldQuant International Quant Championship', '한국 본선 입상'], ['Award', 'CFA Research Challenge', '한국 본선 입상']] },
    { y: '2022', items: [['Award', 'DB GAPS 투자대회 · DB 금융경제공모전', '본선 입상'], ['Award', 'CFA Research Challenge', '한국 본선 입상']] },
    { y: '2021', items: [['Award', 'CFA Research Challenge', '한국 본선 입상'], ['Award', '한국거래소 파생상품 경진대회', '본선 입상']] },
    { y: '2007', items: [['Founded', '한양금융공학회 설립 — 파생상품에 대한 관심을 학내의 깊이 있는 학습으로']] }
  ];
  if (Array.isArray(BOOTSTRAP.history) && BOOTSTRAP.history.length) HIST.splice(0, HIST.length, ...BOOTSTRAP.history);
  const PERIOD = { recent: y => +y.slice(0, 4) >= 2024, mid: y => +y.slice(0, 4) >= 2021 && +y.slice(0, 4) <= 2023, old: y => +y.slice(0, 4) >= 2018 && +y.slice(0, 4) <= 2020, archive: y => +y.slice(0, 4) < 2018 };
  const histSeg = document.getElementById('histSeg'), histList = document.getElementById('histList');
  const renderHist = p => {
    histSeg.querySelectorAll('.segment__item').forEach(b => b.setAttribute('aria-selected', String(b.dataset.p === p)));
    const ys = HIST.filter(h => PERIOD[p](h.y));
    const ivy = p === 'recent' ? '<p class="hist-ivy"><b>타임폴리오 IVY 학회</b>2년 연속 선정</p>' : '';
    const body = ys.map(h => `<div class="hy"><div class="hy__y">${escapeSource(h.y)}</div><ul class="hy__items">${h.items.map(([t, n, r]) =>
      `<li><span class="hy__tag${t === 'Award' ? ' hy__tag--award' : ''}">${escapeSource(t)}</span><span class="hy__t">${escapeSource(n)}</span>${r ? `<span class="hy__r">${escapeSource(r)}</span>` : '<span></span>'}</li>`).join('')}</ul></div>`).join('');
    const gap = p === 'old' ? '<div class="hy hy--gap"><div class="hy__y">2018 – 2020</div><p>이 기간 연혁은 정리하고 있습니다.</p></div>'
              : p === 'archive' ? '<div class="hy hy--gap"><div class="hy__y">2008 – 2017</div><p>이 기간 연혁은 정리하고 있습니다.</p></div>' : '';
    histList.innerHTML = ivy + (p === 'archive' ? gap + body : body + gap);
    if (A) A({ targets: histList.querySelectorAll('.hy'), opacity: [0, 1], translateY: [12, 0], duration: 320, delay: A.stagger(60), easing: EASE });
  };
  histSeg.addEventListener('click', e => { const b = e.target.closest('.segment__item'); if (b) renderHist(b.dataset.p); });
  renderHist('recent');

  /* ===== RECRUITING: 일정 날짜 띠 (7/13 ~ 8/3, 관리자가 수정하는 값) ===== */
  const SCHEDULE = { start: '2026-07-13', end: '2026-08-03', rows: [
    { k: '서류 접수', s: '07-13', e: '07-26', note: '26일 자정까지' },
    { k: '모집 설명회', s: '07-24', e: '07-24', note: '오후 7시 · Zoom', dot: true },
    { k: '서류 결과 발표', s: '07-27', e: '07-28', soft: true },
    { k: '스탁피치 제출', s: '07-30', e: '07-30', note: '리서치팀 지원자 · 자정', dot: true },
    { k: '대면 면접', s: '07-31', e: '08-02' },
    { k: '최종 합격 발표', s: '08-03', e: '08-03', dot: true }
  ] };
  if (Array.isArray(BOOTSTRAP.recruiting?.schedule?.rows) && BOOTSTRAP.recruiting.schedule.rows.length) Object.assign(SCHEDULE, BOOTSTRAP.recruiting.schedule);
  (() => {
    const g = document.getElementById('gantt'), d0 = new Date(SCHEDULE.start), d1 = new Date(SCHEDULE.end);
    const days = Math.round((d1 - d0) / 864e5) + 1; g.style.setProperty('--days', days);
    const idx = md => Math.round((new Date('2026-' + md) - d0) / 864e5);
    const axis = Array.from({ length: days }, (_, i) => { const d = new Date(d0.getTime() + i * 864e5), wk = d.getDay() === 0 || d.getDay() === 6;
      return `<span class="${wk ? 'is-wk' : ''}${d.getDate() === 1 || i === 0 ? ' is-m' : ''}">${d.getDate() === 1 || i === 0 ? (d.getMonth() + 1) + '/' : ''}${d.getDate()}</span>`; }).join('');
    g.innerHTML = `<div class="gantt__axis"><span></span>${axis}</div>` + SCHEDULE.rows.map(r => {
      const a = idx(r.s) + 2, b = idx(r.e) + 3;
      return `<div class="gantt__row"><span class="gantt__k">${escapeSource(r.k)}${r.note ? `<small>${escapeSource(r.note)}</small>` : ''}</span><span class="gantt__bar${r.dot ? ' gantt__bar--dot' : ''}${r.soft ? ' gantt__bar--soft' : ''}" style="grid-column:${a} / ${b}">${r.dot ? '' : (r.s === r.e ? '' : r.s.replace('-', '/').replace(/^0/, '') + ' – ' + r.e.replace(/^0?(\d+)-0?/, '$1/'))}</span></div>`;
    }).join('');
    if (A) { const bars = g.querySelectorAll('.gantt__bar'); bars.forEach(b => b.style.transform = 'scaleX(0)');
      const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.disconnect(); A({ targets: bars, scaleX: [0, 1], duration: 400, delay: A.stagger(80), easing: EASE }); }), { threshold: 0.3 }); io.observe(g); }
  })();

  function isAdmin() { return document.body.classList.contains('is-admin'); }
  function canEdit(p) { return !!BOOTSTRAP.session && (isAdmin() || p.id === BOOTSTRAP.session.id || p.userId === BOOTSTRAP.session.id); }
  const allExec = () => Object.values(EXEC).flat();
  /* 가입 승인 (시안 자리 데이터 — 실제는 Supabase 가입 신청 표) */
  const APPLY = BOOTSTRAP.applications || [];
  let apF = 'wait';
  function renderAp() {
    const rows = APPLY.filter(a => a.s === apF), L = { ok: '승인됨', no: '거절됨' };
    apBody.innerHTML = rows.length ? rows.map((a, i) => `<div class="ap-row" role="row"><span><b>${escapeSource(a.name)}</b></span><span class="num">${escapeSource(a.loginId || a.id)}</span><span>${a.gen == null ? '기수 미등록' : a.gen + '기'} · ${escapeSource(a.team)}</span><span class="num">${escapeSource(a.at)}</span>${a.s === 'wait'
      ? `<span class="ap-act"><button class="btn btn--primary btn--s" data-ap="ok" data-id="${escapeSource(a.id)}">승인</button><button class="btn btn--secondary btn--s" data-ap="no" data-id="${escapeSource(a.id)}">거절</button></span>`
      : `<span class="ap-act"><span class="ap-state">${L[a.s]}</span>${a.s === 'no' ? `<button class="btn btn--text btn--s" data-ap="ok" data-id="${escapeSource(a.id)}"><span class="btn__label">다시 승인</span></button>` : ''}</span>`}</div>`).join('')
      : '<p class="ap-empty">해당하는 신청이 없습니다.</p>';
    if (typeof pendingN !== 'undefined') pendingN.textContent = APPLY.filter(a => a.s === 'wait').length;
    apSeg.querySelectorAll('.segment__item').forEach(b => b.setAttribute('aria-selected', String(b.dataset.f === apF)));
  }
  // Approvals persist through the authorized admin API adapter.
  apSeg.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { apF = b.dataset.f; renderAp(); } });
  renderAp();
  /* ===== REPORTS (v59) — 시안 자리 데이터. 실제는 Supabase 리포트 표(scope: public | member) ===== */
  const TEAM_EN = ['Derivatives', 'Quant', 'IBD', 'Research'];
  const TEAM_KO2 = { Derivatives: '파생상품팀', Quant: '퀀트팀', IBD: 'IBD팀', Research: '리서치팀' };
  const RPT = BOOTSTRAP.reports || [];
  let rptTeam = 'all', rptKind = 'all';
  function renderRpt() {
    const member = document.body.classList.contains('is-member'), admin = document.body.classList.contains('is-admin');
    const seen = RPT.filter(r => r.scope === 'public' || member);   // v60: 학회원 공개는 비회원 목록에서 아예 안 보임
    const cnt = t => BOOTSTRAP.reportCounts?.[t] ?? seen.filter(r => t === 'all' || r.team === t).length;
    rptTabs.innerHTML = [['all', '전체']].concat(TEAM_EN.map(t => [t, t])).map(([k, l]) => `<li><a class="tabs__item" href="#" data-team="${k}"${k === rptTeam ? ' aria-current="page"' : ''}>${l}<span class="tabs__count">${cnt(k)}</span></a></li>`).join('');
    const SUBK = { Research: ['산업', '기업'], IBD: ['IPO', 'M&A'] }[rptTeam];   // v66 (사용자): 리서치 산업 · 기업, IBD IPO · M&A
    rptSub.hidden = !SUBK;
    rptSeg.innerHTML = [['all', '전체']].concat((SUBK || []).map(k => [k, k])).map(([k, l]) => `<button type="button" class="segment__item" data-kind="${k}" aria-pressed="${k === rptKind}">${l}</button>`).join('');
    const q = rptQ.value.trim().toLowerCase();
    const rows = seen.filter(r => (rptTeam === 'all' || r.team === rptTeam) && (!SUBK || rptKind === 'all' || r.kind === rptKind)
      && (!q || (r.co + r.title + TEAM_KO2[r.team] + r.kind).toLowerCase().includes(q)));
    rptBody.innerHTML = rows.map(r => {
      const locked = r.scope === 'member' && !member, reportId = encodeURIComponent(String(r.id || r.no));
      return `<tr><td class="col-cat"><span class="badge badge--team">${escapeSource(r.team)}</span></td>` +
        `<td class="col-co">${escapeSource(r.co)}</td><td class="col-title"><a class="table__title" href="${locked ? '/login' : '/reports/' + r.no}">${escapeSource(r.title)}</a>${r.scope === 'member' ? '<span class="rpt-lock"><svg class="icon" aria-hidden="true"><use href="#i-lock"/></svg>학회원 공개</span>' : ''}</td>` +
        `<td class="col-gen">${r.gen == null ? '기수 미등록' : r.gen + '기'}</td><td class="col-date num">${escapeSource(r.at)}</td>` +
        `<td class="col-file">${locked ? '<a class="file-btn is-locked" href="/login" aria-label="학회원 로그인 후 PDF 보기"><svg class="icon"><use href="#i-lock"/></svg></a>' : `<a class="file-btn" href="/api/reports/${reportId}/download" download="${(r.co + ' ' + r.title).replace(/[\\/:*?"<>|]/g, '')}.pdf" data-pdf aria-label="${escapeSource(r.co)} PDF 저장"><svg class="icon"><use href="#i-file"/></svg></a>`}</td>` +
        (admin ? `<td class="col-scope"><label class="sr-only" for="sc${reportId}">공개 범위</label><select class="rpt-scope" id="sc${reportId}" data-no="${reportId}"><option value="public"${r.scope === 'public' ? ' selected' : ''}>전체 공개</option><option value="member"${r.scope === 'member' ? ' selected' : ''}>학회원 공개</option></select></td>` : '') + '</tr>';
    }).join('');
    rptEmpty.hidden = rows.length > 0;
    document.querySelector('.rpt-table').hidden = !rows.length;
    // Report links retain their real routes.
  }
  rptTabs.addEventListener('click', e => { const a = e.target.closest('[data-team]'); if (!a) return; e.preventDefault(); rptTeam = a.dataset.team; rptKind = 'all'; renderRpt(); });
  rptSeg.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { rptKind = b.dataset.kind; renderRpt(); } });
  rptQ.addEventListener('input', renderRpt);
  // Visibility changes persist through the admin API adapter.
  /* ===== LOUNGE 면접 후기 (v65) — 시안 자리 데이터. 실제는 Supabase 면접 후기 표(회원 전용) =====
     검색 범위: t = 제목만, b = 내용만, tb = 제목+내용(기본). 내용에서 찾으면 찾은 부분을 제목 아래 한 줄로 */
  const IV = BOOTSTRAP.interviews || [];
  let ivT = 'all';
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const markQ = (s, q) => { if (!q) return esc(s); const i = s.toLowerCase().indexOf(q); return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length)); };
  function renderIv() {
    ivType.innerHTML = [['all', '전체'], ['정규직', '정규직'], ['인턴', '인턴']].map(([k, l]) => `<button type="button" class="segment__item" data-t="${k}" aria-pressed="${k === ivT}">${l}</button>`).join('');
    const q = ivQ.value.trim().toLowerCase(), sc = ivScope.value;
    const inT = r => (r.title + ' ' + r.co + ' ' + r.dept).toLowerCase().includes(q), inB = r => r.body.toLowerCase().includes(q);
    const rows = IV.filter(r => (ivT === 'all' || r.type === ivT) && (!q || (sc === 'a' ? (r.by || '').toLowerCase().includes(q) : sc === 't' ? inT(r) : sc === 'b' ? inB(r) : inT(r) || inB(r))));
    ivList.innerHTML = rows.map(r => {
      const showSnip = q && (sc === 'b' || sc === 'tb') && inB(r);
      let snip = '';
      if (showSnip) { const i = r.body.toLowerCase().indexOf(q), a = Math.max(0, i - 24), b = Math.min(r.body.length, i + q.length + 40); snip = (a ? '…' : '') + markQ(r.body.slice(a, b), q) + (b < r.body.length ? '…' : ''); }
      const tq = sc === 't' || sc === 'tb' ? q : '';
      return `<li class="iv-item"><div class="iv-item__top"><span class="iv-item__co">${markQ(r.co, tq)}</span><span>${markQ(r.dept, tq)}</span><span class="badge badge--tag">${escapeSource(r.type)}</span></div>` +
        `<h3 class="iv-item__title"><a href="/lounge/interviews/${encodeURIComponent(r.id)}">${markQ(r.title, tq)}</a></h3>` + (showSnip ? `<p class="iv-item__snip">${snip}</p>` : '') +
        `<div class="iv-item__meta"><span class="iv-by">${markQ(r.by, sc === 'a' ? q : '')}</span><br>${r.gen == null ? '기수 미등록' : r.gen + '기'} · <span class="num">${escapeSource(r.at)}</span></div></li>`;
    }).join('');
    ivEmpty.hidden = rows.length > 0; ivList.hidden = !rows.length;
    ivCount.textContent = q ? `'${ivQ.value.trim()}' 검색 결과 ${rows.length}건 · ${{ t: '제목', b: '내용', tb: '제목+내용', a: '작성자' }[sc]}` : `전체 ${rows.length}건`;
  }
  ivType.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { ivT = b.dataset.t; renderIv(); } });
  ivQ.addEventListener('input', renderIv); ivScope.addEventListener('change', renderIv);
  renderIv();
  // Original downloads retain their authored backend hrefs.
  /* ===== LOUNGE 공용 검색 목록 (v67): 팀 게시판 · Case Study — 면접 후기와 같은 방식 =====
     검색 범위 t = 제목, b = 내용, tb = 제목+내용. 내용에서 찾으면 제목 아래 한 줄 */
  function makeBoard(p, data, keyOf, filters, topHTML, metaHTML) {
    const T = document.getElementById(p + 'Type'), Q = document.getElementById(p + 'Q'), S = document.getElementById(p + 'Scope'),
      L = document.getElementById(p + 'List'), E = document.getElementById(p + 'Empty'), C = document.getElementById(p + 'Count');
    let f = 'all';
    function render() {
      T.innerHTML = [['all', '전체']].concat(filters.map(k => [k, k])).map(([k, l]) => `<button type="button" class="segment__item" data-t="${k}" aria-pressed="${k === f}">${l}</button>`).join('');
      const q = Q.value.trim().toLowerCase(), sc = S.value;
      const inT = r => r.title.toLowerCase().includes(q), inB = r => r.body.toLowerCase().includes(q);
      const rows = data.filter(r => (f === 'all' || keyOf(r) === f) && (!q || (sc === 'a' ? (r.by || '').toLowerCase().includes(q) : sc === 't' ? inT(r) : sc === 'b' ? inB(r) : inT(r) || inB(r))));
      L.innerHTML = rows.map(r => {
        const snipOn = q && (sc === 'b' || sc === 'tb') && inB(r); let snip = '';
        if (snipOn) { const i = r.body.toLowerCase().indexOf(q), a = Math.max(0, i - 24), b = Math.min(r.body.length, i + q.length + 40); snip = (a ? '…' : '') + markQ(r.body.slice(a, b), q) + (b < r.body.length ? '…' : ''); }
        return `<li class="iv-item"><div class="iv-item__top">${topHTML(r)}</div><h3 class="iv-item__title"><a href="/lounge/case-study/${encodeURIComponent(r.id)}">${markQ(r.title, sc === 't' || sc === 'tb' ? q : '')}</a></h3>` +
          (snipOn ? `<p class="iv-item__snip">${snip}</p>` : '') + `<div class="iv-item__meta">${metaHTML(r)}</div></li>`;
      }).join('');
      E.hidden = rows.length > 0; L.hidden = !rows.length;
      C.textContent = q ? `'${Q.value.trim()}' 검색 결과 ${rows.length}건 · ${{ t: '제목', b: '내용', tb: '제목+내용', a: '작성자' }[sc]}` : `전체 ${rows.length}건`;
    }
    T.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { f = b.dataset.t; render(); } });
    Q.addEventListener('input', render); S.addEventListener('change', render); render();
  }
  const CASES = BOOTSTRAP.cases || [];
  const CS_WHO = [];
  const whoText = () => CS_WHO.map(([t, n]) => t + ' ' + n).join(' · ');
  // Presenter names are supplied by the protected bootstrap.   // Case Study 작성자 = 발표자
  makeBoard('cs', CASES, r => r.topic, ['거시', '주식', '채권', '알파 전략'], r => `<span class="badge badge--tag">${escapeSource(r.topic)}</span>`, r => `<span class="iv-by">발표 ${markQ(r.by, csScope.value === 'a' ? csQ.value.trim().toLowerCase() : '')}</span><br>${r.gen == null ? '기수 미등록' : r.gen + '기'} · <span class="num">${escapeSource(r.at)}</span>`);
  /* ===== LOUNGE 일정표 (v68) — 실제는 Supabase 일정 표(관리자 · 팀장이 입력)
     team: 'all'(학회 공통) | Derivatives | Quant | IBD | Research. 정규 세션(매주 월 · 목 19:00~22:00)만 실제, 나머지는 (예시) ===== */
  const SCH = BOOTSTRAP.schedule || [];
  const SCH_TODAY = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10), SCH_LABEL = { cs: 'Case Study', all: '학회 공통', Derivatives: 'Derivatives', Quant: 'Quant', IBD: 'IBD', Research: 'Research' };
  let schY = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear(), schM = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCMonth(), schF = 'all', schSel = null;
  const ymd = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function renderSch() {
    schFilter.innerHTML = [['all', '전체 일정']].concat(['Derivatives', 'Quant', 'IBD', 'Research'].map(t => [t, t]), [['cs', 'Case Study']]).map(([k, l]) =>
      `<button type="button" class="segment__item" data-f="${k}" aria-pressed="${k === schF}">${k === 'all' ? '' : `<span class="sch-dot" style="--c: var(--t-${k})"></span>`}${l}</button>`).join('');
    schTitle.textContent = `${schY}. ${String(schM + 1).padStart(2, '0')}`;
    const ev = SCH.filter(e => schF === 'all' || e.team === schF);   // 전체 = 공통 + 모든 팀, 팀 = 그 팀 일정만
    const first = new Date(schY, schM, 1).getDay(), days = new Date(schY, schM + 1, 0).getDate();
    let html = DOW.map(d => `<div class="sch-dow" role="columnheader">${d}</div>`).join('');
    for (let i = 0; i < first; i++) html += '<div class="sch-day is-out" aria-hidden="true"></div>';
    for (let d = 1; d <= days; d++) {
      const k = ymd(schY, schM, d), es = ev.filter(e => e.d === k);
      html += `<button type="button" class="sch-day${k === SCH_TODAY ? ' is-today' : ''}" data-d="${k}" aria-pressed="${k === schSel}" aria-label="${schM + 1}월 ${d}일 일정 ${es.length}개"><span class="sch-day__n">${d}</span><span class="sch-day__dots">` +
        es.slice(0, 3).map(e => `<span class="sch-chip${e.team === 'cs' ? ' sch-chip--cs' : ''}" style="--c: var(--t-${e.team})">${escapeSource(e.w)}</span>` + (e.who ? `<span class="sch-who" tabindex="0">발표 ${(e.presenters || []).length}명<span class="sch-tip" role="tooltip">${(e.presenters || []).map(([t, n]) => `<span><b>${escapeSource(t)}</b>${escapeSource(n)}</span>`).join('')}</span></span>` : '')).join('') + '</span>' + (es.length > 3 ? `<span class="sch-more">+${es.length - 3}</span>` : '') + '</button>';
    }
    const rest = (7 - (first + days) % 7) % 7; for (let i = 0; i < rest; i++) html += '<div class="sch-day is-out" aria-hidden="true"></div>';
    schCal.innerHTML = html;
    const list = ev.filter(e => schSel ? e.d === schSel : e.d.startsWith(ymd(schY, schM, 1).slice(0, 7)));
    schListTitle.textContent = schSel ? `${+schSel.slice(5, 7)}월 ${+schSel.slice(8)}일 일정` : `${schM + 1}월 ${schF === 'all' ? '전체' : SCH_LABEL[schF]} 일정 ${list.length}개`;
    schList.innerHTML = list.length ? list.map(e => { const dt = new Date(e.d); return `<li class="sch-item${e.d < SCH_TODAY ? ' is-past' : ''}"><span class="sch-item__d">${+e.d.slice(5, 7)}.${e.d.slice(8)} (${DOW[dt.getUTCDay()]})</span><span class="sch-item__t num">${e.t === '23:59' ? '마감' : e.t}</span><span class="sch-item__w">${e.ex ? '(예시) ' : ''}${escapeSource(e.w)}${e.who ? `<small class="sch-item__who">발표 ${escapeSource(e.who)}</small>` : ''}</span><span class="sch-item__team"><span class="sch-dot" style="--c: var(--t-${e.team})"></span>${SCH_LABEL[e.team]}</span></li>`; }).join('')
      : '<li class="sch-empty">일정이 없습니다.</li>';
  }
  schFilter.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { schF = b.dataset.f; schSel = null; renderSch(); } });
  schCal.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { schSel = schSel === b.dataset.d ? null : b.dataset.d; renderSch(); } });
  document.querySelectorAll('.sch-nav').forEach(b => b.addEventListener('click', () => { schM += +b.dataset.m; if (schM < 0) { schM = 11; schY--; } if (schM > 11) { schM = 0; schY++; } schSel = null; renderSch(); }));
  renderSch();
  /* v76 메일 주소 복사 */
  document.addEventListener("click", async e => { const b = e.target.closest(".copy-mail"); if (!b) return;
    const t = b.dataset.copy; try { await navigator.clipboard.writeText(t); } catch { const x = document.createElement("textarea"); x.value = t; document.body.append(x); x.select(); document.execCommand("copy"); x.remove(); }
    b.classList.add("is-done"); b.querySelector("use").setAttribute("href", "#i-check"); b.querySelector(".btn__label").textContent = "복사됨";
    clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove("is-done"); b.querySelector("use").setAttribute("href", "#i-copy"); b.querySelector(".btn__label").textContent = "메일 주소 복사"; }, 2000); });
  window.__edReady = true; apply();
  installLiveAdapters();

  route();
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
      const rawNext = new URLSearchParams(location.search).get('next') || '/';
      const target = rawNext.startsWith('/') && !rawNext.startsWith('//') ? new URL(rawNext, location.origin) : new URL('/', location.origin);
      location.assign(target.origin === location.origin ? target.href : '/');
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
    const confirmMismatch = () => {
      const password = document.getElementById('suPw').value;
      const confirmation = document.getElementById('suPw2').value;
      if (confirmation && confirmation !== password) fieldMessage(signup, 'suPw2', '비밀번호가 서로 다릅니다.');
      else fieldHelp(signup, 'suPw2');
    };
    ['suPw', 'suPw2'].forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', confirmMismatch);
      input.addEventListener('blur', confirmMismatch);
    });
    signup.addEventListener('submit', async (event) => {
      event.preventDefault();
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
        ['suPw', password.length >= 8 && password.length <= 128 && /[A-Za-z]/.test(password) && /\d/.test(password) ? '' : '영문 · 숫자를 섞어 8~128자로 입력하세요.'],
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
      try {
        const result = await request('/api/auth/signup', json({ name, cohort, team, loginId, password, passwordConfirm, email, privacyConsent }));
        signupResult(result.message || '가입 신청을 받았습니다. 관리자가 확인한 뒤 승인 여부를 안내합니다.');
        signup.querySelectorAll('input:not([type=checkbox]), select, .auth-check').forEach((element) => { element.disabled = true; });
        const submit = signup.querySelector('.auth-submit');
        if (submit) submit.disabled = true;
      } catch (error) {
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
      }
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

  if (typeof APPLY !== 'undefined' && typeof apBody !== 'undefined') {
    apBody.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-ap]');
      if (!button) return;
      button.disabled = true;
      const action = button.dataset.ap === 'ok' ? 'approve' : 'reject';
      try { await request('/api/admin/users/' + encodeURIComponent(button.dataset.id) + '/' + action, { method: 'POST' }); location.reload(); }
      catch (error) { button.disabled = false; showResult('adminResult', error.message, true); }
    });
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
      '<div class="report-card__foot"><span class="num">' + escapeHtml(row.at) + '</span><a class="report-card__pdf" href="/api/reports/' + id + '/download" download="' + escapeHtml(filename) + '.pdf" data-pdf><svg class="icon"><use href="#i-file"/></svg>PDF</a></div></article>';
  }).join('');
}

function installProfileEditor() {
  if (location.pathname !== '/member/edit') return;
  const form = document.getElementById('editForm');
  if (!form) return;
  const bootstrap = window.__HYFE_BOOTSTRAP || {};
  const admin = document.body.classList.contains('is-admin');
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
      '</div><div class="person__info"><p class="person__name">' + escapeHtml(profile.name) + '</p><p class="person__gen">' + escapeHtml(profile.cohort ?? '') + '기</p><p class="person__role">' + escapeHtml(profile.roleTitle || '') + '</p><p class="person__dept">' + escapeHtml(profile.department || '') + '</p>' +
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
  const preview = () => {
    if (!selectedProfile) return;
    fillCard({ ...selectedProfile, name: document.getElementById('eName').value, cohort: document.getElementById('eGen').value, roleTitle: document.getElementById('eRole').value, department: document.getElementById('eDept').value, careers: readCareers() });
  };
  const loadProfile = async () => {
    if (!profileId) return;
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
      document.getElementById('eConsent').checked = Boolean(selectedProfile.publicConsentAt ?? selectedProfile.publicConsent);
      const careers = document.getElementById('eCareers');
      careers.innerHTML = (selectedProfile.careers || []).map(careerRow).join('');
      document.getElementById('eGen').disabled = !admin;
      document.getElementById('eRole').disabled = !admin;
      fillCard(selectedProfile);
    } catch (error) {
      const saved = document.getElementById('eSaved');
      saved.hidden = false;
      saved.textContent = error.message;
      saved.classList.add('is-error');
    }
  };
  const selector = document.getElementById('eWho');
  if (selector) {
    selector.closest('.field')?.classList.toggle('admin-only', !admin);
    const profiles = bootstrap.profiles || [];
    selector.innerHTML = profiles.map((profile) => '<option value="' + escapeHtml(profile.id) + '">' + escapeHtml(profile.name) + '</option>').join('');
    const requestedProfile = new URLSearchParams(location.search).get('profile');
    if (admin && profiles.length) profileId = profiles.find((profile) => profile.id === requestedProfile)?.id || profiles[0].id;
    selector.value = profileId || '';
    selector.addEventListener('change', () => { profileId = selector.value; photoPreview = ''; void loadProfile(); });
  }
  document.getElementById('eAdd')?.addEventListener('click', () => { document.getElementById('eCareers').insertAdjacentHTML('beforeend', careerRow()); preview(); });
  document.getElementById('eCareers')?.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) { button.closest('.career-row').remove(); preview(); }
  });
  form.addEventListener('input', preview);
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
    const saved = document.getElementById('eSaved');
    saved.hidden = true;
    saved.classList.remove('is-error');
    const payload = {
      name: document.getElementById('eName').value.trim(),
      department: document.getElementById('eDept').value.trim(),
      careers: readCareers(),
      publicConsent: document.getElementById('eConsent').checked,
    };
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
      saved.hidden = false;
      saved.textContent = '저장했습니다. Member 카드에 바로 반영됩니다.';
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
    if (prefix === 'cs' && selected !== 'all') params.set('category', selected);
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
  const initialKind = initial.get('subKind');
  if (initialKind) rptKind = ({ corporate: '기업', industry: '산업', ipo: 'IPO' })[initialKind] || initialKind;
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
