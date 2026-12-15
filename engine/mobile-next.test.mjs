// node --test engine/mobile-next.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, webkit } from 'playwright';
import { ROOT } from './lib.mjs';
import { build } from './build.mjs';
import { startServer } from './serve.mjs';
import { checkNext } from './check-next.mjs';

test('진행 막대와 다음 버튼을 같은 화면에서 각각 누를 수 있다', async t => {
  const work = join(ROOT, '.work');
  mkdirSync(work, { recursive: true });
  const dir = mkdtempSync(join(work, 'mobile-next-'));
  const sample = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(sample, 'assets'), join(dir, 'assets'), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(sample, 'showcase.json'), 'utf8'));
  // 마지막 말풍선이 막대와 겹치면 챕터가 끝나지 않고 엉뚱한 단계로 돌아간다.
  const second = structuredClone(cfg.flows[0]);
  second.id = 'low';
  Object.assign(second.chapters[0].steps.at(-1), {
    pin: [0.88, 0.83], dir: 'left', zoom: false, say: '주문을 확인하고\n배송 상태를 읽고\n마무리합니다.',
  });
  cfg.flows.push(second);
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify(cfg));
  build(dir);
  const { server, url } = await startServer(dir);
  t.after(() => server.close());
  for (const [type, device] of [[chromium, 'Pixel 7'], [webkit, 'iPhone 14']]) {
    await t.test(device, async t => {
      const browser = await type.launch();
      t.after(() => browser.close());
      const page = await browser.newPage(devices[device]);
      await page.goto(url, { waitUntil: 'networkidle' });
      const result = await checkNext(page);
      const root = page.locator('.ipd-player').last();
      await root.evaluate(el => el.__ipd.go('c0-13', false));
      await page.waitForTimeout(800);
      await root.screenshot({ path: join(dir, device + '.png') });
      assert.deepEqual(result.bad, []);
      assert.equal(result.clicks, 18);
      await root.locator('.ipd-tl-seg').first().tap({ timeout: 3000 });
      assert.equal(await root.evaluate(el => el.__ipd.current.id), 'c0-1');
      // 스타일 충돌로 덮인 경우를 실제로 만들어 검사기가 놓치지 않는지 확인한다.
      await page.addStyleTag({ content: '.ipd-panel:last-child .ipd-timeline { inset:0; height:100%; }' });
      const broken = await checkNext(page);
      assert.ok(broken.bad.some(s => s.includes('low/c0-13') && s.includes('진행 막대')));
    });
  }
});
