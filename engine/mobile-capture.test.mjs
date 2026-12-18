// 제품의 모바일 화면을 찍어 쇼케이스로 만든다: 견본 제품을 모바일 기기로 둘러보고 찍고 엮고 점검한 뒤, PC·모바일 페이지에서 높이를 잰다.
// 실행: node --test engine/mobile-capture.test.mjs   결과물은 .work/mobile-capture/ 에 남긴다
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, devices } from 'playwright';
import { build } from './build.mjs';
import { loadShowcase, openBrowser, ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';

const base = join(ROOT, '.work', 'mobile-capture'); mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, 'case-')), file = join(dir, 'showcase.json'), result = { dir, problems: null };
const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const run = (tool, ...args) => new Promise((done) => {
  const c = spawn(process.execPath, [join(ROOT, 'engine', tool + '.mjs'), dir, ...args], { env: { ...process.env, PD_ID: 'demo', PD_PASS: 'demo-only' } });
  let text = ''; for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { text += d; }); c.on('close', (code) => done({ code, text }));
});
let app, browser; const servers = [];
before(async () => { app = await startServer(join(ROOT, 'examples', 'sample-app'), 0); browser = await chromium.launch(); });
after(async () => { writeFileSync(join(base, 'result.json'), JSON.stringify(result, null, 2)); await browser.close(); app.server.close(); servers.forEach((s) => s.server.close()); });

const SET = { steps: [
  { do: 'open', path: '/' },
  { do: 'shot', name: '01-home', targets: { lateCard: 'a.kpi.late', lateNum: 'a.kpi.late b' } },
  { do: 'clip', name: 'v01-open-late', actions: [{ do: 'click', at: 'a.kpi.late', waitUrl: '**/orders.html**' }] },
  { do: 'pick', as: 'hit', rows: { css: 'tbody tr' }, where: [{ has: '주소 확인 필요' }, { has: '지연' }], key: 'td a' },
  { do: 'shot', name: '02-late', targets: { rowLink: { row: 'hit', css: 'td a' }, rowReason: { row: 'hit', css: 'td:nth-child(5)' } } },
  { do: 'clip', name: 'v02-open-order', actions: [{ do: 'click', at: { row: 'hit', css: 'td a' }, waitUrl: '**/order.html**' }] },
  { do: 'shot', name: '03-order', targets: { reason: '#why .reason', menuOrders: { menu: '/orders.html' } } },
  { do: 'clip', name: 'v03-back', actions: [{ do: 'click', at: { menu: '/orders.html' }, waitUrl: '**/orders.html' }] },
  { do: 'shot', name: '04-orders', targets: { search: { placeholder: '주문번호 검색' } } },
] };
const FLOW = { id: 'delay', title: '늦는 배송을 먼저 압니다', subtitle: '늦는 주문을 찾아 직접 눌러보세요.', tab: '배송 지연', chapters: [{
  name: '지연 주문', set: 'delay', intro: '01-home', end: '03-order', why: '어느 주문이 왜 늦는지 압니다.', start: '지연 주문 눌러 보기', closing: '늦는 이유를 찾았습니다',
  steps: [
    { shot: '01-home', at: ['lateNum', 'r', 0.04], dir: 'bottom', say: '약속한 날짜를 넘긴\n주문 수를 먼저 봅니다.' },
    { shot: '01-home', at: 'lateCard', dir: 'bottom', say: "'지연 중'을 누릅니다.", press: true },
    { clip: 'v01-open-late' },
    { shot: '02-late', at: ['rowReason~', 'r', 0.04], dir: 'bottom', say: '주문마다 왜 늦는지\n적혀 있습니다.' },
    { shot: '02-late', at: 'rowLink', dir: 'bottom', say: '주문번호를 누릅니다.', press: true },
    { clip: 'v02-open-order' },
    { shot: '03-order', at: ['reason~', 'r', 0.04], dir: 'bottom', say: '어디서 멈췄는지\n한 문장으로 봅니다.' },
    { shot: '03-order', at: 'menuOrders', dir: 'top', say: "아래 '주문' 탭으로\n돌아갑니다.", press: true },
    { clip: 'v03-back' },
    { shot: '04-orders', at: 'search', dir: 'bottom', say: '여기서 주문번호로도\n찾을 수 있습니다.' },
  ] }] };

test('모바일 기기로 둘러보고 찍고 엮고 6가지 환경 점검까지 문제 0', async () => {
  const made = await run('init', `--url=${app.url}`, '--name=Parcel Desk', '--env=demo', '--user-env=PD_ID', '--pass-env=PD_PASS', '--device=Pixel 7');
  assert.equal(made.code, 0, made.text);
  const cfg = read('showcase.json');
  Object.assign(cfg, { app: { ready: 'nav', main: 'main' }, mask: [['김민수', 'g', '데모 사용자']], sets: { delay: SET }, flows: [FLOW] }); cfg.login.done = 'nav';
  writeFileSync(file, JSON.stringify(cfg, null, 2));

  // 제품이 모바일 기기로 알아보는가
  const s = await openBrowser(loadShowcase(dir));
  try {
    await s.page.goto(app.url + '/login.html');
    const seen = await s.page.evaluate(() => ({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, width: innerWidth, coarse: matchMedia('(hover: none)').matches }));
    assert.match(seen.ua, /Mobile/); assert.ok(seen.touch > 0 && seen.coarse); assert.equal(seen.width, 390);
  } finally { await s.browser.close(); }

  const ex = await run('explore'); assert.equal(ex.code, 0, ex.text); assert.match(ex.text, /메뉴 3개/);
  const cap = await run('capture'); assert.match(cap.text, /DONE 정지 화면 4 · 영상 3 · 실패 0/, cap.text);
  assert.deepEqual(read('assets/delay/meta.json').size, { width: 390, height: 844 });
  build(dir);
  const ch = await run('check'); writeFileSync(join(base, 'check.log'), ch.text);
  assert.match(ch.text, /문제 0건/, ch.text);
  const rep = read('.work/check/report.json'); result.problems = rep.problems; result.clicks = rep.browsers['chromium-mobile'].next.clicks;
  assert.equal(Object.values(rep.browsers).filter((b) => !b.skipped).length, 6);
});

const { defaultBrowserType, ...PHONE } = devices['Pixel 7'];
const SIZES = { pc: { viewport: { width: 1440, height: 900 } }, mobile: { ...PHONE, viewport: { width: 390, height: 844 } } };
const look = async (name, design, page) => {
  const cfg = read('showcase.json'); if (design) cfg.design = design; else delete cfg.design; writeFileSync(file, JSON.stringify(cfg, null, 2)); build(dir);
  const srv = await startServer(dir, 0); servers.push(srv);
  const out = {};
  for (const [size, ctx] of Object.entries(SIZES)) {
    const p = await (await browser.newContext(ctx)).newPage(); await p.goto(`${srv.url}/${page}`);
    await p.waitForFunction(() => document.querySelector('.ipd-player')?.__ipd?.current);
    let tallest = 0;
    for (const id of ['main', 'c0-1', 'c0-5', 'c0-8']) {
      await p.evaluate((id) => { const e = document.querySelector('.ipd-player'); if (e.__ipd.steps.has(id)) e.__ipd.go(id, false); e.scrollIntoView(); }, id); await p.waitForTimeout(900);
      const box = await p.evaluate(() => { const e = document.querySelector('.ipd-player'), r = e.getBoundingClientRect(), s = (e.__ipd.screen || e).getBoundingClientRect(); return { height: r.height, screen: [s.width, s.height], mid: s.x + s.width / 2 - innerWidth / 2, over: document.documentElement.scrollWidth - innerWidth }; });
      tallest = Math.max(tallest, box.height); out[size] = { ...box, height: tallest };
      await p.screenshot({ path: join(base, `${name}-${size}-${id}.png`) });
    }
    await p.context().close();
    const vh = ctx.viewport.height, o = out[size];
    assert.ok(o.height <= vh, `${name} ${size}: 높이 ${o.height} > ${vh}`);
    assert.ok(o.over <= 0, `${name} ${size}: 가로로 ${o.over}px 넘친다`);
    assert.ok(Math.abs(o.screen[1] / o.screen[0] - 844 / 390) < 0.02, `${name} ${size}: 화면 비율이 다르다 ${o.screen}`);
    assert.ok(o.screen[0] >= 230 && o.screen[0] <= 392, `${name} ${size}: 폭 ${o.screen[0]}`);
    if (design?.layout !== 'story') assert.ok(Math.abs(o.mid) < 2, `${name} ${size}: 가운데가 아니다 ${o.mid}`);
  }
  return out;
};
const EMBED = 'embed.html?flow=delay';
test('세로 쇼케이스가 PC·모바일 페이지에서 화면 높이를 넘지 않는다', async (t) => {
  for (const layout of ['remote', 'stage', 'story']) for (const guide of ['bubble', 'line', 'mini']) await t.test(`${layout} · ${guide}`, async () => {
    const o = await look(`${layout}-${guide}`, { layout, guide }, EMBED);
    // 지킴이와 사람이 보는 값: 모든 조합 가운데 가장 큰 높이
    for (const k of ['pc', 'mobile']) if (!result[k] || o[k].height > result[k].height) result[k] = o[k];
  });
  await t.test('미리보기 페이지(탭 안)', async () => { await look('index', { layout: 'remote', guide: 'bubble' }, 'index.html'); });
  await t.test('원래 방식(design 없음)', async () => { await look('original', null, EMBED); await look('original-index', null, 'index.html'); });
});

test('액자(iframe)로 넣어도 높이가 끝없이 바뀌지 않고 잘리지 않는다', async () => {
  const cfg = read('showcase.json'); cfg.design = { layout: 'remote', guide: 'bubble' }; writeFileSync(file, JSON.stringify(cfg, null, 2));
  const site = join(dir, '.work', 'site'); mkdirSync(site, { recursive: true });
  writeFileSync(join(site, 'index.html'), '<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="margin:0"><!-- productshow --></body>');
  const em = await run('embed', `--site=${site}`, '--page=index.html', '--marker=<!-- productshow -->', '--mode=iframe'); assert.equal(em.code, 0, em.text);
  const srv = await startServer(site, 0); servers.push(srv);
  const p = await browser.newPage(SIZES.pc); await p.goto(srv.url + '/index.html');
  const frame = await (await p.waitForSelector('iframe')).contentFrame(); await frame.waitForFunction(() => document.querySelector('#p').__ipd?.current);
  const h = () => p.evaluate(() => document.querySelector('iframe').getBoundingClientRect().height);
  await p.waitForTimeout(1200); const a = await h(); await p.waitForTimeout(800); const b = await h();
  const inner = await frame.evaluate(() => document.querySelector('#p').getBoundingClientRect().height);
  await p.screenshot({ path: join(base, 'iframe-pc.png') });
  assert.equal(a, b); assert.ok(Math.abs(b - inner) <= 2, `액자 ${b} 내용 ${inner}`); assert.ok(b < 1100, `액자 높이 ${b}`);
});

test('모르는 기기 이름은 알려 주고, 가로 창 크기가 남아 있으면 모바일 크기로 본다', async () => {
  const keep = readFileSync(file, 'utf8'), cfg = JSON.parse(keep);
  try {
    cfg.browser = { device: 'Pixel 7', viewport: { width: 1568, height: 782 } }; writeFileSync(file, JSON.stringify(cfg));
    assert.deepEqual(loadShowcase(dir).cfg.browser.viewport, { width: 390, height: 844 });
    cfg.browser = { device: '없는 기기' }; writeFileSync(file, JSON.stringify(cfg));
    await assert.rejects(openBrowser(loadShowcase(dir)), /browser\.device 를 알 수 없습니다/);
  } finally { writeFileSync(file, keep); }
});
