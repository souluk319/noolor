// 배치(리모컨·무대·이야기) × 설명 방식(말풍선·한 줄·미니) × 제어기 자리(화면 위·아래)를 견본 쇼케이스로 확인한다.
// 실행: node --test engine/player-design.test.mjs   결과물은 .work/player-design/ 에 남긴다
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, devices } from 'playwright';
import { build } from './build.mjs';
import { ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';

const base = join(ROOT, '.work', 'player-design');
mkdirSync(base, { recursive: true });
let browser;
const servers = [];
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); servers.forEach((s) => s.server.close()); });

const make = (design, change) => {
  const dir = mkdtempSync(join(base, 'case-'));
  cpSync(join(ROOT, 'examples', 'sample-showcase'), dir, { recursive: true, filter: (p) => !/[\\/](\.work|\.env)([\\/]|$)/.test(p) });
  const f = join(dir, 'showcase.json'), cfg = JSON.parse(readFileSync(f, 'utf8'));
  if (design) cfg.design = design; else delete cfg.design;
  change?.(cfg);
  writeFileSync(f, JSON.stringify(cfg, null, 2));
  return dir;
};
const open = async (dir, ctx, path = 'embed.html?flow=delay') => {
  const srv = await startServer(dir, 0); servers.push(srv);
  const page = await (await browser.newContext(ctx)).newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(`${srv.url}/${path}`);
  await page.waitForFunction(() => document.querySelector('.ipd-player')?.__ipd?.current);
  return page;
};
// 부하가 큰 컴퓨터에서는 브라우저 화면이 죽을 때가 있다(Page crashed). 그때만 새 화면으로 한 번 다시 본다. 판단이 틀린 것은 다시 하지 않는다
const CRASH = /Page crashed|Target (page, context or browser )?(has been )?closed|Browser has been closed/;
const again = async (look) => {
  try { await look(); } catch (e) {
    if (!CRASH.test(e.message)) throw e;
    if (!browser.isConnected()) browser = await chromium.launch();
    await look();
  }
};
const PC = { viewport: { width: 1280, height: 900 } };
const { defaultBrowserType, ...MOBILE } = devices['Pixel 7'];
const images = (page) => page.evaluate(() => document.querySelector('.ipd-player').__ipd.flow.steps.filter((s) => s.type === 'image').map((s) => s.id));
const go = (page, id) => page.evaluate((id) => document.querySelector('.ipd-player').__ipd.go(id), id);
const now = (page) => page.evaluate(() => document.querySelector('.ipd-player').__ipd.current.id);

test('design 이 없으면 예전 구조 그대로다', async () => {
  const dir = make(null); build(dir);
  assert.equal('design' in JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8')), false);
  const page = await open(dir, PC);
  const got = await page.evaluate(() => { const r = document.querySelector('.ipd-player'); return { kids: [...r.children].map((e) => e.className.split(' ').slice(0, 2).join(' ')), d: r.classList.contains('ipd-d'), ratio: r.style.aspectRatio !== '' }; });
  assert.deepEqual(got, { kids: ['ipd-stage', 'ipd-bigplay', 'ipd-chapter is-on', 'ipd-timeline', 'ipd-bar tl', 'ipd-bar tr', 'ipd-bar bl', 'ipd-menu', 'ipd-progress'], d: false, ratio: true });
  await page.context().close();
});

test('없는 이름을 적으면 엮기가 알려 준다', () => {
  for (const d of [{ layout: 'x' }, { guide: 'x' }, { controls: 'x' }]) assert.throws(() => build(make(d)), /design\.(layout|guide|controls)/);
});

for (const layout of ['remote', 'stage', 'story']) for (const guide of ['bubble', 'line', 'mini']) {
  test(`${layout} · ${guide}: PC 와 모바일에서 모든 단계`, async () => {
    const dir = make({ layout, guide }); build(dir);
    for (const [name, ctx] of [['pc', PC], ['mobile', MOBILE]]) await again(async () => {
      const page = await open(dir, ctx);
      try {
      const ids = await images(page);
      await page.addStyleTag({ content: '.ipd-canvas,.ipd-hotspots{transition:none!important}.ipd-callout,.ipd-ring{animation:none!important}' });
      for (const id of ids) {
        await go(page, id);
        const m = await page.evaluate(() => {
          const r = document.querySelector('.ipd-player'), p = r.__ipd, box = (s) => { const e = r.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
          return { screen: box('.ipd-screen'), ring: box('.ipd-ring'), call: box('.ipd-callout'), time: box('.ipd-timeline'), next: box('.ipd-next'), say: r.querySelector('.ipd-say').textContent, over: p.over, label: p.current.hotspots[0].label.replace(/\n/g, ' '),
            scale: r.querySelector('.ipd-canvas').getBoundingClientRect().width / p.current.size.width, font: parseFloat(getComputedStyle(r).fontSize), wide: document.documentElement.scrollWidth - innerWidth };
        });
        const at = `${name} ${id}`, s = m.screen;
        assert.equal(m.wide, 0, `${at} 가로로 넘침`);
        assert(m.ring.l < s.r && m.ring.r > s.l && m.ring.t < s.b && m.ring.b > s.t, `${at} 볼 곳이 화면 밖`);
        assert(m.time && m.time.w > 60, `${at} 타임라인이 없음`);
        if (guide === 'bubble') assert(m.call.l >= s.l && m.call.r <= s.r && m.call.t >= s.t && m.call.b <= s.b, `${at} 말풍선이 화면 밖`);
        else { assert.equal(m.call, null); assert.equal(m.say, m.label); assert(m.next.t >= s.b, `${at} 다음 버튼이 제품 화면을 가림`); }
        // 원래 방식(화면 위에 뜨기)은 말풍선일 때의 기본값이고, 모바일에서는 아래로 내려온다
        assert.equal(m.over, guide === 'bubble' && name === 'pc', `${at} 제어기 자리`);
        assert.equal(m.time.t >= s.b, !m.over, `${at} 타임라인 자리`);
        if (name === 'mobile') { assert(m.scale >= 0.6, `${at} 제품 글자가 작음 ${m.scale}`); assert(m.font >= 14); }
      }
      await go(page, ids[1]);
      await page.waitForTimeout(400);
      await page.locator('.ipd-player').screenshot({ path: join(base, `${layout}-${guide}-${name}.png`) });
      assert.deepEqual(page.errors, []);
      } finally { await page.context().close().catch(() => {}); }
    });
  });
}

test('제어기: 아래에 두기, 타임라인 칸 · 이전 · 메뉴 · 키보드', async () => {
  const dir = make({ controls: 'below' }); build(dir);
  const page = await open(dir, PC), ids = await images(page);
  await page.locator('.ipd-path').first().click();
  await page.locator('.ipd-path', { hasText: /./ }).first().click();
  assert.equal(await now(page), ids[0]);
  const segs = page.locator('.ipd-dock .ipd-tl-seg');
  await segs.nth(2).click();
  assert.equal(await now(page), await page.evaluate(() => { const p = document.querySelector('.ipd-player').__ipd; return p.pos.get(p.current.id).run[2]; }));
  await page.locator('.ipd-btn[aria-label="이전"]').click();
  assert.equal(await now(page), ids[0]);
  await page.locator('.ipd-btn[aria-label="챕터 목록"]').click();
  await page.locator('.ipd-menu button').first().click();
  assert.equal(await now(page), 'main');
  await go(page, ids[0]);
  await page.locator('.ipd-player').focus();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await now(page), ids[0]);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await now(page), ids[0]);
  await page.context().close();
});

test('화면 위에 뜨는 제어기: 아래쪽에 마우스를 올리면 타임라인이 나타난다', async () => {
  const dir = make({ layout: 'remote', guide: 'bubble', controls: 'overlay' }); build(dir);
  const page = await open(dir, PC), ids = await images(page);
  await go(page, ids[1]);
  const s = await page.locator('.ipd-screen').boundingBox(), shown = () => page.locator('.ipd-timeline').evaluate((e) => +getComputedStyle(e).opacity);
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 3); await page.waitForTimeout(400);
  assert.equal(await shown(), 0);
  await page.mouse.move(s.x + s.width / 2, s.y + s.height - 20); await page.waitForTimeout(400);
  assert.equal(await shown(), 1);
  // 창을 줄이면 아래로, 다시 넓히면 화면 위로 돌아온다
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForFunction(() => !document.querySelector('.ipd-player').__ipd.over);
  assert.equal(await page.locator('.ipd-dock .ipd-timeline').isVisible(), true);
  await page.setViewportSize(PC.viewport); await page.waitForFunction(() => document.querySelector('.ipd-player').__ipd.over);
  assert.equal(await page.locator('.ipd-screen > .ipd-timeline').count(), 1);
  await page.context().close();
});

test('전환 영상이 끝나면 다음 단계로 넘어가고, 손으로 옮긴 핀은 점으로 보인다', async () => {
  const dir = make({ layout: 'remote', guide: 'line' }, (cfg) => { cfg.flows[0].chapters[0].steps.find((s) => s.shot).pin = [0.5, 0.5]; }); build(dir);
  const page = await open(dir, MOBILE), ids = await images(page);
  await go(page, ids[0]);
  assert.equal(await page.locator('.ipd-ring.is-dot').count(), 1);
  const press = await page.evaluate(() => { const p = document.querySelector('.ipd-player').__ipd, a = p.flow.steps; const i = a.findIndex((s, k) => s.type === 'image' && a[k + 1]?.type === 'video'); return [a[i].id, a[i + 2].id]; });
  await go(page, press[0]);
  await page.locator('.ipd-next').tap();
  await page.waitForFunction((id) => document.querySelector('.ipd-player').__ipd.current.id === id, press[1], { timeout: 15000 });
  await page.context().close();
});

test('시연 영상: 모바일에서도 재생 막대와 멈춤이 보이고 아래 줄이 비지 않는다', async () => {
  for (const guide of ['bubble', 'line', 'mini']) {
    const dir = make({ guide }, (cfg) => { cfg.flows[0].chapters[0].steps.find((s) => s.clip).play = true; }); build(dir);
    const page = await open(dir, MOBILE);
    await go(page, await page.evaluate(() => document.querySelector('.ipd-player').__ipd.flow.steps.find((s) => s.play).id));
    await page.waitForTimeout(300);
    assert((await page.locator('.ipd-tl-track').boundingBox()).width >= 60, guide);
    assert(await page.locator('.ipd-tl-play').isVisible());
    if (guide !== 'bubble') assert.notEqual(await page.locator('.ipd-say').textContent(), '');
    await page.context().close();
  }
});

test('탭과 액자(iframe)로 넣어도 높이가 내용에 맞는다', async () => {
  const dir = make({ layout: 'remote', guide: 'line' }); build(dir);
  const tab = await open(dir, MOBILE, 'index.html');
  const gap = await tab.evaluate(() => { const a = document.querySelector('.ipd-panels').getBoundingClientRect(), b = document.querySelector('.ipd-player').getBoundingClientRect(); return Math.abs(a.height - b.height); });
  assert(gap < 2, `탭 칸과 재생기 높이가 다름 ${gap}`);
  await tab.context().close();
  const site = mkdtempSync(join(base, 'site-'));
  writeFileSync(join(site, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><!-- noolor --></body>');
  const r = spawnSync(process.execPath, [join(ROOT, 'engine', 'embed.mjs'), dir, `--site=${site}`, '--page=index.html', '--marker=<!-- noolor -->', '--mode=iframe'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const srv = await startServer(site, 0); servers.push(srv);
  for (const ctx of [PC, MOBILE]) {
    const page = await (await browser.newContext(ctx)).newPage();
    await page.goto(srv.url + '/index.html');
    await page.frameLocator('iframe').locator('.ipd-path').first().waitFor();
    await page.waitForFunction(() => document.querySelector('iframe').style.height);
    await page.waitForTimeout(300);
    const inner = await page.frameLocator('iframe').locator('.ipd-player').evaluate((e) => [Math.ceil(e.getBoundingClientRect().height), document.documentElement.scrollHeight - innerHeight]);
    const h = await page.locator('iframe').evaluate((e) => e.getBoundingClientRect().height);
    assert(Math.abs(h - inner[0]) <= 1 && inner[1] <= 0, `액자 ${h} / 내용 ${inner}`);
    await page.context().close();
  }
});

test('모서리 버튼: 평소 살짝 투명(뒤가 비침), 올리면 진하게, 누르기는 그대로', async () => {
  for (const design of [null, { layout: 'remote', guide: 'bubble', controls: 'overlay' }]) {
    const dir = make(design); build(dir);
    const page = await open(dir, PC), ids = await images(page);
    await go(page, ids[1]); await page.waitForTimeout(300);
    const bars = page.locator('.ipd-bar').filter({ has: page.locator('.ipd-btn:visible') });
    const n = await bars.count();
    assert.ok(n > 0, '보이는 모서리 버튼이 있다');
    await page.mouse.move(2, 2); await page.waitForTimeout(400);
    for (let i = 0; i < n; i++) {
      const o = await bars.nth(i).evaluate((e) => +getComputedStyle(e).opacity);
      assert.ok(o > 0.5 && o < 0.9, `평소 투명도 ${o}`);
    }
    const btn = bars.first().locator('.ipd-btn:visible').first();
    await btn.hover(); await page.waitForTimeout(400);
    assert.equal(await bars.first().evaluate((e) => +getComputedStyle(e).opacity), 1, '올리면 진하게');
    // 누른 뒤 마우스가 떠나면 다시 투명해진다(누른 버튼에 남은 포커스 때문에 진하게 남지 않는다)
    await btn.click(); await page.mouse.move(2, 2); await page.waitForTimeout(400);
    assert.ok(await bars.first().evaluate((e) => +getComputedStyle(e).opacity) < 0.9, '누른 뒤 손을 떼면 다시 투명');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
  // 마우스가 없는 모바일은 조금 더 진하게
  const dir = make(null); build(dir);
  const page = await open(dir, MOBILE), ids = await images(page);
  await go(page, ids[1]); await page.waitForTimeout(300);
  const o = await page.locator('.ipd-bar').first().evaluate((e) => +getComputedStyle(e).opacity);
  assert.ok(o >= 0.8 && o < 1, `모바일 평소 투명도 ${o}`);
  await page.context().close();
});

test('타임라인: 챕터 이름과 같은 폭의 칸, 칸에 올리면 그 단계의 설명', async () => {
  for (const design of [null, { layout: 'remote', guide: 'bubble', controls: 'overlay' }]) {
    const dir = make(design); build(dir);
    const page = await open(dir, PC), ids = await images(page);
    await go(page, ids[1]);
    const box = await page.locator('.ipd-screen, .ipd-player').last().boundingBox();
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height - 12); await page.waitForTimeout(500);
    const got = await page.evaluate(() => {
      const r = document.querySelector('.ipd-player'), p = r.__ipd, t = r.querySelector('.ipd-timeline').getBoundingClientRect(), s = p.stage.getBoundingClientRect();
      const steps = p.flow.steps, ch = steps.slice(0, steps.findIndex((x) => x.id === p.current.id)).reverse().find((x) => x.type === 'chapter' && x.menu);
      return { name: r.querySelector('.ipd-tl-name').textContent, menu: ch.menu, widths: [...r.querySelectorAll('.ipd-tl-seg')].map((e) => e.getBoundingClientRect().width),
        off: Math.abs((t.left + t.right) / 2 - (s.left + s.right) / 2), total: p.pos.get(p.current.id).total, first: steps.find((x) => x.id === p.pos.get(p.current.id).run[0]).hotspots[0].label.replace(/\s+/g, ' ') };
    });
    assert.equal(got.name, got.menu); assert.equal(got.widths.length, got.total);
    assert.ok(Math.max(...got.widths) - Math.min(...got.widths) < 1, '칸 폭이 같다'); assert.ok(got.off < 1.5, `가운데에서 ${got.off}px 벗어남`);
    const seg = page.locator('.ipd-tl-seg').first(); await seg.hover(); await page.waitForTimeout(400);
    assert.equal(await seg.locator('.ipd-tl-tip').textContent(), got.first);
    assert.equal(await seg.locator('.ipd-tl-tip').evaluate((e) => +getComputedStyle(e).opacity), 1);
    await seg.click(); assert.equal(await now(page), await page.evaluate(() => { const p = document.querySelector('.ipd-player').__ipd; return p.pos.get(p.current.id).run[0]; }));
    assert.deepEqual(page.errors, []); await page.context().close();
  }
});

test('타임라인: 시연 영상에서도 칸 폭은 그대로이고 지금 칸 안이 차오른다', async () => {
  const dir = make({ layout: 'remote', guide: 'bubble' }, (cfg) => { cfg.flows[0].chapters[0].steps.find((s) => s.clip).play = true; }); build(dir);
  const page = await open(dir, PC);
  await go(page, await page.evaluate(() => document.querySelector('.ipd-player').__ipd.flow.steps.find((s) => s.play).id));
  await page.waitForFunction(() => +document.querySelector('.ipd-tl-seg.is-now').style.getPropertyValue('--p') > 0.1);
  const w = await page.locator('.ipd-tl-seg').evaluateAll((a) => a.map((e) => e.getBoundingClientRect().width));
  assert.ok(w.length > 1 && Math.min(...w) > 0 && Math.max(...w) - Math.min(...w) < 1, `칸 폭 ${w}`);
  await page.context().close();
});

test('작은 화면(배치 없음): 타임라인을 누를 수 있는 높이로 둔다', async () => {
  const dir = make(null); build(dir);
  const page = await open(dir, MOBILE); await go(page, (await images(page))[1]); await page.waitForTimeout(400);
  const t = await page.locator('.ipd-timeline').boundingBox(), p = await page.locator('.ipd-player').boundingBox();
  assert.ok(t.height >= 26 && t.x >= p.x && t.x + t.width <= p.x + p.width && t.y + t.height <= p.y + p.height, JSON.stringify([t, p]));
  await page.context().close();
});
