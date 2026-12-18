// node --test engine/editor-look.test.mjs
// 에디터의 보여 주는 방식(배치·설명 방식·제어기 자리)과 색 배합: 서버 규칙, 그리고 두 편집 화면(클래식·새 화면)이 같은 기능을 하는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';
import { editorApi } from './editor-api.mjs';
import { build } from './build.mjs';

const fresh = (name) => {
  const work = join(ROOT, '.work');
  mkdirSync(work, { recursive: true });
  const dir = mkdtempSync(join(work, `editor-look-${name}-`));
  const sample = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(sample, 'assets'), join(dir, 'assets'), { recursive: true, filter: () => true });
  writeFileSync(join(dir, 'showcase.json'), readFileSync(join(sample, 'showcase.json'), 'utf8'));
  build(dir);
  return dir;
};

test('서버: 배치·색 배합 저장 규칙과 되돌리기', () => {
  const dir = fresh('api'), file = join(dir, 'showcase.json'), orig = readFileSync(file, 'utf8');
  const api = editorApi(dir), raw = () => JSON.parse(readFileSync(file, 'utf8'));
  const st = api['GET /__api/state']();
  assert.ok(st.palettes.sea && st.look.accent, '색 배합 목록과 풀린 색을 준다');
  assert.equal(st.design, raw().design ?? null);

  assert.equal(api['POST /__api/design'](null, { layout: 'story' }).ok, true);
  assert.deepEqual(raw().design, { layout: 'story', guide: 'bubble' }, '처음 고르면 말풍선으로 시작한다');
  api['POST /__api/design'](null, { guide: 'mini' });
  api['POST /__api/design'](null, { controls: 'below' });
  assert.deepEqual(raw().design, { layout: 'story', guide: 'mini', controls: 'below' });
  assert.equal(JSON.parse(readFileSync(join(dir, 'flows', raw().flows[0].id + '.json'), 'utf8')).design.layout, 'story', '바로 다시 엮는다');
  assert.throws(() => api['POST /__api/design'](null, { layout: 'film' }), /없는 배치/);
  assert.throws(() => api['POST /__api/design'](null, { guide: 'huge' }), /없는 설명 방식/);
  api['POST /__api/design'](null, { layout: 'original' });
  assert.equal(raw().design, undefined, '원래 방식은 design 을 지운다');

  assert.throws(() => api['POST /__api/theme'](null, { custom: { accent: '#ff0000' } }), /색 배합을 먼저/);
  api['POST /__api/theme'](null, { palette: 'midnight' });
  assert.equal(raw().theme.palette, 'midnight');
  api['POST /__api/theme'](null, { custom: { accent: '#FF5A36', shadow: '#102030' } });
  assert.deepEqual(raw().theme.custom, { accent: '#ff5a36', shadow: '#102030' });
  assert.equal(api['GET /__api/state']().look.accent, '#ff5a36', '덮은 색이 풀린 색에 반영된다');
  api['POST /__api/theme'](null, { custom: { shadow: null } });
  assert.deepEqual(raw().theme.custom, { accent: '#ff5a36' }, 'null 이면 자동으로 돌아간다');
  assert.throws(() => api['POST /__api/theme'](null, { custom: { title: 'red' } }), /#rrggbb/);
  assert.throws(() => api['POST /__api/theme'](null, { custom: { border: '#000000' } }), /고칠 수 없는 색/);
  assert.throws(() => api['POST /__api/theme'](null, { palette: 'neon' }), /없는 색 배합/);
  api['POST /__api/theme'](null, { palette: 'sea' });
  assert.equal(raw().theme.custom, undefined, '배합을 바꾸면 덮은 색은 비운다');
  api['POST /__api/theme'](null, { palette: null });
  assert.equal(raw().theme.palette, undefined);

  // 고친 것을 모두 되돌리면 원래 파일로 돌아온다
  while (!api['POST /__api/undo']().none);
  assert.equal(readFileSync(file, 'utf8'), orig);
});

for (const skin of ['classic', 'new']) {
  test(`편집 화면(${skin}): 배치·설명 방식·색 배합·하나씩 덮기·되돌리기, PC·모바일 폭`, async (t) => {
    const dir = fresh(skin), file = join(dir, 'showcase.json'), orig = readFileSync(file, 'utf8');
    const { server, url } = await startServer(dir, 0, editorApi(dir));
    t.after(() => server.close());
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.addInitScript((s) => localStorage.setItem('noolor-editor-skin', s), skin);
    await page.goto(url + '/__editor');
    await page.waitForFunction(() => document.querySelector('#stage .ipd-player')?.__ipd?.current);
    const player = () => page.evaluate(() => { const el = document.querySelector('#stage .ipd-player'); return { design: el.__ipd.design, accent: getComputedStyle(el).getPropertyValue('--ipd-accent').trim() }; });
    const done = async (fn, word = '저장했습니다') => {
      await page.evaluate(() => { document.querySelector('#status').textContent = ''; });
      await fn();
      await page.waitForSelector(`#status:text-is("${word}")`);
      await page.waitForFunction(() => !document.body.inert);
    };
    assert.equal(await page.evaluate(() => document.body.dataset.skin), skin);
    assert.ok(await page.locator('header .logo img').evaluate((i) => i.complete && i.naturalWidth > 0), '로고가 뜬다');
    if (skin === 'new') {
      assert.equal(await page.locator('#lookBox').isVisible(), false, '새 화면은 탭으로 나눈다');
      await page.click('#tabs [data-t=design]');
      assert.equal(await page.locator('#stepBox').isVisible(), false);
      assert.ok(await page.locator('#list button .th').first().evaluate((e) => /url\(/.test(e.style.backgroundImage)), '단계 목록에 작은 그림');
    }
    assert.equal(await page.locator('#guide [data-v=line]').isDisabled(), true, '원래 방식에서는 설명 방식을 고르지 않는다');

    await done(() => page.click('#layout [data-v=stage]'));
    await done(() => page.click('#guide [data-v=line]'));
    assert.deepEqual((await player()).design, { layout: 'stage', guide: 'line', controls: 'overlay' }, '미리보기가 바로 바뀐다');
    assert.equal(await page.locator('#ctlRow').isVisible(), false, '한 줄이면 제어기 자리는 고르지 않는다');
    await done(() => page.click('#pals [data-v=midnight]'));
    assert.equal(await page.locator('#pals [data-v=midnight]').getAttribute('class'), 'on');
    await done(() => page.locator('#c-accent').evaluate((e) => { e.value = '#ff5a36'; e.dispatchEvent(new Event('change', { bubbles: true })); }));
    assert.equal((await player()).accent, '#ff5a36');
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).theme.custom, { accent: '#ff5a36' });
    await done(() => page.click('#custom .auto[data-k=accent]'));
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).theme.custom, undefined, '배합대로 돌리기');

    // 모바일: 미리보기 폭 바꾸기, 그리고 좁은 화면에서 열기
    await page.click('#view [data-v=mobile]');
    assert.ok((await page.locator('#stage').boundingBox()).width <= 390);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, '가로로 넘치지 않는다');
    assert.ok((await page.locator('#stage').boundingBox()).width > 300, '좁은 화면에서도 미리보기가 보인다');
    await page.setViewportSize({ width: 1440, height: 900 });

    // 되돌리기 다섯 번이면 원래 파일, 다시 실행하면 처음 고친 배치
    for (let i = 0; i < 5; i++) await done(() => page.click('#undo'), '되돌렸습니다');
    assert.equal(readFileSync(file, 'utf8'), orig);
    assert.equal((await player()).design, null, '미리보기도 원래 방식으로');
    await done(() => page.keyboard.press('Control+Shift+Z'), '다시 실행했습니다');
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).design.layout, 'stage');
    assert.deepEqual(errors, []);
  });
}
