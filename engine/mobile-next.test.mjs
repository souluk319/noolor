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

test('미끄러져 들어오는 페이지: 움직임이 끝난 뒤 눌러 멀쩡한 버튼을 문제로 세지 않는다', async t => {
  const work = join(ROOT, '.work');
  mkdirSync(work, { recursive: true });
  const dir = mkdtempSync(join(work, 'mobile-next-slide-'));
  const sample = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(sample, 'assets'), join(dir, 'assets'), { recursive: true });
  cpSync(join(sample, 'showcase.json'), join(dir, 'showcase.json'));
  build(dir);
  const { server, url } = await startServer(dir);
  t.after(() => server.close());
  // 섹션이 보이면 0.3초 뒤부터 0.8초 동안 올라온다. 멈추지 않는 페이지는 끝없이 오르내린다
  const SLIDE = '.ipd-player{transform:translateY(600px);transition:transform .8s ease-out .3s} .in>.ipd-player{transform:none}';
  const FOREVER = '@keyframes bob{from{transform:translateY(0)}to{transform:translateY(200px)}} .ipd-player{animation:bob .7s linear infinite alternate}';
  const open = async (browser, device, css) => {
    const page = await browser.newPage(devices[device]);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'html,body{overflow-x:hidden}' + css });
    await page.evaluate(() => {
      const space = document.createElement('div'); space.style.height = '1800px'; document.body.prepend(space); window.scrollTo(0, 0);
      const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')));
      document.querySelectorAll('.ipd-player').forEach(el => io.observe(el.parentElement));
    });
    await page.waitForTimeout(1300);
    return page;
  };
  for (const [type, device] of [[chromium, 'Pixel 7'], [webkit, 'iPhone 14']]) {
    await t.test(device, async t => {
      const browser = await type.launch();
      t.after(() => browser.close());
      const slid = await checkNext(await open(browser, device, SLIDE));
      assert.deepEqual(slid.bad, []);
      assert.equal(slid.clicks, 9);
      const bob = await checkNext(await open(browser, device, FOREVER));
      assert.ok(bob.bad.length && bob.bad.every(s => s.includes('움직임이 멈추지 않음')), JSON.stringify(bob));
    });
  }
});
