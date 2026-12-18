// 장면 찾기: 둘러본 화면에서 보기만 바꾸는 것(탭, 거르기, 목록의 링크, 검색창)을 하나씩 눌러 보고, 무엇이 달라지는지 비교해 점수를 매긴다.
// 실행: node engine/scenes.mjs <쇼케이스 폴더> [--pages=10] [--clicks=8] [--stories=6] [--minutes=12] [--focus=화면이름,…]   (explore 를 먼저 돌린다)
// 결과: <작업 폴더>/scenes/scenes.json, summary.md, 앞뒤 화면 사진. 이야기 줄기(stories)는 실제로 이어서 눌러 본 것만 적는다
// 안전: 요청 잠금(GET 만)이 그대로 걸려 있고, 사람이 하나씩 보고 누르는 것이 아니므로 버튼 잠금을 찍기보다 더 좁힌다.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSensitive, forbidRe, loadShowcase, loc, login, makeReady, openBrowser, say } from './lib.mjs';
import { selectorOf } from './selectors.mjs';

// ── 판단 기준. 낱말은 어느 업종에나 나오는 것만 둔다
const TROUBLE = /위험|차단|위반|실패|오류|장애|지연|경고|취약|심각|초과|누락|만료|이상 |이상$|미해결|미납|연체|부족|불일치|거부|반려|critical|\bhigh\b|fail|error|block|violat|\brisk|overdue|\blate\b|warning|denied|expired|missing|outage|incident/i;
const CAUSE = /사유|원인|이유|때문|근거|판정|분석 결과|권장|조치|해결|영향|추천|대안|수정 버전|기다리는 중|기다립니다|reason|cause|because|recommend|impact|suggest|insight|root cause|fixed in|resolution/i;
const ADMIN = /사용자 ?관리|유저|회원 ?관리|계정|권한|역할|환경 ?설정|설정$|시스템|연동|웹훅|jira|itsm|클린업|알림 ?설정|프로필|내 정보|감사 ?로그|에이전트 ?관리|\b(settings?|users?|roles?|members?|billing|integrations?|api keys?|tokens?|profile|account|audit)\b/i;
// 화면이 제대로 뜨지 않았다는 안내. 문제를 찾은 것이 아니라 데모에 나가면 안 되는 화면이다
export const BROKEN = /(조회|불러오기|로드|로딩|연결) ?(에 )?실패|불러오지 못|가져오지 못|오류가 발생|다시 시도|failed to (load|fetch)|something went wrong|try again|network error/i;
// 시험하다 남긴 데이터처럼 보이는 것. 데모의 주인공으로 세우지 않는다
const JUNK = /(^|[\s_@/-])(qa|test|tests|testing|fixture|dummy|e2e|asdf|tmp|temp|foo)(?![a-z])|테스트|시험용|20\d{6}|[0-9a-f]{8,}/i;
// 눌러도 제품의 일을 보여 주지 못하는 것
const DULL = /^(도움말|사용 ?안내|닫기|이전|다음|처음|마지막|뒤로|새로고침|help|docs?|documentation|close|back|prev(ious)?|next|refresh|cancel)$/i;
export const EMPTY = /없습니다|데이터가 없|결과 없음|no data|no results|nothing (here|found)|(?<![\d,.])0건/i;
// 자동으로 누를 때 더 막는 이름: 일을 벌이거나 상태를 바꿀 수 있는 말
const STRICT = /^\+|^새 |시작|중지|정지|종료|재시작|진단|점검|스캔|검사|분석하|계산|차단|해제|변경|수정|편집|추가|새로|신규|읽음|확인 ?처리|조치|켜기|끄기|활성|초대|복구|복원|백업|다운로드|인쇄|테스트|연결|구독|동의|예약|문의|사용하기|불러오기|\b(start|stop|restart|enable|disable|run|scan|edit|update|change|new|mark|invite|restore|backup|download|print|test|connect|subscribe|accept|book|buy|order now|sign ?up)\b/i;
// 자세히 보는 버튼은 이름에 '스캔' 같은 말이 있어도 열기만 한다
const VIEW = /(상세|자세히|보기|펼치기|열기)$|\b(details?|view|show|expand)\b/i;
const NAV_FORBID = /로그아웃|탈퇴|삭제|제거|취소|내보내기|다운로드|log-?_? ?out|sign-?_? ?out|delete|remove|revoke|unsubscribe|export|download/i;

// 무엇을 눌러도 되는가. 눌러도 되면 null, 아니면 까닭을 돌려준다
export const whyNot = (c, { forbid, production }) => {
  if (c.disabled) return '눌리지 않는 상태';
  if (c.kind === 'search') return null;
  if (c.submit) return '입력 폼을 보내는 버튼';
  if (c.kind === 'link') {
    if (!c.sameOrigin) return '다른 사이트로 가는 링크';
    if (c.download || c.blank) return '파일을 받거나 새 창을 여는 링크';
    if (NAV_FORBID.test(c.name + ' ' + c.href)) return '바꾸는 이름의 링크';
    return /^\+|^새 |^(new|create|add)\b/i.test(c.name) || /\/(new|create|edit)\/?($|\?)/i.test(c.href) ? '작성 화면(열기만 해도 임시 저장을 보내는 제품이 있다)' : null;
  }
  if (c.kind === 'tab') return forbid.test(c.name) && NAV_FORBID.test(c.name) ? '바꾸는 이름의 탭' : null;
  if (production) return '운영 환경에서는 탭과 링크, 검색만 누른다';
  if (!c.name) return '이름이 없는 버튼';
  return forbid.test(c.name) || (STRICT.test(c.name) && !VIEW.test(c.name)) ? '무언가를 바꿀 수 있는 이름의 버튼' : null;
};

// 화면 글자 하나가 말풍선으로 짚을 만한가
export const textValue = (t) => {
  const n = [...t.text].length;
  let v = 0;
  if (CAUSE.test(t.text)) v += 3;
  if (TROUBLE.test(t.text)) v += 2;
  if (/\d/.test(t.text) && /[^\d\s.,%:/-]{2,}/.test(t.text)) v += 0.5;
  if (n >= 10 && n <= 80) v += 1;
  if (t.heading) v -= 1.5;
  if (t.control) v -= 2;
  if (n > 120) v -= 2;
  if (JUNK.test(t.text)) v -= 2;
  if (BROKEN.test(t.text)) v -= 6;
  return v;
};

// 장면 하나의 점수. 까닭을 같이 남겨, 왜 골랐는지 사람이 읽을 수 있게 한다
export const scoreScene = (s) => {
  const why = []; let score = 0;
  const add = (n, text) => { score += n; why.push(`${n > 0 ? '+' : ''}${n} ${text}`); };
  if (s.error) return { score: -10, why: ['-10 눌렀을 때 열리지 않았다'] };
  if (s.changed < 0.01 && !s.fresh.length) return { score: -10, why: ['-10 눌러도 달라지는 것이 없다'] };
  if (s.changed >= 0.04) add(1, '화면이 눈에 띄게 달라진다');
  if (s.fresh.some((t) => CAUSE.test(t.text) && !t.heading && !t.control)) add(3, '원인·근거·조치가 나타난다');
  if (s.fresh.some((t) => TROUBLE.test(t.text) && !t.heading && !t.control)) add(2, '문제가 되는 항목이 나타난다');
  if (s.rowsBefore > s.rowsAfter && s.rowsAfter > 0) add(3, '목록이 필요한 것만 남게 추려진다');
  if (TROUBLE.test(s.name) && /\d/.test(s.name)) add(2, '문제 건수를 눌러 들어간다');
  else if (TROUBLE.test(s.name) || s.rowTrouble) add(1, '문제 항목에서 시작한다');
  if (s.detail) add(2, '메뉴에 없는 자세한 화면으로 들어간다');
  if (s.dialog) add(1, '그 자리에서 자세한 창이 열린다');
  if (s.kind === 'search') add(1, '직접 찾아보는 동작이다');
  if (/\/(new|create|edit)\/?($|\?)/i.test(s.to || '')) add(-8, '작성 화면이다');
  if (s.broken) add(-8, '불러오지 못했다는 안내가 떠 있다');
  if (s.empty) add(-5, '열린 화면이 비어 있다');
  if (s.admin) add(-4, '관리 화면이다');
  if (s.sensitive) add(-3, '민감 정보처럼 보이는 글자가 있다');
  if (s.blocked) add(-3, '조회가 막혀 화면이 덜 채워졌을 수 있다');
  if (JUNK.test(s.name) || s.kind === 'link' && JUNK.test(s.row || '')) add(-3, '시험하다 남긴 데이터처럼 보인다');
  if (s.menuPage) add(-2, '메뉴로도 갈 수 있는 화면이라 새로 알게 되는 것이 적다');
  return { score, why };
};
// 화면 하나가 보여 줄 만한가. all 을 주면 다른 화면들이 이 기능을 얼마나 입에 올리는지도 본다(제품의 중심 기능일수록 여러 화면에 나온다)
export const pageValue = (p, all = []) => {
  let v = 0;
  if (ADMIN.test(p.name)) v -= 5;
  if (p.empty || p.error) v -= 5;
  const text = p.text || '', lead = [...(p.lead || []).slice(0, 2), ...(p.headings || []).slice(0, 1)].join(' ');
  if (TROUBLE.test(text)) v += 1;
  if (CAUSE.test(text)) v += 1;
  if (TROUBLE.test(lead)) v += 2;
  if (p.tables?.some((t) => t.rows > 1)) v += 1;
  v += Math.min(1, (p.numbers || 0) / 10);
  if (p.sensitive?.length) v -= 1;
  const others = all.filter((o) => o !== p && o.text);
  if (others.length > 2 && p.name.length > 1) v += Math.min(3, 6 * others.filter((o) => o.text.includes(p.name)).length / others.length);
  return Math.round(v * 10) / 10;
};

// ── 페이지 안에서 실행: 보이는 글자와 누를 수 있는 것을 읽는다. 요소는 window.__nl 에 두고 번호로 부른다
const readPage = (mainSel) => {
  const main = (mainSel && document.querySelector(mainSel)) || document.querySelector('main') || document.body;
  const W = innerWidth, H = innerHeight, els = (window.__nl = []);
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
  // 본문 밖(머리글의 계정·도움말·메뉴)은 어느 화면에나 있는 것이라 장면이 되지 않는다. 떠 있는 창은 본문 밖에 있어도 본다
  const outer = (e) => main !== document.body && !main.contains(e) && !e.closest('[role=dialog],dialog,[aria-modal=true]') || e.closest('nav,aside,[role=navigation],[role=menubar],footer') && !e.closest('[role=dialog],dialog');
  const seen = (e, whole) => {
    const r = e.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.left < 0 || r.top < 0 || r.right > W + 1 || (whole ? r.bottom > H - 8 : r.top > H - 30)) return null;
    if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
    const hit = document.elementFromPoint(Math.min(W - 1, r.left + r.width / 2), Math.min(H - 1, r.top + r.height / 2));
    return hit && (e.contains(hit) || hit.contains(e)) ? { x: r.left / W, y: r.top / H, w: r.width / W, h: r.height / H } : null;
  };
  const put = (e) => els.push(e) - 1;
  const texts = [], used = new Set();
  for (let e of document.querySelectorAll('h1,h2,h3,h4,p,li,td,dd,dt,span,b,strong,em,div,a,button,label,small')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
    if (outer(e) || e.closest('thead,th,option,select')) continue;
    // 글자 조각이면 바로 바깥 덩어리로 올린다(배지 하나보다 '지연 중 3' 카드가 뜻이 통한다)
    while (/^(SPAN|B|STRONG|EM|SMALL|A)$/.test(e.tagName) && e.parentElement && e.parentElement !== main && clean(e.parentElement.innerText).length <= 80 && e.parentElement.getBoundingClientRect().width < W * 0.5) e = e.parentElement;
    const text = clean(e.innerText);
    if (used.has(e) || text.length < 2 || text.length > 200) continue;
    used.add(e);
    const whole = seen(e, true);
    if (!whole || whole.w * whole.h > 0.3) continue;
    const rg = document.createRange(); rg.selectNodeContents(e); const g = rg.getBoundingClientRect();
    const box = g.width && g.height ? { x: g.left / W, y: g.top / H, w: g.width / W, h: g.height / H } : whole;
    const ctl = e.closest('button,[role=button],[role=tab],label');
    texts.push({ i: put(e), text, box, heading: /^H[1-4]$/.test(e.tagName), inRow: !!e.closest('tr, li, [role="row"]'), control: !!ctl && !/\d/.test(text) });
  }
  const controls = [];
  for (const e of document.querySelectorAll('a[href],button,[role=button],[role=tab],summary,[aria-expanded],input[type=search],input[placeholder]')) {
    if (outer(e)) continue;
    const box = seen(e, true); if (!box || box.w * box.h > 0.4) continue;
    const name = clean(e.innerText || e.getAttribute('aria-label') || e.title || e.placeholder).slice(0, 80);
    if (/^[\d\s./]*$/.test(name) && e.tagName !== 'INPUT' && name) continue;   // 쪽 번호, 한 쪽에 볼 줄 수
    const row = e.closest('tbody tr,[role=row],li');
    const c = { i: put(e), name, box, disabled: e.disabled || e.getAttribute('aria-disabled') === 'true', row: row ? clean(row.innerText).slice(0, 200) : '' };
    if (e.tagName === 'INPUT') {
      if (!(e.type === 'search' || /검색|찾기|search|find/i.test(`${e.placeholder} ${e.getAttribute('aria-label') || ''}`))) continue;
      c.kind = 'search'; c.group = 'search';
    } else if (e.tagName === 'A') {
      const u = new URL(e.href, location.href);
      c.kind = 'link'; c.href = u.pathname + u.search; c.sameOrigin = u.origin === location.origin && /^https?:$/.test(u.protocol);
      c.download = e.hasAttribute('download') || /\.(pdf|zip|csv|xlsx?|json|txt)$/i.test(u.pathname); c.blank = !!e.target && e.target !== '_self';
      if (u.href.split('#')[0] === location.href.split('#')[0]) continue;
    } else {
      c.kind = e.getAttribute('role') === 'tab' ? 'tab' : 'button';
      c.on = ['aria-selected', 'aria-pressed', 'aria-current'].some((a) => e.getAttribute(a) === 'true');
      c.submit = e.type === 'submit' && !!e.form;
    }
    // 목록의 같은 칸에 있는 것은 하나만 눌러 보면 된다
    const cell = e.closest('td,[role=cell]');
    c.group ??= row ? `row:${c.kind}:${cell ? [...cell.parentElement.children].indexOf(cell) : e.className}` : `${c.kind}:${name}`;
    controls.push(c);
  }
  const rowEls = [...main.querySelectorAll('tbody tr,[role=row]')].filter((r) => r.children.length > 1 && r.getClientRects().length && !r.querySelector('th,[role=columnheader]'));
  const codes = [];
  for (const r of rowEls.slice(0, 12)) for (const c of [...r.children].slice(0, 4)) { const t = clean(c.innerText); if (/^[A-Za-z@][A-Za-z0-9._@/-]{3,29}$/.test(t)) { codes.push(t); break; } }
  const dialog = [...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].some((d) => d.getClientRects().length);
  return { url: location.pathname + location.search, texts, controls, rows: rowEls.length, codes, dialog, all: document.body.innerText, main: clean(main.innerText).slice(0, 4000) };
};

// 그 화면에서 글자가 있는 자리들. 말풍선이 덜 가리는 쪽을 고를 때 쓴다
// 목록이 계속 바뀌는 화면인가: 처음 본 글자(숫자는 뺀다)가 몇 분 뒤에 얼마나 남아 있는지 본다
export const isLive = (before, after) => { const bare = (t) => t.replace(/[\d.,:]+/g, '#'), now = new Set(after.map(bare)), was = [...new Set(before.map(bare))]; return was.length >= 8 && was.filter((t) => now.has(t)).length / was.length < 0.7; };
// 찍을 때까지 남아 있을 장면만 둔다. gone: 다시 열어 보니 누를 것이 없거나 사진 밖에 있는 장면, live: 목록이 계속 바뀌는 화면 이름.
// 바뀌는 목록에서는 줄에 딸린 것(곧 사라진다)을 빼고 거르기·탭처럼 늘 있는 것만 둔다
export const steadyOnly = (scenes, stories, gone, live) => {
  const ok = (m) => !gone.has(m) && !(live.has(m.page) && m.inRow);
  const keep = { scenes: scenes.filter(ok), stories: stories.filter((x) => ok(x.moves[0])) };
  return keep.stories.length || keep.scenes.some((m) => m.score >= 3) ? keep : { scenes, stories };
};
const boxesOf = (st) => st.texts.map(({ box: b }) => [b.x, b.y, b.w, b.h].map((n) => Math.round(n * 1000) / 1000));
// 화면 글자 그대로, 숫자만 아무 숫자나. 붙어 있는 요소 사이의 빈칸은 있을 수도 없을 수도 있다
export const textPattern = (text) => '^\\s*' + text.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d+(?:(?:,|\\\.)\d+)*/g, '[\\d,.]+')).join('\\s*') + '\\s*$';
export const looseName = (at) => (at.name && /\d/.test(at.name) ? { ...at, name: '^\\s*' + at.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d+(?:(?:,|\\\.)\d+)*/g, '[\\d,.]+').replace(/\s+/g, '\\s+') + '\\s*$', exact: undefined, re: true } : null);
// 이 화면에 지금 '없습니다' 같은 안내가 있는가. 없던 안내가 찍을 때 생기면 그 사이 데이터가 바뀐 것이다(draft 가 찍기 전 확인으로 넣는다)
// '취약점 0건' 처럼 표의 한 칸에 적힌 값은 빈 화면이 아니다. 결과 전체가 없다는 말만 본다.
// '없습니다'도 설명 문장 안에 흔히 나온다. 따로 선 짧은 한 줄일 때만 빈 화면 안내로 본다
export const NOTHING = /(?:^|\n)[^\n]{0,28}(?:없습니다|없어요)[.!]?[ \t]*(?=\r?\n|$)|데이터가 없|결과 없음|[Nn]o data|[Nn]o results|[Nn]othing (?:here|found)|(?:총|전체|결과|목록) ?:? ?0건/;
const filled = (st) => !NOTHING.test(st.main);
const keyOf = (u) => u.replace(/[?#].*$/, '').replace(/\/$/, '') || '/';

export const findScenes = async (dirArg, opt = {}) => {
  const sc = loadShowcase(dirArg), { cfg } = sc;
  const file = join(sc.work, 'explore', 'pages.json');
  let explored;
  try { explored = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error('둘러본 결과가 없습니다. explore 를 먼저 돌리세요: ' + file); }
  const max = { pages: 10, clicks: 8, stories: 6, minutes: 12, ...opt };
  const until = Date.now() + max.minutes * 60000;
  const late = () => Date.now() > until;
  const out = join(sc.work, 'scenes');
  // 지난 결과는 지우지 않고 날짜를 붙여 옮겨 둔다
  if (existsSync(join(out, 'scenes.json'))) renameSync(out, `${out}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`);
  mkdirSync(out, { recursive: true });
  const rules = { forbid: forbidRe(cfg), production: cfg.product.environment !== 'staging' && cfg.product.environment !== 'demo' };
  // '조회 중' 처럼 적어 둔 로딩 글자에 없는 안내도 기다린다. 찍을 때도 같게 하도록 초안에 넘긴다
  cfg.app.loadingText = [...new Set([...(cfg.app.loadingText || '').split('|'), '조회 중', '불러오는 중', '로딩 중', 'Loading…', 'Loading\\.\\.\\.'].filter(Boolean))].join('|');
  const s = await openBrowser(sc, { dpr: 1 });
  const notes = [], scenes = [], stories = [], skipped = new Map();
  const menuKeys = new Set(explored.pages.filter((p) => !p.button).map((p) => keyOf(p.path)));
  const heldCount = new Map(); let tried = 0; let shotNo = 0;
  try {
    await login(sc, s);
    // 본문 자리를 적어 두지 않았으면 화면에서 찾는다
    if (!cfg.app.main && await s.page.locator('main').count() === 1) cfg.app.main = 'main';
    const differ = await s.ctx.newPage();   // 앞뒤 사진을 비교하는 빈 페이지
    const changedPart = (a, b) => differ.evaluate(async ([a, b]) => {
      const px = async (d) => { const im = new Image(); im.src = 'data:image/jpeg;base64,' + d; await im.decode(); const c = document.createElement('canvas'); c.width = 98; c.height = 49; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 98, 49); return g.getImageData(0, 0, 98, 49).data; };
      const [p, q] = [await px(a), await px(b)]; let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
      return n / (p.length / 4);
    }, [a.toString('base64'), b.toString('base64')]);

    // 눌러 보는 손 하나 = 브라우저 탭 하나. 여럿이 나눠서 본다
    const worker = (page) => {
      page.on('dialog', (d) => d.dismiss().catch(() => {}));
      let held = [];   // 이 탭에서 막힌 요청
      page.on('requestfailed', (r) => { if (!/^(GET|HEAD|OPTIONS)$/.test(r.method())) held.push(r.method() + ' ' + r.url().split('?')[0]); });
      const ready = makeReady(page, cfg);
      // 로딩 표시가 없는 제품도 있다. 본문 글자가 더 늘지 않을 때까지 본다
      const settle = async () => {
        await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
        await ready(15000);
        let last = -1, same = 0;
        for (let i = 0; i < 8 && same < 2; i++) {
          const n = await page.evaluate((m) => ((m && document.querySelector(m)) || document.body).innerText.length, cfg.app.main).catch(() => -1);
          same = n === last && n > 0 ? same + 1 : 0; last = n;
          await page.waitForTimeout(400);
        }
      };
      const openPage = async (p) => { try { await openOnce(p); } catch { await page.waitForTimeout(1500); await openOnce(p); } };
      const openOnce = async (p) => {
        held = [];
        await page.goto(p.button ? sc.base : new URL(sc.base).origin + p.path);
        await page.waitForSelector(cfg.app.ready, { timeout: 30000, state: cfg.app.ready === 'body' ? 'attached' : 'visible' });
        if (p.button) { await settle(); await loc(page, menuButton(p), {}, cfg).first().click({ timeout: 10000 }); }
        await settle();
      };
      const doMove = async (m) => {
        const l = loc(page, m.at, {}, cfg);
        if (m.kind === 'search') { await l.click({ timeout: 8000 }); await page.keyboard.type(m.text, { delay: 30 }); } else await l.click({ timeout: 8000 });
        await page.waitForTimeout(350); await settle();
      };
      const snap = async (name) => {
        await page.mouse.move(1, 1);
        const img = await page.screenshot({ type: 'jpeg', quality: 72 });
        const st = await page.evaluate(readPage, cfg.app.main);
        let shot = null;
        if (name) { shot = `${String(++shotNo).padStart(2, '0')}-${name.replace(/[^\w가-힣]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}.jpg`; writeFileSync(join(out, shot), img); }
        return { ...st, img, shot };
      };
      const atOf = async (i) => { const h = (await page.evaluateHandle((i) => window.__nl[i], i)).asElement(); if (!h) return null;
        let at = await selectorOf(page, cfg, h); await h.dispose();
        // 이름에 든 건수는 찍을 때 달라져 있을 수 있다. 숫자를 빼고도 하나만 가리키면 그렇게 적는다
        const loose = at && looseName(at);
        if (loose && await loc(page, loose, {}, cfg).count().catch(() => 0) === 1) at = loose;
        return at;
      };
      // 짚을 글자는 '몇 번째 칸'보다 그 글자로 찾는 편이 오래간다. 위에 띠 하나만 생겨도 순서가 밀린다.
      // 목록의 줄은 다음에 다른 글자가 들어오므로 순서로 둔다
      const textAt = async (t) => {
        if (t.inRow || t.text.replace(/[^\p{L}]/gu, '').length < 4 || bad(t.text).length) return null;
        const h = (await page.evaluateHandle((i) => window.__nl[i], t.i)).asElement(); if (!h) return null;
        const at = { css: await h.evaluate((e) => e.localName), hasText: textPattern(t.text), re: true };
        const same = await loc(page, at, {}, cfg).evaluateAll((list, e) => list.length === 1 && list[0] === e, h).catch(() => false);
        await h.dispose(); return same ? at : null;
      };
      const bad = (t) => findSensitive(t, cfg.sensitive, cfg.sensitiveAllow || []);
      // 짚을 글자: 값이 큰 것부터 위치 지정이 되는 것만 남긴다
      const points = async (list, n = 4) => {
        const res = [];
        for (const t of list.map((t) => ({ ...t, value: textValue(t) })).sort((a, b) => b.value - a.value)) {
          if (res.length >= n || t.value < 0.5) break;
          if (bad(t.text).length || res.some((r) => r.text.includes(t.text) || t.text.includes(r.text))) continue;
          const at = await textAt(t) || await atOf(t.i); if (!at) continue;
          res.push({ at, text: t.text, box: t.box, value: t.value });
        }
        return res;
      };
      // 눌러 볼 것을 고른다. 같은 목록의 같은 칸은 문제가 적힌 줄 하나만
      const choose = async (st, limit) => {
        const groups = new Map();
        for (const c of st.controls) {
          const no = whyNot(c, rules);
          if (no) { if (c.name) skipped.set(c.name, no); continue; }
          if (c.on || DULL.test(c.name) || (c.kind === 'search' && !st.codes.length) || bad(c.name).length) continue;
          c.prior = (TROUBLE.test(c.name) ? 3 : 0) + (TROUBLE.test(c.row) ? 2 : 0) + (CAUSE.test(c.name) ? 2 : 0) + (/\d/.test(c.name) ? 1 : 0)
            + ({ search: 2, tab: 1.5, link: 1, button: 0.5 })[c.kind] - (c.kind === 'link' && menuKeys.has(keyOf(c.href)) && !/\?/.test(c.href) ? 2 : 0);
          const cur = groups.get(c.group);
          if (!cur || c.prior > cur.prior) groups.set(c.group, c);
        }
        const list = [...groups.values()].sort((a, b) => b.prior - a.prior).slice(0, limit), res = [];
        for (const c of list) {
          const at = await atOf(c.i); if (!at) continue;
          res.push({ at, kind: c.kind, name: c.name, box: c.box, row: c.row, ...(c.kind === 'search' ? { text: st.codes[st.codes.length > 2 ? 2 : st.codes.length - 1] } : {}) });
        }
        return res;
      };
      // 한 번 눌러 보고 앞뒤를 비교한다(지금 화면은 이미 before 상태다)
      const tryMove = async (p, before, m, label) => {
        const s0 = { page: p.name, from: before.url, kind: m.kind, name: m.name, at: m.at, box: m.box, ...(m.text ? { text: m.text } : {}), row: m.row || '', rowTrouble: TROUBLE.test(m.row || ''), inRow: !!m.row };
        let after = null;
        try { await doMove(m); if (new URL(page.url()).origin !== new URL(sc.base).origin) throw new Error('다른 사이트로 넘어갔다'); after = await snap(label); } catch (e) { s0.error = e.message.split('\n')[0]; }
        if (after) {
          const had = new Set(before.texts.map((t) => t.text));
          const fresh = after.texts.filter((t) => !had.has(t.text));
          const moved = keyOf(after.url) !== keyOf(before.url);
          Object.assign(s0, {
            to: after.url, shot: after.shot, changed: await changedPart(before.img, after.img), rowsBefore: moved ? 0 : before.rows, rowsAfter: after.rows, fresh,
            detail: moved && !menuKeys.has(keyOf(after.url)), menuPage: moved && menuKeys.has(keyOf(after.url)) && !/\?/.test(after.url),
            dialog: after.dialog && !before.dialog, empty: EMPTY.test(after.main) && after.main.length < 500, admin: ADMIN.test(`${p.name} ${p.group || ''}`),
            broken: fresh.some((t) => BROKEN.test(t.text)), sensitive: bad(after.all).length > 0, held: [...new Set(held)], blocked: 0,
          });
        }
        s0.fresh ??= [];
        tried++; for (const r of s0.held || []) heldCount.set(r, (heldCount.get(r) || 0) + 1);
        s0.blocked = (s0.held || []).filter((r) => tried < 6 || heldCount.get(r) / tried < 0.5).length;
        Object.assign(s0, scoreScene(s0));
        s0.see = after && s0.score > -3 ? await points(s0.fresh.length ? s0.fresh : after.texts, 6) : [];
        delete s0.row;
        if (after) Object.assign(s0, { boxes: boxesOf(after), filled: filled(after) });
        if (after) s0.changed = Math.round(s0.changed * 1000) / 1000;
        return { scene: s0, after };
      };
      const inView = async (at) => { const b = await loc(page, at, {}, cfg).first().boundingBox({ timeout: 1500 }).catch(() => null), v = cfg.browser.viewport; if (!b) return false; const x = (b.x + b.width / 2) / v.width, y = (b.y + b.height / 2) / v.height; return x > 0.01 && x < 0.99 && y > 0.03 && y < 0.97; };
      return { openPage, doMove, snap, points, choose, tryMove, inView };
    };

    // ── 1. 화면마다 하나씩 눌러 본다
    const known = new Set();
    const pages = explored.pages.filter((p) => !p.error && !p.noMenu).filter((p) => { const k = p.button ? p.path : keyOf(p.path); return known.has(k) ? false : known.add(k); })
      .map((p) => ({ ...p, value: pageValue(p, explored.pages) })).sort((a, b) => b.value - a.value);
    const focus = (max.focus || []).map((f) => pages.find((p) => p.name === f || p.path === f) || notes.push(`보라고 한 화면 '${f}' 이 메뉴에 없다`)).filter((p) => p?.name);
    const todo = [...new Set([...focus, ...(focus.length ? [] : pages.filter((p) => p.value > -3))])].slice(0, Math.max(max.pages, focus.length));
    const left = pages.filter((p) => !todo.includes(p)).map((p) => ({ name: p.name, why: ADMIN.test(p.name) ? '관리 화면' : p.empty ? '비어 있음' : focus.length ? '이번에 보라고 한 화면이 아님' : `점수가 낮음(${p.value})` }));
    say(`화면 ${todo.length}개에서 장면을 찾는다: ${todo.map((p) => `${p.name} ${p.value}`).join(', ')}${rules.production ? ' (운영 환경: 탭과 링크, 검색만 누른다)' : ''}`);
    const hands = [worker(s.page)]; while (hands.length < Math.min(3, todo.length)) hands.push(worker(await s.ctx.newPage()));
    const share = async (list, f) => { const queue = [...list]; await Promise.all(hands.map(async (h) => { while (queue.length) await f(h, queue.shift()); })); };
    const starts = new Map();
    await share(todo, async (h, p) => {
      if (late()) { notes.push(`시간(${max.minutes}분)이 다 되어 '${p.name}' 은 눌러 보지 못했다`); return; }
      let moves, best = null;
      try { await h.openPage(p); const st = await h.snap(p.name); moves = await h.choose(st, max.clicks); starts.set(p.name, { page: p, shot: st.shot, look: await h.points(st.texts, 5), boxes: boxesOf(st), filled: filled(st), words: st.texts.map((t) => t.text) }); } catch (e) { notes.push(`'${p.name}' 을 열지 못했다: ${e.message.split('\n')[0]}`); return; }
      for (const m of moves) {
        if (late()) break;
        try { await h.openPage(p); } catch { continue; }
        const { scene } = await h.tryMove(p, await h.snap(), m, `${p.name}-${m.name}`);
        scenes.push(scene);
        if (!best || scene.score > best.score) best = scene;
      }
      say(`  ${p.name}: ${moves.length}개 눌러 봄${best ? ` · 가장 좋은 장면 ${best.score}점 "${best.name.slice(0, 30)}"` : ''}`);
    });

    // 막힌 요청이 이 장면만의 것인지는 다 눌러 본 뒤에야 안다. 점수를 다시 매긴다
    for (const m of scenes) { m.blocked = (m.held || []).filter((r) => heldCount.get(r) / tried < 0.5).length; Object.assign(m, scoreScene(m)); }

    // ── 2. 점수가 높은 장면에서 시작해 실제로 이어서 눌러 본다
    const openOf = (p) => (p.button ? { path: new URL(sc.base).pathname, menu: p.name } : { path: p.path });
    const tell = async (h, head) => {
      const st = starts.get(head.page), p = st.page, chain = [head], been = new Set([keyOf(head.from) + '|' + head.name]);
      while (chain.length < 3 && !late()) {
        const replay = async () => { await h.openPage(p); for (const m of chain) await h.doMove(m); return h.snap(); };
        let cands = [];
        try { cands = (await h.choose(await replay(), 4)).filter((m) => !been.has(keyOf(chain[chain.length - 1].to) + '|' + m.name)); } catch (e) { notes.push(`'${head.page}' 줄기를 다시 따라가지 못했다: ${e.message.split('\n')[0]}`); if (chain.length === 1) return null; break; }
        let best = null;
        for (const m of cands) {
          if (late()) break;
          try {
            const { scene } = await h.tryMove(p, await replay(), m, `${head.page}-이어서-${m.name}`);
            const back = scene.to !== scene.from && chain.some((c) => c.from === scene.to || c.to === scene.to || (keyOf(scene.to || '') !== keyOf(scene.from) && keyOf(c.from) === keyOf(scene.to || '')));   // 왔던 화면으로 돌아가는 길
            if (scene.score >= 3 && !back && (!best || scene.score > best.score)) best = scene;
          } catch { /* 이 길은 다시 열리지 않는다 */ }
        }
        if (!best) break;
        been.add(keyOf(best.from) + '|' + best.name); chain.push(best);
      }
      const value = chain.reduce((a, m) => a + m.score, 0) + Math.max(0, p.value);
      say(`  이야기: ${p.name} → ${chain.map((m) => m.name.slice(0, 24)).join(' → ')} (${value.toFixed(1)}점)`);
      return { id: '', page: p.name, open: openOf(p), score: Math.round(value * 10) / 10, shot: st.shot, look: st.look, boxes: st.boxes, filled: st.filled, moves: chain };
    };
    // 같은 끝(같은 종류의 자세한 화면)으로 가는 이야기는 하나만 남기고, 그 화면에서는 다른 장면으로 다시 짠다
    const good = [...scenes].sort((a, b) => b.score - a.score).filter((m) => m.score >= 3);
    const heads = good.filter((m, i) => good.findIndex((x) => x.page === m.page) === i).slice(0, max.stories + 1);
    const drafts = []; await share(heads, async (h, head) => { 
      // 목록이 실시간으로 바뀌어 다시 눌리지 않는 장면은 버리고 같은 화면의 다음 장면으로 짠다
      const tries = [head, ...good.filter((m) => m.page === head.page && m !== head)].slice(0, 3);
      for (const m of tries) { const x = await tell(h, m); if (x) { drafts.push(x); return; } }
    });
    const ends = new Set(), endsOf = (x) => x.moves.filter((m) => m.to && keyOf(m.to) !== keyOf(m.from)).map((m) => keyOf(m.to).replace(/\/[^/]*\d[^/]*/g, '/#'));
    for (let x of drafts.sort((a, b) => b.score - a.score)) {
      if (stories.length >= max.stories) break;
      if (endsOf(x).some((e) => ends.has(e))) {
        const other = good.find((m) => m.page === x.page && !(keyOf(m.to) !== keyOf(m.from) && ends.has(keyOf(m.to).replace(/\/[^/]*\d[^/]*/g, '/#'))));
        if (!other) { notes.push(`'${x.page}' 은 다른 이야기와 끝이 같아 뺐다`); continue; }
        x = { ...x, moves: [other], score: Math.round((other.score + Math.max(0, starts.get(x.page).page.value)) * 10) / 10 };
      }
      endsOf(x).forEach((e) => ends.add(e)); stories.push(x);
    }
    // ── 3. 처음 본 뒤로 몇 분이 지났다. 화면을 다시 열어 그대로 있는 장면만 남긴다. 사라질 줄을 골라 주면 찍을 때 실패한다
    const gone = new Set(), live = new Set();
    const heads3 = [...scenes.filter((m) => m.score >= 3), ...stories.map((x) => x.moves[0])];
    await share([...starts].filter(([n]) => heads3.some((m) => m.page === n)), async (h, [name, x]) => {
      try {
        await h.openPage(x.page); if (isLive(x.words, (await h.snap()).texts.map((t) => t.text))) live.add(name);
        for (const m of heads3.filter((m) => m.page === name)) if (!(await h.inView(m.at))) gone.add(m);
      } catch (e) { notes.push(`'${name}' 을 다시 열어 보지 못했다: ${e.message.split('\n')[0]}`); }
    });
    const steady = steadyOnly(scenes, stories, gone, live), lost = scenes.length - steady.scenes.length;
    scenes.splice(0, scenes.length, ...steady.scenes); stories.splice(0, stories.length, ...steady.stories);
    if (live.size) notes.push(`목록이 계속 바뀌는 화면: ${[...live].join(', ')}. 줄에 딸린 장면은 뺐다`);
    if (lost) { notes.push(`몇 분 뒤 다시 보니 없거나 자리가 밀린 장면 ${lost}개를 뺐다`); say(`  다시 열어 확인: 흔들리는 장면 ${lost}개를 뺐다`); }
    stories.sort((a, b) => b.score - a.score).forEach((x, i) => { x.id = `s${i + 1}`; });
    if (late()) notes.push(`시간(${max.minutes}분)을 다 썼다. 더 보려면 minutes 를 늘린다`);
    scenes.sort((a, b) => b.score - a.score).forEach((m, i) => { m.id = `m${i + 1}`; });
    for (const m of [...scenes, ...stories.flatMap((x) => x.moves)]) { delete m.fresh; delete m.held; }
    const result = { at: new Date().toISOString(), base: sc.base, app: { ready: cfg.app.ready, main: cfg.app.main, loadingText: cfg.app.loadingText }, stories, pages: Object.fromEntries([...starts].map(([n, x]) => [n, { open: openOf(x.page), shot: x.shot, look: x.look, boxes: x.boxes, filled: x.filled }])), scenes, left, blocked: [...heldCount].map(([request, times]) => ({ request, times })), notPressed: [...skipped].map(([name, why]) => ({ name, why })), notes };
    writeFileSync(join(out, 'scenes.json'), JSON.stringify(result, null, 2));
    writeFileSync(join(out, 'summary.md'), summary(result, cfg));
    return { ...result, out };
  } finally { await s.browser.close(); }
};

export const menuButton = (p) => ({ css: 'nav button, aside button, [role="navigation"] button, [class*="sidebar" i] button, [class*="sidenav" i] button, [role="menuitem"]', hasText: '^\\s*' + (p.name || p.menu).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', re: true });

const summary = (r, cfg) => [`# 장면 찾기: ${cfg.product.name || r.base}`, '',
  '점수는 화면에서 읽은 근거로만 매긴다. 이 제품이 누구의 무슨 문제를 푸는지는 사진을 열어 보고 판단한다. 점수가 높아도 이야기가 안 되면 뺀다.', '',
  '## 이야기 줄기 (실제로 이어서 눌러 봤다)', '',
  ...r.stories.flatMap((s) => [`### ${s.id}. ${s.page} (${s.score}점) · 첫 화면 ${s.shot}`, `- 먼저 보이는 것: ${s.look.map((x) => `"${x.text}"`).join(' / ') || '(없음)'}`,
    ...s.moves.flatMap((m, i) => [`- ${i + 1}. '${m.name}' 을 ${m.kind === 'search' ? `찾기 칸으로 쓴다(${m.text})` : '누른다'} → ${m.to} · ${m.shot}`, `  - 나타나는 것: ${m.see.map((x) => `"${x.text}"`).join(' / ') || '(짚을 글자를 찾지 못함)'}`, `  - 점수 ${m.score}: ${m.why.join(', ')}`]), '']),
  '## 그 밖의 장면 (plan.json 에서 story 대신 scene 으로 번호를 적으면 한 번 누르는 챕터가 된다)', '', ...r.scenes.filter((m) => m.score > 0).slice(0, 25).map((m) => `- ${m.id} · ${m.score}점 · ${m.page} / '${m.name}' · ${m.shot} · ${m.why.join(', ')}`), '',
  '## 뺀 화면', '', ...r.left.map((p) => `- ${p.name}: ${p.why}`), '',
  '## 누르지 않은 것', '', ...r.notPressed.slice(0, 40).map((p) => `- ${p.name}: ${p.why}`), '', ...(r.notes.length ? ['## 확인하지 못한 것', '', ...r.notes.map((n) => '- ' + n)] : []), ''].join('\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), num = (k) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1]) || undefined;
  const opt = Object.fromEntries(['pages', 'clicks', 'stories', 'minutes'].map((k) => [k, num(k)]).filter(([, v]) => v));
  const focus = args.find((a) => a.startsWith('--focus='))?.slice(8).split(',').map((x) => x.trim()).filter(Boolean);
  if (focus?.length) opt.focus = focus;
  try {
    const r = await findScenes(args.find((a) => !a.startsWith('--')), opt);
    say(`장면 ${r.scenes.length}개 · 이야기 줄기 ${r.stories.length}개 · 누르지 않은 것 ${r.notPressed.length}개`);
    r.notes.forEach((n) => say('  ·', n));
    say(`기록: ${join(r.out, 'summary.md')} · scenes.json`);
    if (!r.stories.length) { say('이야기로 쓸 장면을 찾지 못했습니다. 화면에 데이터가 채워져 있는지 확인하세요'); process.exit(2); }
  } catch (e) { console.error('장면 찾기 실패:', e.message); process.exit(1); }
}
