// node --test engine/clip-loading.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';
import { inOrder, installLoadingLog, keepFrames } from './clip-loading.mjs';

// 견본 제품은 로그인하지 않으면 /login.html 로 넘긴다. 넘어가기 직전의 화면이 재는 데 섞이지 않게 로그인한 상태로 연다
const openSample = async (browser) => {
  const page = await browser.newPage();
  await page.addInitScript(() => localStorage.setItem('pd_user', '1'));
  return page;
};

test('로딩 구간 안의 프레임만 빼고 첫·마지막 프레임은 남긴다', () => {
  const frames = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((ts) => ({ ts }));
  assert.deepEqual(keepFrames(frames, [[0.15, 0.45]]), [0, 1, 5, 6]);
  assert.deepEqual(keepFrames(frames, [[0, 1]]), [0, 6], '전부 로딩이어도 처음과 끝은 남는다');
  assert.deepEqual(keepFrames(frames, []), [0, 1, 2, 3, 4, 5, 6]);
});

test('늦게 도착한 옛 화면 프레임이 영상 끝에 붙지 않는다', () => {
  // 도착 순서: 옛 화면 0.0·0.1 → 새 화면 0.3 → 늦게 온 옛 화면 0.2 (실제로 찍기에서 일어난 순서)
  const frames = [{ ts: 0, page: 'old' }, { ts: 0.1, page: 'old' }, { ts: 0.3, page: 'new' }, { ts: 0.2, page: 'old' }];
  assert.equal(frames.at(-1).page, 'old', '고치기 전처럼 도착 순서로 이으면 옛 화면으로 끝난다');
  assert.equal(inOrder(frames), 1);
  assert.deepEqual(frames.map((f) => f.ts), [0, 0.1, 0.2, 0.3]);
  assert.equal(frames[keepFrames(frames, [[0.15, 0.25]]).at(-1)].page, 'new', '마지막으로 남는 프레임은 새 화면');
  assert.equal(inOrder([{ ts: 0 }, { ts: 0.1 }]), 0);
});

test('페이지의 "불러오는 중" 구간을 재고, 페이지가 바뀌어도 이어서 잰다', async (t) => {
  const srv = await startServer(join(ROOT, 'examples', 'sample-app'), 0);
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); srv.server.close(); });
  const page = await openSample(browser);
  await page.goto(`${srv.url}/returns.html`);
  const log = await installLoadingLog(page, { app: { main: 'body', loading: ['.my-wait'] } });

  // 켜기 전의 로딩은 세지 않는다
  await page.evaluate(() => { const d = document.createElement('p'); d.id = 'w'; d.textContent = '데이터를 불러오는 중입니다'; document.body.append(d); });
  await page.waitForTimeout(150);
  await log.start();
  await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById('w').remove());
  await page.waitForTimeout(200);
  // 설정에 적은 선택자도 로딩으로 본다. 숨겨 둔 안내 문구는 세지 않는다
  await page.evaluate(() => { const d = document.createElement('div'); d.className = 'my-wait'; d.style.cssText = 'width:20px;height:20px'; document.body.append(d); const h = document.createElement('p'); h.hidden = true; h.textContent = 'Loading…'; document.body.append(h); });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.my-wait').remove());
  await page.waitForTimeout(200);
  // 페이지가 바뀐 뒤에 로딩이 뜬 경우. 주문 목록은 자기도 "불러오는 중"을 띄우므로, 그런 것이 없는 주문 상세에서 잰다
  await page.goto(`${srv.url}/order.html`);
  assert.equal(new URL(page.url()).pathname, '/order.html', '로그인 화면으로 넘어가면 안 된다');
  await page.evaluate(() => { const d = document.createElement('p'); d.id = 'w2'; d.textContent = 'Loading data'; document.body.append(d); });
  await page.waitForTimeout(250);
  await page.evaluate(() => document.getElementById('w2').remove());
  await page.waitForTimeout(200);
  const spans = await log.stop();
  assert.equal(spans.length, 3, `구간 3개여야 한다: ${JSON.stringify(spans)}`);
  // 구간은 앞뒤 여유(50ms + 120ms)만큼 실제 로딩보다 길다
  const ms = spans.map(([a, b]) => Math.round((b - a) * 1000) - 170);
  assert.ok(ms[0] >= 80 && ms[0] <= 300, `첫 구간 ${ms[0]}ms`);
  assert.ok(ms[1] >= 200 && ms[1] <= 450, `둘째 구간 ${ms[1]}ms`);
  assert.ok(ms[2] >= 150 && ms[2] <= 400, `셋째 구간 ${ms[2]}ms`);

  // 끈 뒤에는 재지 않는다
  await page.evaluate(() => { const d = document.createElement('p'); d.textContent = '불러오는 중'; document.body.append(d); });
  await page.waitForTimeout(150);
  await log.start();
  const none = await log.stop();
  assert.ok(none.length <= 1, '다시 켜면 그때부터만 잰다');
});

test('로딩 화면이 나타난 순간보다 늦게 구간을 열지 않는다(나타난 직후의 프레임도 빠지게)', async (t) => {
  const srv = await startServer(join(ROOT, 'examples', 'sample-app'), 0);
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); srv.server.close(); });
  const page = await openSample(browser);
  await page.goto(`${srv.url}/returns.html`);
  const log = await installLoadingLog(page, { app: { main: 'body' } });
  await log.start();
  const shown = [], gone = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(37 + i * 7);   // 40ms 확인 주기와 어긋나게 넣는다
    shown.push(await page.evaluate(() => { const d = document.createElement('p'); d.className = 'w'; d.textContent = '불러오는 중'; document.body.append(d); return Date.now() / 1000; }));
    await page.waitForTimeout(120);
    gone.push(await page.evaluate(() => { document.querySelector('p.w').remove(); return Date.now() / 1000; }));
    await page.waitForTimeout(200);   // 끝 여유(120ms)보다 길게 쉬어 구간이 겹치지 않게
  }
  await page.waitForTimeout(100);
  const spans = await log.stop();
  assert.equal(spans.length, 8, JSON.stringify(spans));
  spans.forEach(([a], i) => assert.ok(a <= shown[i], `${i}번째 구간이 ${Math.round((a - shown[i]) * 1000)}ms 늦게 열림`));
  // 로딩이 사라진 뒤 화면에 다시 그려지기까지의 프레임도 구간 안에 들어야 한다
  spans.forEach(([, b], i) => assert.ok(b >= gone[i] + 0.1, `${i}번째 구간이 사라진 뒤 ${Math.round((b - gone[i]) * 1000)}ms 만에 닫힘`));
});
