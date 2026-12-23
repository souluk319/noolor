// 색 배합: 8종을 배치 3종(리모컨·무대·이야기)에 넣어 화면에 그려진 글자색의 대비를 잰다. 고른 색을 덮는 것, 예전 쇼케이스가 그대로인 것도 본다.
// 실행: node --test engine/palette.test.mjs   사진은 .work/palette/ 에 남긴다
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { build } from './build.mjs';
import { contrast, mixColor, PALETTES, resolveTheme, ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';

const base = join(ROOT, '.work', 'palette');
mkdirSync(base, { recursive: true });
let browser;
const servers = [];
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); servers.forEach((s) => s.server.close()); });
const make = (change) => {
  const dir = mkdtempSync(join(base, 'case-'));
  cpSync(join(ROOT, 'examples', 'sample-showcase'), dir, { recursive: true, filter: (p) => !/[\\/](\.work|\.env)([\\/]|$)/.test(p) });
  const f = join(dir, 'showcase.json'), cfg = JSON.parse(readFileSync(f, 'utf8'));
  change(cfg); writeFileSync(f, JSON.stringify(cfg, null, 2));
  return dir;
};

test('계산: 8종 모두 제목·설명·버튼·말풍선 글자 대비 4.5:1 이상, 경고 없음', () => {
  assert.equal(Object.keys(PALETTES).length, 8);
  for (const id of Object.keys(PALETTES)) {
    const { theme: t, warn } = resolveTheme({ accent: '#12a58c', palette: id });
    assert.deepEqual(warn, [], id);
    for (const [a, b] of [[t.title, t.bg], [mixColor(t.title, t.bg, 0.74), t.bg], [t.onAccent, t.accent], [t.onSurface, t.surface]]) assert.ok(contrast(a, b) >= 4.5, `${id} ${a}/${b}`);
  }
});

test('계산: 고른 색은 그것만 덮고, 잘 안 읽히면 알리되 막지 않는다. 잘못 적으면 엮지 않는다', () => {
  const r = resolveTheme({ accent: '#12a58c', palette: 'sea', custom: { accent: '#ffe066' } });
  assert.equal(r.theme.accent, '#ffe066'); assert.equal(r.theme.bg, PALETTES.sea.bg); assert.equal(r.theme.onAccent, '#111417');
  assert.equal(r.theme.ring, '#111417', '밝은 포인트는 밝은 제품 화면 위에서 안 보이므로 테두리를 진하게');
  assert.match(resolveTheme({ palette: 'sea', custom: { title: '#dddddd' } }).warn.join(), /제목 글자/);
  assert.equal(resolveTheme({ accent: '#e5484d', palette: 'product' }).theme.accent, '#e5484d', '제품 색은 뽑은 포인트를 쓴다');
  assert.equal(resolveTheme({ accent: '#a9d8ee', product: '#e5484d', palette: 'product' }).theme.accent, '#e5484d', '강조색이 기본값이어도 제품 색 배합은 뽑은 색을 쓴다');
  assert.throws(() => resolveTheme({ palette: 'x' }), /theme\.palette/);
  assert.throws(() => resolveTheme({ palette: 'sea', custom: { bg: 'blue' } }), /#rrggbb/);
  const old = { accent: '#12a58c', surface: '#16181d', highlight: '#12a58c' };
  assert.deepEqual(resolveTheme(old), { theme: old, warn: [] }, '배합이 없으면 예전 그대로');
});

// 화면의 색(rgb(…) 또는 color(srgb …))을 #rrggbb 로. 반투명은 바탕과 섞는다
const parse = (s) => {
  const m = /rgba?\(([^)]+)\)/.exec(s), c = /color\(srgb ([^)]+)\)/.exec(s);
  const v = m ? m[1].split(/[ ,/]+/).filter(Boolean).map(Number) : c[1].split(/[ /]+/).filter(Boolean).map((x, i) => (i < 3 ? Number(x) * 255 : Number(x)));
  return { hex: '#' + v.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), a: v[3] ?? 1 };
};
const solid = (fg, bg) => (fg.a >= 1 ? fg.hex : mixColor(fg.hex, bg, fg.a));

for (const layout of ['remote', 'stage', 'story']) {
  test(`화면: 8종 × ${layout} 에서 그려진 글자 대비 4.5:1 이상`, async () => {
    for (const id of Object.keys(PALETTES)) {
      const dir = make((c) => { c.design = { layout, guide: 'bubble' }; c.theme = { ...c.theme, palette: id }; });
      build(dir);
      const srv = await startServer(dir, 0); servers.push(srv);
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      await page.goto(`${srv.url}/embed.html?flow=delay`);
      await page.waitForFunction(() => document.querySelector('.ipd-player')?.__ipd?.current);
      const ids = await page.evaluate(() => document.querySelector('.ipd-player').__ipd.flow.steps.filter((s) => s.type === 'image').map((s) => s.id));
      await page.evaluate((x) => document.querySelector('.ipd-player').__ipd.go(x), ids[1]); await page.waitForTimeout(500);
      const got = await page.evaluate(() => {
        const r = document.querySelector('.ipd-player'), cs = (s, k = 'color') => { const e = r.querySelector(s); return e && e.getClientRects().length ? getComputedStyle(e)[k] : null; };
        return { bg: getComputedStyle(r).backgroundColor, h2: cs('.ipd-head h2'), p: cs('.ipd-head p'), call: (() => { const e = r.querySelector('.ipd-callout'); return e ? getComputedStyle(e, '::after').backgroundColor : null; })(), callText: cs('.ipd-callout-text'), next: cs('.ipd-callout-next', 'backgroundColor'), nextText: cs('.ipd-callout-next') };
      });
      const bg = parse(got.bg).hex, call = solid(parse(got.call), '#f5f6fa'), next = solid(parse(got.next), call);
      const pairs = [['제목', solid(parse(got.h2), bg), bg], ...(got.p ? [['설명', solid(parse(got.p), bg), bg]] : []), ['말풍선', solid(parse(got.callText), call), call], ['다음 버튼', solid(parse(got.nextText), next), next]];
      for (const [n, a, b] of pairs) assert.ok(contrast(a, b) >= 4.5, `${id} · ${layout} · ${n} ${a} / ${b} = ${contrast(a, b).toFixed(2)}`);
      await page.locator('.ipd-player').screenshot({ path: join(base, `${layout}-${id}.png`) });
      await page.context().close();
    }
  });
}

test('예전 쇼케이스(배합 없음)는 재생 파일의 색이 그대로다', () => {
  const dir = make(() => {}); build(dir);
  const cfg = JSON.parse(readFileSync(join(dir, 'showcase.json'), 'utf8')), flow = JSON.parse(readFileSync(join(dir, 'flows', 'delay.json'), 'utf8'));
  assert.equal(flow.theme.palette, undefined); assert.equal(flow.theme.accent, cfg.theme?.accent ?? '#12a58c');
});
