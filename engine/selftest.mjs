// 자체 시험: ChainShield 가 아닌 견본 제품(examples/sample-app)으로 처음부터 끝까지 돌려 본다.
// 사람이 쓰는 길과 똑같이 MCP 서버를 띄워 도구만 불러서 한다: init → explore → capture → theme → build → check → shots → editor → embed.
// 실행: npm run selftest [-- --full]   (--full 이면 점검을 6가지 환경 전부에서 한다)
// 결과물은 지우지 않는다: examples/sample-showcase/, examples/sample-site/
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from './build.mjs';
import { createInterface } from 'node:readline';
import { ROOT, findSensitive } from './lib.mjs';
import { startServer } from './serve.mjs';

// 견본 제품은 빈 포트로 띄운다(여러 작업 폴더에서 동시에 돌려도 부딪히지 않게). 견본 파일에는 늘 같은 주소를 적어 두고 시험하는 동안만 바꾼다
const SAMPLE_URL = 'http://localhost:4391';
const dir = join(ROOT, 'examples', 'sample-showcase');
const site = join(ROOT, 'examples', 'sample-site');
const full = process.argv.includes('--full');
// --auto: 견본 제품을 MCP 도구 하나(productshow_auto)로 처음부터 끝까지 실제로 만든다. AI(claude 명령)를 부르고 5분 안팎 걸려 따로 켠다
const realAuto = process.argv.includes('--auto');
const results = [], autoDirs = [];
const ok = (name, pass, note = '') => { results.push({ name, pass }); console.log(`${pass ? '✔' : '✘'} ${name}${note ? '  ' + note : ''}`); };

// 에이전트가 쓰게 될 부분(찍을 순서와 단계). 시험에서는 미리 적어 둔 것을 넣는다
const PLAN = {
  sets: {
    delay: { steps: [
      { do: 'open', path: '/' },
      { do: 'shot', name: '01-home', targets: { lateCard: 'a.kpi.late', lateNum: 'a.kpi.late b', reasons: { text: '지연 사유' } } },
      { do: 'clip', name: 'v01-open-late', actions: [{ do: 'click', at: 'a.kpi.late', waitUrl: '**/orders.html**' }] },
      { do: 'pick', as: 'hit', rows: { css: 'tbody tr' }, where: [{ has: '주소 확인 필요' }, { has: '지연' }], key: 'td a' },
      { do: 'shot', name: '02-late', targets: { rowLink: { row: 'hit', css: 'td a' }, rowReason: { row: 'hit', css: 'td:nth-child(5)' }, row: { row: 'hit' } } },
      { do: 'clip', name: 'v02-open-order', actions: [{ do: 'click', at: { row: 'hit', css: 'td a' }, waitUrl: '**/order.html**' }] },
      { do: 'shot', name: '03-order', targets: { reason: '#why .reason', stuck: 'li.stuck', menuOrders: { menu: '/orders.html' } } },
      { do: 'clip', name: 'v03-back', actions: [{ do: 'click', at: { menu: '/orders.html' }, waitUrl: '**/orders.html' }] },
      { do: 'shot', name: '04-orders', targets: { search: { placeholder: '주문번호 검색' } } },
      { do: 'clip', name: 'v04-search', actions: [{ do: 'type', at: { placeholder: '주문번호 검색' }, text: 'PD-1031' }] },
      { do: 'shot', name: '05-found', targets: { state: 'tbody tr td:nth-child(4) .tag' } },
    ] },
    // 잠금 시험: 하나는 이름 때문에 눌리지 않아야 하고, 하나는 눌리되 요청이 나가지 않아야 한다
    locks: { steps: [
      { do: 'open', path: '/order.html?id=PD-1042' },
      { do: 'shot', name: '01-order', targets: { del: '#del' } },
      { do: 'clip', name: 'v01-delete', actions: [{ do: 'click', at: '#del' }] },
      { do: 'clip', name: 'v02-recount', actions: [{ do: 'click', at: '#recount' }] },
    ] },
  },
  flows: [{
    id: 'delay', title: '늦는 배송을 먼저 압니다', subtitle: '지연된 주문을 찾아 이유를 확인하는 과정을 직접 눌러보세요.', tab: '배송 지연',
    chapters: [{
      name: '지연 주문', set: 'delay', intro: '01-home', end: '03-order',
      why: '고객이 묻기 전에\n어느 주문이 왜 늦는지 압니다.', start: '지연 주문 눌러 보기', closing: '늦는 이유가 주문마다 남습니다',
      steps: [
        { shot: '01-home', at: ['lateNum', 'r', 0.012], dir: 'right', say: '약속한 날짜를 넘긴\n주문이 몇 건인지\n먼저 봅니다.', zoom: true },
        { shot: '01-home', at: 'lateCard', dir: 'bottom', say: "'지연 중'을 눌러\n늦는 주문만 봅니다.", press: true },
        { clip: 'v01-open-late' },
        { shot: '02-late', at: ['rowReason~', 'r', 0.012], dir: 'bottom', say: '주문마다 왜 늦는지\n한 줄에 적혀 있습니다.' },
        { shot: '02-late', at: 'rowLink', dir: 'right', say: '주문번호를 눌러\n자세한 이유를 봅니다.', press: true },
        { clip: 'v02-open-order' },
        { shot: '03-order', at: ['reason~', 'r', 0.014], dir: 'right', say: '어디서 멈췄는지\n한 문장으로 알려 줍니다.' },
        { shot: '03-order', at: ['stuck~', 'r', 0.014], dir: 'right', say: '멈춘 지 며칠인지도\n같이 보입니다.' },
        { shot: '03-order', at: 'menuOrders', dir: 'right', say: "다시 '주문'으로 가서\n번호로 찾아봅니다.", press: true },
        { clip: 'v03-back' },
        { shot: '04-orders', at: 'search', dir: 'bottom', say: '주문번호를 넣으면\n그 주문만 남습니다.', press: true },
        { clip: 'v04-search', play: true },
        { shot: '05-found', at: ['state', 'r', 0.012], dir: 'right', say: '찾은 주문의 상태를\n바로 확인합니다.' },
      ],
    }],
  }],
};

// ── MCP 클라이언트(줄 단위 JSON-RPC)
const child = spawn(process.execPath, [join(ROOT, 'mcp', 'server.mjs')], { stdio: ['pipe', 'pipe', 'ignore'] });
const waiting = new Map(); let seq = 0;
createInterface({ input: child.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); waiting.delete(m.id); });
const rpc = (method, params) => new Promise((done) => { const id = ++seq; waiting.set(id, done); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const tool = async (name, args = {}) => { const r = (await rpc('tools/call', { name: 'productshow_' + name, arguments: args })).result; return { text: r.content[0].text, isError: !!r.isError }; };

const app = await startServer(join(ROOT, 'examples', 'sample-app'));
const freePort = () => new Promise((done, fail) => { const s = createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
try {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'selftest', version: '0' } });
  ok('MCP 서버가 응답한다', init.result?.serverInfo?.name === 'productshow');
  const list = (await rpc('tools/list')).result.tools;
  ok('도구 16개가 보인다', list.length === 16 && list.every((t) => t.description && t.inputSchema), list.map((t) => t.name.replace('productshow_', '')).join(' '));
  ok('없는 도구는 오류로 답한다', (await tool('nope')).isError);
  ok('필수 값이 빠지면 오류로 답한다', (await tool('build')).isError);
  ok('절차서를 돌려준다', /## 2\. 둘러보기/.test((await tool('playbook')).text));
  ok('절차서의 한 부분만 돌려준다', (await tool('playbook', { section: '7' })).text.startsWith('## 7.'));
  ok('showcase.json 쓰는 법을 돌려준다', /읽기 전용 잠금/.test((await tool('reference')).text));
  // 자동으로 만들기 도구: 시작 전 확인과 기록 읽기(실제로 도는 것은 --auto)
  {
    const empty = join(ROOT, '.work', 'selftest-auto-empty'); mkdirSync(empty, { recursive: true });
    const st = await tool('auto', { dir: empty, action: 'status' }), go = await tool('auto', { dir: empty });
    ok('자동 만들기 도구: 기록이 없으면 그렇다고, showcase.json 이 없으면 init 부터 하라고 답한다', st.isError && /돌린 기록이 없다/.test(st.text) && go.isError && /productshow_init/.test(go.text), st.text + ' / ' + go.text);
  }
  // 민감 정보 꼴: 줄표·밑줄로 이은 사설 IP도 잡고, 날짜·버전·공인 IP는 잡지 않는다
  const ipOf = (s) => findSensitive(s).filter((h) => h.kind === '내부 IP 꼴').length;
  ok('민감 정보: 줄표·밑줄로 이은 사설 IP를 찾는다', ['ssh-192-168-0-10-ab12', 'node_10_0_3_7', '10.0.3.7'].every((s) => ipOf(s) === 1));
  ok('민감 정보: 날짜·버전·공인 IP는 IP로 보지 않는다', ['2026-10-26', 'Rocky 8.10-96', '8.8.8.8', '192-168-1-300', '10.0-3_7'].every((s) => ipOf(s) === 0));
  const doc = await tool('doctor'); ok('준비 상태 확인', !doc.isError, doc.text.replace(/\n/g, ' · ').slice(0, 120));

  if (!existsSync(join(dir, 'showcase.json'))) {
    const r = await tool('init', { dir, url: app.url, name: 'Parcel Desk', environment: 'demo', userEnv: 'PD_ID', passEnv: 'PD_PASS', audience: '배송 운영 담당자' });
    ok('쇼케이스 폴더를 만든다', !r.isError && existsSync(join(dir, 'showcase.json')));
  } else ok('쇼케이스 폴더가 이미 있다(덮어쓰지 않는다)', (await tool('init', { dir, url: app.url })).isError);
  // 견본 제품의 로그인은 아무 값이나 받는다. 시험용 값이며 실제 계정이 아니다
  if (!existsSync(join(dir, '.env'))) writeFileSync(join(dir, '.env'), 'PD_ID=demo\nPD_PASS=demo-only\n');
  const cfg = JSON.parse(readFileSync(join(dir, 'showcase.json'), 'utf8'));
  Object.assign(cfg, { app: { ready: 'nav', main: 'main' }, login: { path: '/', userEnv: 'PD_ID', passEnv: 'PD_PASS', done: 'nav' }, mask: [['김민수', 'g', '데모 사용자']], sensitive: ['김민수'] });
  cfg.product.url = app.url;
  if (!cfg.flows.length) Object.assign(cfg, PLAN);   // 이미 엮은 적이 있으면(에디터로 고친 것 포함) 그대로 둔다
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify(cfg, null, 2) + '\n');

  const ex = await tool('explore', { dir });
  ok('둘러보기: 메뉴 3개를 읽는다', /메뉴 3개/.test(ex.text) && /반품.*비어 있음|비어 있음.*반품/s.test(ex.text), ex.text.split('\n')[0]);
  ok('둘러보기: 가린 이름·이메일이 화면에 남지 않는다', !/민감 정보처럼 보이는 것이 있는 화면/.test(ex.text));

  if (realAuto) {
    const adir = join(ROOT, '.work', 'selftest-auto-mcp', new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')); autoDirs.push(adir);
    await tool('init', { dir: adir, url: app.url, name: 'Parcel Desk', environment: 'demo', userEnv: 'PD_ID', passEnv: 'PD_PASS', audience: '배송 운영 담당자' });
    writeFileSync(join(adir, '.env'), 'PD_ID=demo\nPD_PASS=demo-only\n');
    const ac = JSON.parse(readFileSync(join(adir, 'showcase.json'), 'utf8'));
    Object.assign(ac, { mask: [['김민수', 'g', '데모 사용자']] }); ac.login.done = 'nav';
    writeFileSync(join(adir, 'showcase.json'), JSON.stringify(ac, null, 2));
    const s0 = await tool('auto', { dir: adir });
    let st = s0, t0 = Date.now();
    while (!s0.isError && /^돌고 있다|^시작했다/.test(st.text) && Date.now() - t0 < 30 * 60e3) { await new Promise((r) => setTimeout(r, 10e3)); st = await tool('auto', { dir: adir, action: 'status' }); }
    ok('자동 만들기 도구: 주소와 계정만 있는 폴더에서 견본 제품 쇼케이스를 "남은 것 없음"으로 만든다', /^끝: 남은 것 없음/.test(st.text), st.text.split('\n').slice(0, 6).join(' | '));
  }

  // 자동으로 만들기: 주소만 있는 새 폴더에서 장면을 찾고, 문구만 채워 초안을 만든 뒤 찍고 엮고 점검한다(설정을 손으로 적지 않는다)
  {
    const adir = join(ROOT, '.work', 'selftest-auto', new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')); autoDirs.push(adir);
    await tool('init', { dir: adir, url: app.url, name: 'Parcel Desk', environment: 'demo', userEnv: 'PD_ID', passEnv: 'PD_PASS', audience: '배송 운영 담당자' });
    writeFileSync(join(adir, '.env'), 'PD_ID=demo\nPD_PASS=demo-only\n');
    const ac = JSON.parse(readFileSync(join(adir, 'showcase.json'), 'utf8'));
    Object.assign(ac, { mask: [['김민수', 'g', '데모 사용자']] }); ac.login.done = 'nav';
    writeFileSync(join(adir, 'showcase.json'), JSON.stringify(ac, null, 2));
    await tool('explore', { dir: adir });
    const sn = await tool('scenes', { dir: adir });
    const found = sn.isError ? { stories: [], notPressed: [], blocked: [] } : JSON.parse(readFileSync(join(adir, '.work', 'scenes', 'scenes.json'), 'utf8'));
    ok('장면 찾기: 지연 건수 → 주문 → 늦는 이유로 이어지는 이야기를 스스로 찾는다', found.stories[0]?.moves.length >= 2 && /지연 중/.test(found.stories[0].moves[0].name) && /기다리는 중|기다립니다/.test(JSON.stringify(found.stories[0].moves.at(-1).see)), sn.text.split('\n').filter((l) => /이야기:/.test(l)).join(' ').slice(0, 160));
    ok('장면 찾기: 삭제·다시 계산은 누르지 않고, 막힌 요청도 없다', ['주문 삭제', '지연 시간 다시 계산'].every((n) => found.notPressed.some((p) => p.name === n)) && !found.blocked.length);
    await tool('draft', { dir: adir });
    const empty = await tool('draft', { dir: adir });
    ok('초안: 문구가 비어 있으면 무엇을 채울지 알려 준다', empty.isError && /비어 있다/.test(empty.text));
    const pf = join(adir, 'plan.json'), plan = JSON.parse(readFileSync(pf, 'utf8'));
    Object.assign(plan.flows[0], { title: '늦는 배송을 먼저 압니다', subtitle: '늦는 주문을 찾아 직접 눌러보세요.', tab: '배송 지연' });
    for (const c of plan.flows[0].chapters) { c.why = '어느 주문이 왜 늦는지 압니다.'; c.closing = '늦는 이유를 찾았습니다'; for (const st of c.steps) { if (!st.say) st.say = '먼저 늦는 주문을 살펴봅니다.'; for (const v of st.see || []) v.say = '무엇이 달라졌는지 여기서 읽습니다.'; } }
    writeFileSync(pf, JSON.stringify(plan, null, 2));
    const dr = await tool('draft', { dir: adir }), ca = await tool('capture', { dir: adir }), bu = await tool('build', { dir: adir }), ch = await tool('check', { dir: adir, quick: !full });
    ok('초안 → 찍기 → 엮기 → 점검: 설정을 손으로 적지 않고 문제 0건', !dr.isError && /실패 0/.test(ca.text) && !bu.isError && /문제 0건/.test(ch.text), [ca.text.match(/DONE.*/)?.[0], ch.text.match(/문제 \d+건/)?.[0]].join(' · '));
    const edited = JSON.parse(readFileSync(join(adir, 'showcase.json'), 'utf8')); edited.flows[0].chapters[0].steps[0].say = '사람이 고친 문구'; writeFileSync(join(adir, 'showcase.json'), JSON.stringify(edited, null, 2));
    ok('초안: 사람이 고친 주제는 덮어쓰지 않는다', (await tool('draft', { dir: adir })).isError && /사람이 고친 문구/.test(readFileSync(join(adir, 'showcase.json'), 'utf8')));
  }

  const cap = await tool('capture', { dir });
  // 견본 제품은 화면이 한 번에 바뀌어(프레임 2개) 영상이 안 만들어지는 전환이 있다. 그런 곳은 영상 없이 바로 넘어간다
  ok('찍기: 정지 화면 6장, 실패는 잠금 시험 1건뿐', /DONE 정지 화면 6 · 영상 [3-5] · 실패 1/.test(cap.text), cap.text.match(/DONE.*/)?.[0]);
  ok('찍기: 검색 결과가 한 줄이어도 로딩으로 오해하지 않는다', !/데이터 대기 시간 초과/.test(cap.text));
  ok("찍기: '주문 삭제'는 누르지 않는다(버튼 잠금)", /읽기 전용 잠금: '주문 삭제'/.test(cap.text));
  ok('찍기: 바꾸는 요청은 나가지 않는다(요청 잠금)', /막은 요청[\s\S]*POST .*\/api\/recount/.test(cap.text) && !/DELETE/.test(cap.text));

  const th = await tool('theme', { dir, apply: true });
  ok('색 뽑기: 제품의 보라색을 강조색으로 고른다', /강조색 #[0-9a-f]{6}/.test(th.text) && /후보 1: #(4f46e5|[4-9a][0-9a-f]{5})/.test(th.text), th.text.split('\n')[0]);

  const b = await tool('build', { dir });
  ok('엮기', /엮기 완료/.test(b.text), b.text.split('\n')[0]);
  const flow = JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8'));
  ok('엮은 결과에 뽑은 색이 들어 있다', flow.theme.accent === JSON.parse(readFileSync(join(dir, 'showcase.json'), 'utf8')).theme.accent);

  // 미리보기 페이지: 주제를 더하면 손대지 않은 페이지에는 탭이 생기고, 사람이 고친 페이지는 남기고 빠진 주제를 알린다(견본을 임시 폴더에 복사해서 본다)
  {
    const tmp = mkdtempSync(join(tmpdir(), 'ps-preview-'));
    cpSync(dir, tmp, { recursive: true, filter: (f) => !/[\\/]\.env$/.test(f) });
    const tc = JSON.parse(readFileSync(join(tmp, 'showcase.json'), 'utf8'));
    const add = (id) => { tc.flows.push({ ...tc.flows[0], id, tab: id }); writeFileSync(join(tmp, 'showcase.json'), JSON.stringify(tc, null, 2)); };
    build(tmp); add('more');
    build(tmp);
    ok('엮기: 주제를 더하면 손대지 않은 미리보기 페이지에 탭이 생긴다', readFileSync(join(tmp, 'index.html'), 'utf8').includes('flows/more.json'));
    writeFileSync(join(tmp, 'index.html'), readFileSync(join(tmp, 'index.html'), 'utf8').replace('</h1>', '</h1><p>사람이 넣은 글</p>'));
    add('extra');
    const o = build(tmp), kept = readFileSync(join(tmp, 'index.html'), 'utf8');
    ok('엮기: 사람이 고친 미리보기 페이지는 덮지 않고 빠진 주제를 알린다', kept.includes('사람이 넣은 글') && !kept.includes('flows/extra.json') && o.warn.some((w) => w.includes('extra')));
    rmSync(tmp, { recursive: true, force: true });
  }
  const ch = await tool('check', full ? { dir, timeline: true } : { dir, quick: true });
  ok(`점검: 문제 0 (${full ? '6가지 환경 + 칸 누르기' : '크롬 큰 화면'})`, /문제 0건/.test(ch.text) && !ch.isError, ch.text.split('\n').filter((l) => /^[✔✘]/.test(l)).join(' | ').slice(0, 300));
  if (!/문제 0건/.test(ch.text)) console.log(ch.text);
  ok('점검: showcase.json 의 주제를 모두 페이지에서 열었다', /주제: \d+개 모두 페이지에서 열었다/.test(ch.text));

  const sh = await tool('shots', { dir, flow: 'delay', chapter: 0 });
  ok('확인용 사진', /찍은 단계 \d+개/.test(sh.text), sh.text.trim().split('\n').pop());
  ok('점검: 영상 속 화면은 민감 정보를 확인하지 않았다고 알린다', /영상 \d+개 속 화면은 글자를 읽지 않았다/.test(ch.text));

  const ed = await tool('editor', { dir, action: 'start' });
  const url = /에디터 (http:\S+)\/__editor/.exec(ed.text)?.[1];
  ok('에디터를 띄운다', !!url, url);
  if (url) {
    const post = (p, body) => fetch(`${url}/__api/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
    const state = await (await fetch(`${url}/__api/state`)).json();
    const first = state.flows[0].chapters[0].steps[0];
    ok('에디터: 현재 상태를 읽는다', first.id === 'c0-1' && !!first.say);
    await post('step', { flow: 'delay', id: 'c0-1', say: '시험으로 고친 문구', pin: [0.5, 0.5] });
    const after = JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8')).steps.find((s) => s.id === 'c0-1').hotspots[0];
    ok('에디터: 고친 문구와 핀이 재생 파일에 들어간다', after.label === '시험으로 고친 문구' && Math.abs(after.x - 0.5) < 0.001);
    await tool('build', { dir });
    const kept = JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8')).steps.find((s) => s.id === 'c0-1').hotspots[0];
    ok('에디터: 다시 엮어도 사람이 고친 것이 남는다', kept.label === '시험으로 고친 문구' && Math.abs(kept.x - 0.5) < 0.001);
    await post('step', { flow: 'delay', id: 'c0-1', say: first.say, pin: null });
    // 단계 넣기 → 가리킬 요소 바꾸기 → 지우기
    const added = await post('add', { flow: 'delay', id: 'c0-1' });
    const st2 = (await (await fetch(`${url}/__api/state`)).json()).flows[0].chapters[0].steps;
    ok('에디터: 같은 화면에 설명 단계를 넣는다', added.id === 'c0-2' && st2.filter((x) => !x.clip).length === 10 && st2[1].shot === st2[0].shot);
    await post('step', { flow: 'delay', id: 'c0-2', target: 'reasons', say: '시험으로 넣은 단계' });
    const hs = JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8')).steps.find((x) => x.id === 'c0-2').hotspots[0];
    ok('에디터: 가리킬 요소를 바꾸면 핀이 그 요소로 간다', hs.label === '시험으로 넣은 단계' && Math.abs(hs.y - JSON.parse(readFileSync(join(dir, 'assets', 'delay', 'meta.json'), 'utf8')).shots['01-home'].reasons.y) < 0.03, `핀 ${hs.x}, ${hs.y}`);
    ok('에디터: 없는 요소는 받지 않는다', (await post('step', { flow: 'delay', id: 'c0-2', target: 'nope' })).error != null);
    await post('remove', { flow: 'delay', id: 'c0-2' });
    ok('에디터: 넣은 단계를 지우면 원래대로다', (await (await fetch(`${url}/__api/state`)).json()).flows[0].chapters[0].steps.filter((x) => !x.clip).length === 9);
    const file = () => readFileSync(join(dir, 'showcase.json'), 'utf8'), gone = file(), back = await post('undo', {}), steps = JSON.parse(file()).flows[0].chapters[0].steps;
    ok('에디터: 되돌리면 지운 단계가 살아나고, 다시 실행하면 다시 지워진다', back.id === 'c0-2' && steps[1].say === '시험으로 넣은 단계' && (await post('redo', {})).ok && file() === gone);
    const page = await (await fetch(`${url}/__editor`)).text();
    ok('에디터 페이지가 열린다', page.includes('쇼케이스 다듬기'));
    ok('showcase.json·계정 파일은 내보내지 않는다', (await fetch(`${url}/showcase.json`)).status !== 200 && (await fetch(`${url}/.env`)).status !== 200);
    await tool('editor', { dir, action: 'stop' });
  }

  // 핀 고치기: 견본 사본에서 핀 둘을 글자 한가운데에 두고, 하나에는 사람이 pin 을 적는다. --fix 는 앞의 둘만 빈자리로 옮긴다
  {
    const tmp = mkdtempSync(join(tmpdir(), 'ps-pinfix-'));
    cpSync(dir, tmp, { recursive: true, filter: (f) => !/[\\/]\.env$/.test(f) });
    const tc = JSON.parse(readFileSync(join(tmp, 'showcase.json'), 'utf8')), st = tc.flows[0].chapters[0].steps;
    const i = (shot, k = 0) => st.findIndex((x) => x.shot === shot && !x.press && (k-- === 0));
    const a = i('02-late'), b2 = i('05-found'), h = i('03-order', 1);
    st[a].at = ['rowReason~']; st[b2].at = ['state']; st[h].at = ['reason']; st[h].pin = [0.2, 0.224];
    writeFileSync(join(tmp, 'showcase.json'), JSON.stringify(tc, null, 2));
    spawnSync(process.execPath, [join(ROOT, 'engine', 'build.mjs'), tmp]);
    const r = spawnSync(process.execPath, [join(ROOT, 'engine', 'pinscan.mjs'), tmp, '--fix'], { encoding: 'utf8' });
    const after = JSON.parse(readFileSync(join(tmp, 'showcase.json'), 'utf8')).flows[0].chapters[0].steps;
    ok('핀 고치기: 글자 위의 핀을 요소 바깥 빈자리로 옮긴다', after[a].at.length === 4 && after[b2].at.length === 4 && /옮긴 핀 2개/.test(r.stdout), (r.stdout.match(/고치기:.*/) || [r.stderr.slice(0, 120)])[0]);
    ok('핀 고치기: 사람이 적은 pin 은 건드리지 않는다', JSON.stringify(after[h].pin) === '[0.2,0.224]' && after[h].at.length === 1);
    rmSync(tmp, { recursive: true, force: true });
  }

  const em = await tool('embed', { dir, site, page: 'index.html', marker: '<!-- productshow -->' });
  ok('페이지에 넣기: 섹션이 들어가고 실제로 뜬다', /확인: 페이지에서 쇼케이스가 떴습니다/.test(em.text), em.text.split('\n').find((l) => l.startsWith('복사')));
  ok('페이지에 넣기: 계정 파일·설정이 딸려 가지 않는다', !existsSync(join(site, 'productshow', 'parcel-desk', '.env')) && !existsSync(join(site, 'productshow', 'parcel-desk', 'showcase.json')));

  // 로그인 이어받기: 창을 띄우고, 사람 대신 시험이 그 창에 붙어 견본 제품(내 컴퓨터)에 로그인한다. 그 뒤 계정 설정이 없는 폴더가 받은 상태만으로 열리는지 본다
  {
    const sdir = join(ROOT, 'examples', 'sample-session');
    if (!existsSync(join(sdir, 'showcase.json'))) await tool('init', { dir: sdir, url: app.url, name: 'Parcel Desk', environment: 'demo' });
    const scfg = JSON.parse(readFileSync(join(sdir, 'showcase.json'), 'utf8'));
    Object.assign(scfg, { app: { ready: 'nav', main: 'main' } }); scfg.product.url = app.url; delete scfg.login;
    writeFileSync(join(sdir, 'showcase.json'), JSON.stringify(scfg, null, 2));
    const sfile = join(sdir, '.work', 'session.json');
    if (existsSync(sfile)) writeFileSync(sfile, '{"cookies":[],"origins":[]}');
    const before = await tool('explore', { dir: sdir });
    ok('로그인 이어받기 전: 계정 없이 열면 제품 화면이 뜨지 않는다', before.isError || /메뉴 0개|메뉴를 찾지 못했다/.test(before.text));
    const debugPort = await freePort();
    const proc = spawn(process.execPath, [join(ROOT, 'engine', 'session.mjs'), sdir, '--headless', `--debug-port=${debugPort}`, '--wait=60'], { stdio: 'ignore' });
    const exited = new Promise((r) => proc.on('exit', r));
    const { chromium } = await import('playwright');
    let cdp; for (let i = 0; i < 40 && !cdp; i++) { cdp = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`).catch(() => null); if (!cdp) await new Promise((r) => setTimeout(r, 500)); }
    const env = Object.fromEntries(readFileSync(join(dir, '.env'), 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
    let pg; for (let i = 0; i < 40 && !pg; i++) { pg = cdp.contexts().flatMap((c) => c.pages()).find((x) => x.url().startsWith(app.url)); if (!pg) await new Promise((r) => setTimeout(r, 300)); }
    await pg.waitForSelector('input[type="password"]');
    await pg.fill('input[name="id"]', env.PD_ID); await pg.fill('input[type="password"]', env.PD_PASS); await pg.click('button[type="submit"]');
    const code = await exited; await cdp.close().catch(() => {});
    ok('로그인 이어받기: 로그인이 끝나면 상태를 받아 두고 닫는다', code === 0 && JSON.parse(readFileSync(sfile, 'utf8')).origins.length > 0);
    const after = await tool('explore', { dir: sdir });
    ok('로그인 이어받기 뒤: 계정 설정 없이 받은 상태로 메뉴를 읽는다', !after.isError && /메뉴 [1-9]\d*개 발견/.test(after.text), after.text.split('\n')[0]);
  }
  // MCP 도구만으로 제품의 모바일 화면 쇼케이스를 만든다: init 에 device 를 주면 둘러보기부터 점검까지 휴대폰으로 한다(--full 에서만)
  if (full) {
    const mdir = join(ROOT, '.work', 'selftest-mobile', new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')); autoDirs.push(mdir);
    const made = await tool('init', { dir: mdir, url: app.url, name: 'Parcel Desk', environment: 'demo', userEnv: 'PD_ID', passEnv: 'PD_PASS', audience: '배송 운영 담당자', device: 'Pixel 7' });
    writeFileSync(join(mdir, '.env'), 'PD_ID=demo\nPD_PASS=demo-only\n');
    const mc = JSON.parse(readFileSync(join(mdir, 'showcase.json'), 'utf8'));
    Object.assign(mc, { mask: [['김민수', 'g', '데모 사용자']] }); mc.login.done = 'nav';
    writeFileSync(join(mdir, 'showcase.json'), JSON.stringify(mc, null, 2));
    await tool('explore', { dir: mdir }); await tool('scenes', { dir: mdir }); await tool('draft', { dir: mdir });
    const pf = join(mdir, 'plan.json'), plan = existsSync(pf) ? JSON.parse(readFileSync(pf, 'utf8')) : null;
    if (plan) {
      Object.assign(plan.flows[0], { title: '늦는 배송을 먼저 압니다', subtitle: '늦는 주문을 찾아 직접 눌러보세요.', tab: '배송 지연' });
      for (const c of plan.flows[0].chapters) { c.why = '어느 주문이 왜 늦는지 압니다.'; c.closing = '늦는 이유를 찾았습니다'; for (const st of c.steps) { if (!st.say) st.say = '먼저 늦는 주문을 살펴봅니다.'; for (const v of st.see || []) v.say = '무엇이 달라졌는지 여기서 읽습니다.'; } }
      writeFileSync(pf, JSON.stringify(plan, null, 2));
    }
    const dr = await tool('draft', { dir: mdir }), ca = await tool('capture', { dir: mdir }), bu = await tool('build', { dir: mdir }), ch = await tool('check', { dir: mdir });
    const sizes = existsSync(join(mdir, 'assets')) ? readdirSync(join(mdir, 'assets')).map((n) => JSON.parse(readFileSync(join(mdir, 'assets', n, 'meta.json'), 'utf8')).size) : [];
    ok('MCP 도구만으로 모바일 화면 쇼케이스: 휴대폰 크기로 찍고 문제 0건', !made.isError && JSON.parse(readFileSync(join(mdir, 'showcase.json'), 'utf8')).browser.device === 'Pixel 7' && sizes.length > 0 && sizes.every((z) => z.width === 390 && z.height === 844) && !dr.isError && /실패 0/.test(ca.text) && !bu.isError && /문제 0건/.test(ch.text),
      [ca.text.match(/DONE.*/)?.[0], ch.text.match(/문제 \d+건/)?.[0], JSON.stringify(sizes[0])].join(' · '));
  }
  // 폴더째 넘겨도 나가지 않아야 하는 것: 바꾸기 전 이름과 제품 서버 주소(작업 폴더와 계정 파일은 뺀다)
  const leaks = (root, d = root) => readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = join(d, e.name); if (e.name === '.work' || e.name === '.env') return [];
    if (e.isDirectory()) return leaks(root, p);
    const t = /\.(json|html|js|css|md)$/.test(e.name) ? readFileSync(p, 'utf8') : ''; return ['김민수', app.url, SAMPLE_URL].filter((w) => t.includes(w)).map((w) => `${p.slice(root.length + 1)}: ${w}`);
  });
  const made = [dir, ...autoDirs], found = made.flatMap((d) => leaks(d));
  ok('쇼케이스 폴더에 바꾸기 전 이름과 제품 서버 주소가 남지 않는다', autoDirs.length > 0 && !found.length, found.slice(0, 4).join(' · '));
} catch (e) { ok('시험 도중 멈춤', false, e.stack); }
finally {
  app.server.close(); child.stdin.end();
  // 이번에 쓴 주소를 견본에 남기지 않는다(돌릴 때마다 파일이 달라지지 않게)
  for (const f of [join(dir, '.work', 'private.json'), join(dir, '.work', 'blocked.json')]) {
    if (existsSync(f)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll(app.url, SAMPLE_URL));
  }
}
// 제품의 모바일 화면 찍기: 둘러보기부터 6가지 환경 점검, 페이지에서의 높이까지(3분쯤 걸려 --full 에서만)
if (full) {
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'mobile-capture.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('모바일 화면 찍기: 처음부터 끝까지', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 밖에 나가면 안 되는 설정을 작업 폴더에 따로 두는지
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'private-config.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('설정 나누기: 주소·바꿀 이름은 작업 폴더에', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 장면 찾기와 초안 만들기의 판단 규칙
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'scenes.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('장면 찾기·초안: 판단 규칙 시험', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 자동으로 만들기의 판단과 순서: 이야기·문구·사진 검토·시험용 이름 정리, 다시 찍기·점검 고치기·다시 하기(도구와 AI 를 가짜로 바꿔 끼운다)
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'write.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('자동 만들기: 판단 규칙과 순서 시험', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// AI 를 API 로 묻는 쪽: 요청 꼴·사진 붙이기·거절·쓴 양(가짜 client, 실제 API 는 부르지 않는다)
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'ai-api.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('AI 를 API 로: 요청 꼴·사진·거절·쓴 양 시험', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 색 배합 8종: 계산과 배치 3종 화면의 글자 대비
if (full) {
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'palette.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('색 배합: 8종 × 배치 3종 글자 대비 4.5:1 이상, 예전 쇼케이스는 그대로', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 에디터: 단계 고치기·되돌리기, 보여 주는 방식·색 배합, 두 편집 화면(클래식·새 화면)과 모바일 폭
if (full) {
  const r = spawnSync(process.execPath, ['--test', ...['editor-step', 'editor-history', 'editor-look'].map((n) => join(ROOT, 'engine', n + '.test.mjs'))], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/(?:#|ℹ) pass (\d+)[\s\S]*?(?:#|ℹ) fail (\d+)/);
  ok('에디터: 고치기·되돌리기·보여 주는 방식·색 배합, 두 화면 같은 기능', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 영상 부품: 로딩 구간 빼기와 누름 표시(각각 견본 앱을 따로 띄워 본다)
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'clip-loading.test.mjs'), join(ROOT, 'engine', 'clip-cursor.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/# pass (\d+)[\s\S]*?# fail (\d+)/) || r.stdout.match(/ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/);
  ok('영상 부품: 로딩 구간 빼기·누름 표시 시험', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 핀 자리: 엮기가 작은 요소의 핀을 점검과 같은 기준으로 바깥에 두는가
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'pin-place.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/# pass (\d+)[\s\S]*?# fail (\d+)/) || r.stdout.match(/ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/);
  ok('핀 자리: 작은 요소는 점검과 같은 기준으로 바깥에', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
// 배치 × 설명 방식 × 제어기 자리: PC 와 모바일에서 모든 단계
{
  const r = spawnSync(process.execPath, ['--test', join(ROOT, 'engine', 'player-design.test.mjs')], { encoding: 'utf8', cwd: ROOT });
  const m = r.stdout.match(/# pass (\d+)[\s\S]*?# fail (\d+)/) || r.stdout.match(/ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/);
  ok('재생기: 배치와 설명 방식 시험', r.status === 0, m ? `통과 ${m[1]} · 실패 ${m[2]}` : (r.stderr || r.stdout).slice(-200));
}
const bad = results.filter((r) => !r.pass);
console.log(`\n${results.length - bad.length}/${results.length} 통과${bad.length ? ' · 실패: ' + bad.map((r) => r.name).join(', ') : ''}`);
console.log(`남긴 것: ${dir} · ${site}`);
process.exit(bad.length ? 1 : 0);
