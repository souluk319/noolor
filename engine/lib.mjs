// 모든 도구가 같이 쓰는 부분: 설정 읽기, 브라우저 열기, 로그인, 읽기 전용 잠금, 요소 찾기.
// 쇼케이스 폴더 하나 = showcase.json + assets/ + flows/ + player/ (+ 작업 기록 폴더)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ENGINE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(ENGINE, '..');
export const q = (n) => Math.round(n * 10000) / 10000;
export const say = (...a) => console.log(...a);

export const hasFfmpeg = () => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };

// ── 설정
export const DEFAULTS = {
  browser: { viewport: { width: 1568, height: 782 }, dpr: 2, locale: 'ko-KR', timezone: 'Asia/Seoul', colorScheme: 'light', storage: {} },
  app: { ready: 'body', main: null, loading: [], loadingText: '불러오는 중|로딩 중|Loading' },
  readonly: { postPolicy: 'block', allowPost: [], forbid: [] },
  labels: { start: '시작하기', home: '처음으로', menuHome: '메인 화면', next: "다음은 '{name}'입니다.", outro: '' },
  theme: { accent: '#a9d8ee', surface: '#16181d', highlight: '#a9d8ee' }, // 강조색의 기본은 우리 제품들이 같이 쓰는 하늘색
  maskEmails: true,
  mask: [], sensitive: [], sets: {}, flows: [],
};
// ── 밖에 나가면 안 되는 설정
// 제품 주소, 바꿀 이름(mask), 금지어(sensitive)는 바꾸기 전 이름이 그대로 적히므로 <작업 폴더>/private.json 에 둔다.
// showcase.json 에 적으면 다음에 도구가 읽을 때 옮긴다. 같은 것이 양쪽에 있으면 showcase.json 에 새로 적은 것이 이긴다
const privateFile = (sc) => join(sc.work, 'private.json');
const readPrivate = (sc) => (existsSync(privateFile(sc)) ? JSON.parse(readFileSync(privateFile(sc), 'utf8')) : {});
const splitPrivate = (raw) => {
  const open = { ...raw, product: { ...raw.product } }, own = { product: {} };
  for (const k of ['url', 'hostMustMatch']) if (open.product[k]) { own.product[k] = open.product[k]; delete open.product[k]; }
  for (const k of ['mask', 'sensitive']) if (open[k]?.length) { own[k] = open[k]; delete open[k]; }
  return { open, own, has: !!(Object.keys(own.product).length || own.mask || own.sensitive) };
};
const joinPrivate = (a, b) => {
  const rules = new Map([...(a.mask || []), ...(b.mask || [])].map((m) => [JSON.stringify([m[0], m[1] || 'g']), m]));
  return { product: { ...a.product, ...b.product }, mask: [...rules.values()], sensitive: [...new Set([...(a.sensitive || []), ...(b.sensitive || [])])] };
};
const writeJson = (file, v) => writeFileSync(file, JSON.stringify(v, null, 2) + '\n');

export const loadShowcase = (dirArg) => {
  const dir = resolve(dirArg || '.');
  const file = join(dir, 'showcase.json');
  if (!existsSync(file)) throw new Error(`showcase.json 이 없습니다: ${file}\n먼저 init 으로 쇼케이스 폴더를 만드세요.`);
  const raw = JSON.parse(readFileSync(file, 'utf8')), work = resolve(dir, raw.work || '.work');
  mkdirSync(work, { recursive: true });
  if (splitPrivate(raw).has) saveShowcase({ file, work }, raw);
  const cfg = readRaw({ file, work });
  for (const k of ['browser', 'app', 'readonly', 'labels', 'theme']) cfg[k] = { ...DEFAULTS[k], ...(cfg[k] || {}) };
  for (const k of ['mask', 'sensitive', 'sets', 'flows']) cfg[k] ??= DEFAULTS[k];
  cfg.maskEmails ??= true;
  // 모바일 기기로 찍으면 창 크기도 모바일이다. 가로로 긴 창 크기(PC 기본값)가 남아 있으면 390×844 로 본다
  if (cfg.browser.device && !(raw.browser.viewport?.height > raw.browser.viewport?.width)) cfg.browser.viewport = { ...MOBILE_SIZE };
  const { width, height } = cfg.browser.viewport;
  if (width % 2 || height % 2) throw new Error('창 크기는 가로·세로 모두 짝수여야 합니다(영상 규격)');
  return { dir, file, cfg, work,
    // 주소는 제품을 열 때만 필요하다. 폴더만 넘겨받아 엮거나 문구를 고칠 때는 없어도 된다
    get base() {
      if (!cfg.product.url) throw new Error(`제품 주소가 없습니다. showcase.json 의 product.url 에 적으면 ${privateFile({ work })} 로 옮겨 둡니다`);
      return cfg.product.url.replace(/\/+$/, '');
    } };
};
// ── 색 배합
// 섹션 배경(bg), 제목 글자(title), 포인트(accent), 말풍선·조작기 판(surface). 제품 색은 제품 화면에서 뽑은 포인트(theme.product, 없으면 theme.accent)를 쓴다.
// 8종 모두 제목·설명·버튼·말풍선 글자 대비가 4.5:1 이상이다(가장 낮은 것이 주황 버튼 글자 4.8)
export const PALETTES = {
  product: { name: '제품 색', bg: '#f4f5f7', title: '#15171c', accent: null, surface: '#ffffff' },
  orange: { name: '주황', bg: '#e9edeb', title: '#141a17', accent: '#cf3f12', surface: '#f8faf9' },
  midnight: { name: '한밤', bg: '#222b27', title: '#f3f6f4', accent: '#ff7a50', surface: '#18201c' },
  nightsea: { name: '밤바다', bg: '#101a2e', title: '#eef3ff', accent: '#7aa2ff', surface: '#1b2844' },
  sea: { name: '바다', bg: '#e8f2f8', title: '#0d2433', accent: '#0a6ebd', surface: '#ffffff' },
  forest: { name: '숲', bg: '#edf4ee', title: '#14261b', accent: '#1f7a4a', surface: '#ffffff' },
  rose: { name: '장미', bg: '#fbeff2', title: '#2b141b', accent: '#c42d5c', surface: '#ffffff' },
  mono: { name: '흑백', bg: '#ffffff', title: '#111417', accent: '#111417', surface: '#ffffff' },
};
const hex = (c) => { let h = String(c || '').trim().replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return /^[0-9a-f]{6}$/i.test(h) ? '#' + h.toLowerCase() : null; };
const lum = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const best = (c) => (contrast(c, '#ffffff') >= contrast(c, '#111417') ? '#ffffff' : '#111417');
export const mixColor = (a, b, p) => '#' + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * p + parseInt(b.slice(k, k + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('');
// theme.palette 가 있으면 배합에서 색을 정하고 theme.custom 으로 하나씩 덮는다. 버튼 글자(onAccent)와 그림자(shadow)는 비워 두면 자동이다.
// palette 가 없으면 예전 그대로(accent·surface·highlight)라 이미 만든 쇼케이스의 색은 바뀌지 않는다
export const resolveTheme = (t = {}) => {
  if (!t.palette) return { theme: t, warn: [] };
  const p = PALETTES[t.palette];
  if (!p) throw new Error(`theme.palette 는 ${Object.keys(PALETTES).join(', ')} 가운데 하나다: ${t.palette}`);
  const c = { ...t.custom }, bad = Object.entries(c).filter(([, v]) => v && !hex(v)).map(([k]) => k);
  if (bad.length) throw new Error(`theme.custom 의 색은 #rrggbb 꼴로 적는다: ${bad.join(', ')}`);
  const pick = (k, d) => hex(c[k]) || d;
  const bg = pick('bg', p.bg), title = pick('title', p.title), accent = pick('accent', p.accent || hex(t.product) || hex(t.accent) || '#5b52de'), surface = pick('surface', p.surface);
  const onAccent = pick('onAccent', best(accent)), onSurface = best(surface);
  const shadow = pick('shadow', lum(bg) < 0.2 ? '#000000' : mixColor(accent, '#15171c', 0.35));
  const theme = { palette: t.palette, bg, title, accent, surface, onAccent, onSurface, shadow,
    // 볼 곳 테두리는 밝은 제품 화면 위에 그린다. 포인트가 묻히면 진한 색으로
    ring: contrast(accent, '#f5f6fa') >= 3 ? accent : '#111417', highlight: pick('highlight', accent) };
  // 잘 안 읽히면 알리되 막지 않는다(사람이 일부러 고른 색일 수 있다)
  const warn = [['제목 글자', title, bg], ['설명 글자', mixColor(title, bg, 0.74), bg], ['버튼 글자', onAccent, accent], ['말풍선 글자', onSurface, surface]]
    .filter(([, a, b]) => contrast(a, b) < 4.5).map(([n, a, b]) => `색: ${n}가 배경과 잘 구분되지 않는다(대비 ${contrast(a, b).toFixed(1)}:1, 4.5:1 이상을 권한다)`);
  return { theme, warn };
};
// 저장: 밖에 나가면 안 되는 설정은 private.json 에 더하고 나머지만 showcase.json 에 적는다
export const saveShowcase = (sc, raw) => {
  const { open, own, has } = splitPrivate(raw);
  if (has) writeJson(privateFile(sc), joinPrivate(readPrivate(sc), own));
  writeJson(sc.file, open);
};
// 읽기: 두 파일을 합친 설정. 고쳐서 saveShowcase 로 돌려준다
export const readRaw = (sc) => {
  const raw = JSON.parse(readFileSync(sc.file, 'utf8')), own = joinPrivate(readPrivate(sc), raw);
  return { ...raw, product: own.product, ...(own.mask.length ? { mask: own.mask } : {}), ...(own.sensitive.length ? { sensitive: own.sensitive } : {}) };
};
// 막은 요청에는 제품 서버 주소가 적힌다. 찍은 결과(meta.json)가 아니라 작업 폴더에 세트별로 남긴다
export const keepBlocked = (sc, bySet) => {
  const file = join(sc.work, 'blocked.json');
  writeJson(file, { ...(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}), ...bySet });
};

// .env 는 쇼케이스 폴더와 그 위 폴더 3단계까지 찾는다. 값은 어디에도 찍지 않는다
export const loadEnv = (dir) => {
  const env = {};
  let d = resolve(dir);
  for (let i = 0; i < 4; i++) {
    const p = join(d, '.env');
    if (existsSync(p)) {
      for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
    const up = dirname(d); if (up === d) break; d = up;
  }
  return env;
};

// 재생기 두 파일을 쇼케이스 폴더에 맞춰 둔다(도구에 든 것이 기준이다)
export const syncPlayer = (dir) => {
  mkdirSync(join(dir, 'player'), { recursive: true });
  for (const f of ['player.js', 'player.css']) copyFileSync(join(ROOT, 'player', f), join(dir, 'player', f));
};

// ── 읽기 전용 잠금
// 1) 요청 잠금: 로그인 뒤에는 GET 만 내보낸다. 바꾸는 요청(PUT·PATCH·DELETE)은 항상 막고, POST 는 설정에 따라 막는다
// 2) 버튼 잠금: 저장·삭제·승인처럼 무언가를 바꾸는 이름의 버튼은 누르지 않는다
export const FORBID = [
  '저장', '삭제', '제거', '승인', '반려', '거부', '게시', '배포', '발행', '재스캔', '재시도', '재실행', '다시 실행', '동기화', '내보내기', '보내기', '전송',
  '등록', '생성', '추가$', '적용', '초기화', '실행', '확정', '제출', '결제', '구매', '취소$', '로그아웃', '탈퇴', '업로드', '가져오기',
  'save', 'delete', 'remove', 'approve', 'reject', 'publish', 'deploy', 'rescan', 'retry', 'sync', 'export', 'send', 'submit', 'create', '^add\\b', 'apply',
  'reset', '^run\\b', 'confirm', 'pay', 'purchase', 'log ?out', 'sign ?out', 'upload', 'import',
];
export const forbidRe = (cfg) => new RegExp([...FORBID, ...(cfg.readonly.forbid || [])].join('|'), 'i');

// 브라우저를 여는 설정. browser.device 에 기기 이름(Pixel 7, iPhone 14 …)을 적으면 그 기기처럼 연다:
// 모바일 화면 처리(isMobile), 터치, 브라우저 이름(userAgent). 둘러보기·로그인·찍기가 모두 이것을 쓴다
const MOBILE_SIZE = { width: 390, height: 844 };
export const contextOf = async (b) => {
  const same = { viewport: b.viewport, colorScheme: b.colorScheme, locale: b.locale, timezoneId: b.timezone };
  if (!b.device) return same;
  const { devices } = await import('playwright'), d = devices[b.device];
  if (!d?.isMobile) throw new Error(`browser.device 를 알 수 없습니다: ${b.device} (예: Pixel 7, iPhone 14, Galaxy S9+)`);
  return { ...same, isMobile: true, hasTouch: true, userAgent: d.userAgent };
};

export const openBrowser = async (sc, { dpr, record } = {}) => {
  const { chromium } = await import('playwright');
  const b = sc.cfg.browser, options = await contextOf(b);
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    ...options, deviceScaleFactor: dpr ?? b.dpr,
    // 사람이 직접 로그인해 둔 상태가 있으면 그것으로 연다(engine/session.mjs). 그러면 계정을 넣는 단계를 건너뛴다
    ...(existsSync(join(sc.work, 'session.json')) ? { storageState: join(sc.work, 'session.json') } : {}),
  });
  // 화면에 나오면 안 되는 글자를 데모용으로 바꿔 놓는다(찍기 전에 화면에서 바꾼다)
  const rules = [...sc.cfg.mask];
  if (sc.cfg.maskEmails) rules.push(['[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)*\\.[a-z]{2,}', 'gi', 'user@example.com']);
  await ctx.addInitScript(({ rules, storage, css }) => {
    try { for (const [k, v] of Object.entries(storage || {})) localStorage.setItem(k, v); } catch {}
    const RULES = rules.map(([p, f, to]) => [new RegExp(p, f || 'g'), to]);
    if (!RULES.length && !css.length) return;
    // 자리로 가리기: 이름을 미리 알 수 없는 곳(목록의 사용자 이름, 프로필 사진)은 선택자로 집어 통째로 바꾼다. 바꿀 말이 "blur" 면 흐리게 한다
    const maskCss = () => {
      for (const [sel, to] of css) for (const e of document.querySelectorAll(sel)) {
        if (to === 'blur') { if (e.style.filter !== 'blur(7px)') e.style.filter = 'blur(7px)'; }
        else if (e.textContent !== to) e.textContent = to;
      }
    };
    const mask = (rootNode) => {
      maskCss();
      const w = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        let t = n.nodeValue, changed = false;
        for (const [re, to] of RULES) { const u = t.replace(re, to); if (u !== t) { t = u; changed = true; } }
        if (changed) n.nodeValue = t;
      }
    };
    const boot = () => {
      mask(document.body);
      new MutationObserver(() => mask(document.body)).observe(document.body, { childList: true, subtree: true, characterData: true });
    };
    if (document.body) boot(); else addEventListener('DOMContentLoaded', boot);
  }, { rules, storage: b.storage, css: sc.cfg.maskCss || [] });

  const guard = { loggingIn: false, blocked: [], posts: [] };
  const allow = (sc.cfg.readonly.allowPost || []).map((p) => new RegExp(p));
  await ctx.route('**/*', (route) => {
    const req = route.request(), m = req.method();
    if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS' || guard.loggingIn) return route.continue();
    const u = req.url().split('?')[0];
    if (m === 'POST') {
      if (allow.some((re) => re.test(req.url())) || sc.cfg.readonly.postPolicy === 'log') { guard.posts.push(u); return route.continue(); }
    }
    guard.blocked.push(`${m} ${u}`);
    return route.abort('blockedbyclient');
  });
  const page = await ctx.newPage();
  return { browser, ctx, page, guard };
};

// 주소가 약속한 환경인지 확인한다(예: 스테이징에서만)
export const checkHost = (sc) => {
  const must = sc.cfg.product.hostMustMatch;
  if (must && !new RegExp(must).test(sc.base)) throw new Error(`이 쇼케이스는 ${must} 에 맞는 주소에서만 찍습니다: ${sc.base}`);
};

// 로그인: 그 제품의 로그인 화면에만 테스트 계정을 넣는다. 값은 기록하지 않는다
export const login = async (sc, s) => {
  const { page, guard } = s, L = sc.cfg.login, A = sc.cfg.app;
  checkHost(sc);
  await page.goto(sc.base + (L?.path || '/'));
  if (!L) { await page.waitForSelector(A.ready, { timeout: 30000, state: A.ready === 'body' ? 'attached' : 'visible' }); return 'no-login'; }
  const passSel = L.pass || 'input[type="password"]';
  await page.waitForSelector(`${L.done || A.ready}, ${passSel}`, { timeout: 30000 });
  if (!(await page.locator(passSel).count())) return 'already';
  const env = { ...loadEnv(sc.dir), ...process.env };
  const id = env[L.userEnv], pw = env[L.passEnv];
  if (!id || !pw) throw new Error(`.env 에 ${L.userEnv} / ${L.passEnv} 가 없습니다`);
  if (new URL(page.url()).origin !== new URL(sc.base).origin) throw new Error('로그인 화면이 제품 주소와 다른 곳입니다: ' + new URL(page.url()).origin);
  guard.loggingIn = true;
  await page.locator(L.user || 'input:not([type="password"]):not([type="hidden"]):not([type="checkbox"])').first().fill(id);
  await page.locator(passSel).first().fill(pw);
  const submit = L.submit ? loc(page, L.submit, {}, sc.cfg) : page.locator('button[type="submit"], input[type="submit"]').first();
  await submit.first().click();
  try { await page.waitForSelector(L.done || A.ready, { timeout: 30000 }); }
  catch { guard.loggingIn = false; throw new Error('LOGIN_FAILED: 테스트 계정으로 로그인되지 않았습니다'); }
  await page.waitForLoadState('networkidle').catch(() => {});
  guard.loggingIn = false;
  return 'ok';
};

// ── 요소 찾기. 글로 적은 위치 지정을 Playwright 로 바꾼다
// "css"  |  { css, hasText, nth }  |  { text, exact }  |  { role, name, exact }  |  { menu: "/path" }  |  { placeholder }  |  { label }
// 공통: in("main" | css) 로 범위를 좁히고, row(고른 행 이름) 로 pick 에서 고른 행 안에서 찾는다. re: true 면 name/text/hasText 를 정규식으로 읽는다
export const loc = (page, spec, vars = {}, cfg = DEFAULTS) => {
  if (typeof spec === 'string') return page.locator(spec);
  const rx = (v) => (spec.re ? new RegExp(v) : v);
  let root = page;
  if (spec.row) { if (!vars[spec.row]) throw new Error(`고른 행이 없습니다: ${spec.row}`); root = vars[spec.row](page); }
  else if (spec.in) root = page.locator(spec.in === 'main' ? (cfg.app.main || 'body') : spec.in);
  else if (spec.within) root = loc(page, spec.within, vars, cfg).first();   // 다른 위치 지정 안에서 찾는다
  let l;
  if (spec.menu) l = root.locator(`a[href="${spec.menu}"]`);
  else if (spec.role) l = root.getByRole(spec.role, spec.name == null ? {} : { name: rx(spec.name), exact: !!spec.exact });
  else if (spec.text != null) l = root.getByText(rx(spec.text), { exact: spec.exact !== false });
  else if (spec.placeholder) l = root.getByPlaceholder(rx(spec.placeholder));
  else if (spec.label) l = root.getByLabel(rx(spec.label));
  else if (spec.css) l = root.locator(spec.css);
  else if (spec.row || spec.within) l = root;
  else throw new Error('위치 지정을 읽을 수 없습니다: ' + JSON.stringify(spec));
  if (spec.hasText != null) l = l.filter({ hasText: rx(spec.hasText) });
  if (spec.notText != null) l = l.filter({ hasNotText: rx(spec.notText) });
  if (spec.nth != null) l = l.nth(spec.nth);
  else if (spec.last) l = l.last();
  return l;
};

// 로딩이 끝나고 데이터가 채워질 때까지 기다린다
export const makeReady = (page, cfg) => async (ms = 45000) => page.waitForFunction(({ sel, loading, text }) => {
  const m = sel ? document.querySelector(sel) : document.body;
  if (!m) return false;
  const marks = [...m.querySelectorAll(['[class*="skeleton"]', '[class*="animate-pulse"]', '[aria-busy="true"]', ...loading].join(','))];
  if (marks.length) {
    // 늘 떠 있는 표시(몇 시간째 도는 동기화 막대와 안내 띠)는 로딩이 아니다. 글자가 없는 것은 뼈대일 수 있어 좁을 때만,
    // 글자가 있는 것은 이미 내용을 보여 주고 있으므로 화면의 30%까지 봐준다. 거기에 본문 글자가 6초 동안 그대로면 다 뜬 것으로 본다
    const part = (list) => list.reduce((n, e) => { const r = e.getBoundingClientRect(); return n + Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); }, 0) / (innerWidth * innerHeight);
    const says = (e) => (e.innerText || '').trim().length > 1;
    const len = m.innerText.length, now = performance.now(), was = (window.__psSteady ??= { len, at: now });
    if (was.len !== len) Object.assign(was, { len, at: now });
    if (part(marks.filter((e) => !says(e))) > 0.05 || part(marks.filter(says)) > 0.3 || len < 120 || now - was.at < 6000) return false;
  }
  if (text && new RegExp(text).test(m.innerText)) return false;
  const tb = m.querySelector('tbody');
  // 표가 있으면 칸이 여럿인 줄이 하나라도 있어야 다 뜬 것으로 본다(칸 하나짜리 줄은 '불러오는 중' 같은 안내다). 비었다는 안내가 있으면 그것도 다 뜬 것이다
  if (tb && ![...tb.querySelectorAll('tr')].some((r) => r.children.length > 1 && r.innerText.trim()) && !/0건|없습니다|No (data|results)/i.test(m.innerText)) return false;
  return true;
}, { sel: cfg.app.main, loading: cfg.app.loading || [], text: cfg.app.loadingText || '' }, { timeout: ms })
  .then(() => page.waitForTimeout(500)).then(() => true).catch(() => false);

// 민감 정보처럼 생긴 글자를 찾는다. 찍을 때 남긴 화면 글자와 말풍선 문구에 쓴다
export const findSensitive = (text, words = [], allow = []) => {
  const hits = [];
  // allow: 살펴보고 괜찮다고 판단한 글자(showcase.json 의 sensitiveAllow). 패키지 이름처럼 꼴만 닮은 것을 적는다
  const add = (kind, v) => { if (!allow.some((a) => a.toLowerCase() === v.toLowerCase()) && !hits.some((h) => h.v === v)) hits.push({ kind, v: v.slice(0, 60) }); };
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)) if (!/@example\.(com|org)$/i.test(m[0]) && !/@\d/.test(m[0])) add('이메일 꼴', m[0]);
  // 사설 IP: 점뿐 아니라 줄표·밑줄로 이은 꼴(ssh-192-168-0-10, node_10_0_3_7)도 찾는다. 구분자가 섞이거나 앞뒤에 숫자가 더 붙으면 날짜·버전으로 보고 넘긴다
  for (const m of text.matchAll(/(?<![\d.])(\d{1,3})([.\-_])(\d{1,3})\2(\d{1,3})\2(\d{1,3})(?![\d]|[.\-_]\d)/g)) {
    const [a, b, c, d] = [m[1], m[3], m[4], m[5]].map(Number);
    if ([a, b, c, d].every((n) => n <= 255) && (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31))) add('내부 IP 꼴', m[0]);
  }
  for (const m of text.matchAll(/\b(?:eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{6,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|xox[abp]-[\w-]{20,})\b/g)) add('키·토큰 꼴', m[0]);
  // 서버·노드 이름 꼴: 흔한 머리말 + 숫자(db02, Server34, web-01), 사내 주소 꼬리(.local .internal .corp .lan)
  for (const m of text.matchAll(/(?<![+./@\w-])(?:srv|server|host|node|db|was|web|app|api|vm|worker|master|prod|stg|dev|mysql|redis|kafka|nginx)[-_]?\d{1,4}\b(?!\.\d)/gi)) add('서버 이름 꼴', m[0]);
  for (const m of text.matchAll(/\b[\w-]+(?:\.[\w-]+)*\.(?:local|internal|corp|lan|intra)\b/gi)) add('서버 이름 꼴', m[0]);
  for (const w of words) if (w && text.toLowerCase().includes(String(w).toLowerCase())) add('적어 둔 금지어', String(w));
  return hits;
};

// 전환 영상이 너무 길면(느린 조회를 기다리느라) 앞뒤는 그대로 두고 가운데를 빨리 감아 max 초에 맞춘다
export const retime = (durs, max, head = 0.7, tail = 0.9) => {
  const total = durs.reduce((a, b) => a + b, 0);
  if (!max || total <= max) return durs;
  let t = 0; const mid = [];
  durs.forEach((d, i) => { if (t >= head && t + d <= total - tail) mid.push(i); t += d; });
  const midSum = mid.reduce((a, i) => a + durs[i], 0), keep = total - midSum;
  if (!midSum || keep >= max) return durs;
  const k = (max - keep) / midSum, set = new Set(mid);
  return durs.map((d, i) => (set.has(i) ? d * k : d));
};
