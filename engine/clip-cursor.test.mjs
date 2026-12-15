// node --test engine/clip-cursor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';
import { cursorInit, cursorOff, cursorOn } from './clip-cursor.mjs';

const dotAt = (page) => page.evaluate(() => {
  const d = document.getElementById('__ps_cursor');
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), events: getComputedStyle(d).pointerEvents, shown: getComputedStyle(d).opacity === '1' };
});

test('켜기 전에는 그리지 않고, 켜면 마우스를 따라가며 누를 때 원이 생긴다', async (t) => {
  // sessionStorage 는 http 페이지에서만 쓸 수 있다(찍기는 언제나 제품 주소에서 한다)
  const srv = await startServer(join(ROOT, 'examples', 'sample-app'), 0);
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); srv.server.close(); });
  const page = await browser.newPage();
  await page.addInitScript(cursorInit);
  await page.goto(`${srv.url}/returns.html`);
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'b'; b.textContent = '누르기'; b.style.cssText = 'position:fixed;left:300px;top:300px'; document.body.append(b); });
  await page.mouse.move(50, 60);
  assert.equal(await dotAt(page), null, '켜기 전에는 점이 없어야 한다');
  await cursorOn(page);
  assert.ok(!(await dotAt(page))?.shown, '켠 뒤 마우스가 움직이기 전에는 숨어 있어야 한다');
  await page.mouse.move(120, 140, { steps: 4 });
  const d = await dotAt(page);
  assert.deepEqual([d.x, d.y], [120, 140]);
  assert.ok(d.shown);
  assert.equal(d.events, 'none', '표시가 누르기를 가로채면 안 된다');
  let clicked = false;
  await page.exposeFunction('hit', () => { clicked = true; });
  await page.evaluate(() => document.getElementById('b').addEventListener('click', () => window.hit()));
  await page.click('#b');
  assert.ok(clicked, '표시가 있어도 버튼이 눌려야 한다');
  assert.ok(await page.locator('.__ps_ripple').count() >= 1, '누를 때 퍼지는 원이 생겨야 한다');
  await page.waitForTimeout(700);
  assert.equal(await page.locator('.__ps_ripple').count(), 0, '원은 잠깐 뒤 사라져야 한다');
});

test('같은 사이트 안에서 페이지가 바뀌어도 이어지고, 끄면 흔적이 남지 않는다', async (t) => {
  const srv = await startServer(join(ROOT, 'examples', 'sample-app'), 0);
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); srv.server.close(); });
  const page = await browser.newPage();
  await page.addInitScript(cursorInit);
  await page.goto(`${srv.url}/index.html`);
  await cursorOn(page);
  await page.mouse.move(300, 200, { steps: 3 });
  await page.goto(`${srv.url}/orders.html`);
  const d = await dotAt(page);
  assert.ok(d, '페이지가 바뀌어도 점이 있어야 한다');
  assert.deepEqual([d.x, d.y], [300, 200], '마지막 위치에서 이어져야 한다');
  await cursorOff(page);
  assert.equal(await dotAt(page), null);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('__psCursor')), null);
  await page.goto(`${srv.url}/index.html`);
  await page.mouse.move(80, 80);
  assert.equal(await dotAt(page), null, '끈 뒤 다른 페이지(정지 화면)에도 나오면 안 된다');
});
