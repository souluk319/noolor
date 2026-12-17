// node --test engine/ready.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { makeReady } from './lib.mjs';

test('작은 진행 표시가 늘 있는 화면은 다 뜬 것으로, 뼈대·바뀌는 본문·로딩 글자는 아직으로 본다', async (t) => {
  const browser = await chromium.launch(); t.after(() => browser.close());
  const ready = async (html, ms) => { const page = await browser.newPage(); await page.setContent(`<main style="height:700px">${html}</main>`); const t0 = Date.now(), ok = await makeReady(page, { app: { main: 'main', loadingText: '불러오는 중' } })(ms); await page.close(); return [ok, Date.now() - t0]; };
  const body = '<p>정책 위반 패키지를 확인하고 조치합니다.</p>'.repeat(12), bar = '<div class="animate-pulse" style="height:8px;width:400px"></div>';
  const [plain, fast] = await ready(body, 9000); assert.ok(plain && fast < 3000);          // 로딩 표시가 없으면 기다리지 않는다
  assert.equal((await ready(bar + body, 12000))[0], true);
  const note = (h) => `<section aria-busy="true" style="height:${h}px">동기화 대기 중입니다</section>`;
  assert.equal((await ready(note(100) + body, 12000))[0], true);                             // 글자가 있는 안내 띠
  assert.equal((await ready(note(500) + body, 8000))[0], false);                             // 화면을 거의 덮으면 아직이다
  assert.equal((await ready('<div class="skeleton" style="height:400px"></div>' + body, 8000))[0], false);
  assert.equal((await ready(bar + '<p>짧다</p>', 8000))[0], false);
  assert.equal((await ready(bar + body + '<p>불러오는 중</p>', 8000))[0], false);
  assert.equal((await ready(bar + body + '<p id="x"></p><script>setInterval(() => { x.textContent += "가"; }, 500)</script>', 9000))[0], false);
});
