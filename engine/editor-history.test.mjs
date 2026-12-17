// node --test engine/editor-history.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { startServer } from './serve.mjs';
import { editorApi } from './editor-api.mjs';
import { build } from './build.mjs';

const sample = (name) => {
  const work = join(ROOT, '.work');
  mkdirSync(work, { recursive: true });
  const dir = mkdtempSync(join(work, `editor-history-${name}-`)), from = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(from, 'assets'), join(dir, 'assets'), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(from, 'showcase.json'), 'utf8'));
  cfg.flows.push({ ...structuredClone(cfg.flows[0]), id: 'other' });
  const file = join(dir, 'showcase.json');
  writeFileSync(file, JSON.stringify(cfg));   // 일부러 다른 줄 모양으로 적는다. 되돌리면 이 모양까지 같아야 한다
  build(dir);
  const text = () => readFileSync(file, 'utf8');
  return { dir, file, text, steps: () => JSON.parse(text()).flows[0].chapters[0].steps };
};

test('고친 종류마다 되돌리고 다시 실행하면 파일이 그때와 같다', () => {
  const s = sample('api'), api = editorApi(s.dir), post = (p, b = {}) => api[`POST /__api/${p}`](null, b);
  const at = { flow: 'delay', id: 'c0-1' };
  const snaps = [s.text()];
  const edits = [
    ['문구', 'step', { ...at, say: '고친 문구' }], ['말풍선 쪽', 'step', { ...at, dir: 'left' }], ['확대', 'step', { ...at, zoom: 1.8 }],
    ['핀', 'step', { ...at, pin: [0.3, 0.4] }], ['가리킬 요소', 'step', { ...at, target: 'reasons' }], ['추가', 'add', at],
    ['순서', 'move', { ...at, by: 1 }], ['삭제', 'remove', { flow: 'delay', id: 'c0-2' }],
    ['챕터 문구', 'chapter', { ...at, index: 0, why: '고친 이유', closing: '고친 마무리' }], ['색', 'theme', { accent: '#123456', surface: '#fafafa' }],
  ];
  for (const [name, path, body] of edits) {
    assert.ok(post(path, body).ok, name);
    assert.notEqual(s.text(), snaps.at(-1), `${name}: 파일이 바뀌어야 한다`);
    snaps.push(s.text());
  }
  assert.deepEqual(api['GET /__api/state']().history, { undo: edits.length, redo: 0 });
  for (let i = edits.length; i > 0; i--) { assert.ok(post('undo').ok); assert.equal(s.text(), snaps[i - 1], `되돌리기: ${edits[i - 1][0]}`); }
  assert.ok(post('undo').none);
  for (let i = 1; i <= edits.length; i++) { assert.ok(post('redo').ok); assert.equal(s.text(), snaps[i], `다시 실행: ${edits[i - 1][0]}`); }
  assert.ok(post('redo').none);
  assert.equal(JSON.parse(readFileSync(join(s.dir, 'flows', 'delay.json'), 'utf8')).theme.accent, '#123456', '재생 파일도 다시 엮인다');

  // 달라진 것이 없는 저장은 기록하지 않고, 되돌린 뒤 새로 고치면 다시 실행할 것이 없어진다
  assert.equal(post('theme', { accent: '#123456' }).history.undo, edits.length);
  post('undo');
  assert.deepEqual(post('step', { ...at, dir: 'top' }).history, { undo: edits.length, redo: 0 });
});

test('이어서 친 문구는 한 번으로 묶고, 다른 단계나 다른 고침은 따로 둔다', () => {
  const s = sample('text'), api = editorApi(s.dir), say = (id, t) => api['POST /__api/step'](null, { flow: 'delay', id, say: t }).history.undo;
  const first = s.text();
  assert.equal(say('c0-1', '가'), 1); assert.equal(say('c0-1', '가나'), 1); assert.equal(say('c0-1', '가나다'), 1);
  assert.equal(say('c0-2', '라'), 2); assert.equal(say('c0-1', '마'), 3);
  for (let i = 0; i < 3; i++) api['POST /__api/undo']();
  assert.equal(s.text(), first);
  api['POST /__api/redo']();
  assert.equal(s.steps()[0].say, '가나다');
  assert.equal(say('c0-1', '바'), 2, '되돌리거나 다시 실행한 뒤의 글은 앞의 것과 묶지 않는다');
});

test('에디터 밖에서 고친 내용은 덮지 않는다', () => {
  const s = sample('outside'), api = editorApi(s.dir), theme = (accent) => api['POST /__api/theme'](null, { accent });
  const outside = (title) => { const c = JSON.parse(s.text()); c.flows[0].title = title; writeFileSync(s.file, JSON.stringify(c)); return s.text(); };
  theme('#111111');
  const kept = outside('밖에서 고친 제목');
  const r = api['POST /__api/undo']();
  assert.equal(r.ok, false); assert.match(r.error, /밖에서/); assert.equal(s.text(), kept);
  assert.deepEqual(r.history, { undo: 0, redo: 0 });
  // 밖에서 고친 뒤 에디터로 이어서 고치면, 그때부터 고친 것만 되돌린다
  theme('#222222');
  const again = outside('또 밖에서 고친 제목');
  assert.equal(theme('#333333').history.undo, 1);
  api['POST /__api/undo']();
  assert.equal(s.text(), again);
  assert.ok(api['POST /__api/undo']().none);
});

test('화면: 버튼과 단축키', async (t) => {
  const s = sample('screen'), first = s.text(), says = () => s.steps().map((x) => x.say);
  const { server, url } = await startServer(s.dir, 0, editorApi(s.dir));
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const open = async (platform) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(6000);
    page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
    await page.addInitScript((p) => Object.defineProperty(navigator, 'platform', { get: () => p }), platform);
    await page.goto(url + '/__editor');
    await page.waitForSelector('#status:text-is("준비됐습니다")');
    return page;
  };
  const is = (page, text) => page.waitForSelector(`#status:text-is("${text}")`);
  const key = (page, init) => page.evaluate((i) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i }); document.body.dispatchEvent(e); return e.defaultPrevented; }, init);

  await t.test('윈도우: 지운 단계를 Ctrl+Z 로 살리고, 저장 전 문구도 되돌린다', async () => {
    const page = await open('Win32'), undo = page.locator('#undo'), redo = page.locator('#redo');
    assert.ok(await undo.isDisabled() && await redo.isDisabled());
    assert.equal(await undo.getAttribute('title'), '되돌리기 (Ctrl+Z)');
    await page.locator('#del').click(); await page.locator('#del').click(); await is(page, '저장했습니다');
    assert.notEqual(s.text(), first);
    const gone = s.text();
    await page.screenshot({ path: join(s.dir, 'deleted.png') });
    await page.keyboard.press('Control+z'); await is(page, '되돌렸습니다');
    assert.equal(s.text(), first);
    assert.equal(await page.locator('#say').inputValue(), says()[0]);
    assert.ok(await undo.isDisabled() && await redo.isEnabled());
    await page.screenshot({ path: join(s.dir, 'undone.png') });
    await page.keyboard.press('Control+Shift+z'); await is(page, '다시 실행했습니다'); assert.equal(s.text(), gone);
    await undo.click(); await is(page, '되돌렸습니다');
    assert.ok(await page.evaluate(() => document.activeElement.id !== 'say'));
    await page.keyboard.press('Control+y'); await is(page, '다시 실행했습니다'); assert.equal(s.text(), gone);
    await page.keyboard.press('Control+z'); await is(page, '되돌렸습니다');

    // 저장을 기다리는 문구가 있어도 먼저 저장한 뒤 되돌린다
    await page.locator('#say').fill('저장 전 문구');
    assert.ok(await undo.isEnabled());
    await undo.click(); await is(page, '되돌렸습니다');
    assert.equal(s.text(), first); assert.notEqual(await page.locator('#say').inputValue(), '저장 전 문구');
    await redo.click(); await is(page, '다시 실행했습니다'); assert.equal(says()[0], '저장 전 문구');
    await undo.click(); await is(page, '되돌렸습니다');
    assert.deepEqual(page.errors, []); await page.close();
  });

  await t.test('문구 칸에서는 글자만 되돌린다', async () => {
    const page = await open('Win32'), say = page.locator('#say'), was = await say.inputValue();
    await page.locator('#dir [data-v="top"]').click(); await is(page, '저장했습니다');
    await say.click(); await page.keyboard.press('End'); await page.keyboard.type('xyz');
    // 브라우저가 글자를 몇 개씩 묶어 되돌리는지는 때마다 다르다
    for (let i = 0; i < 3 && await say.inputValue() !== was; i++) await page.keyboard.press('Control+z');
    assert.equal(await say.inputValue(), was);
    assert.equal(s.steps()[0].dir, 'top', '다른 고침은 그대로다');
    await page.waitForFunction(() => document.getElementById('status').textContent === '저장했습니다');
    await page.locator('#undo').click(); await is(page, '되돌렸습니다'); assert.equal(s.text(), first);
    await page.close();
  });

  await t.test('빠르게 여러 번 눌러도 차례로 모두 되돌린다', async () => {
    const page = await open('Win32');
    for (const v of ['left', 'top', 'bottom']) { await page.locator(`#dir [data-v="${v}"]`).click(); await page.waitForFunction((v) => document.querySelector('#dir .on')?.dataset.v === v && !document.body.inert, v); }
    for (let i = 0; i < 4; i++) await key(page, { key: 'z', code: 'KeyZ', ctrlKey: true });
    await page.waitForFunction(() => !document.body.inert && document.getElementById('undo').disabled);
    assert.equal(s.text(), first); assert.deepEqual(page.errors, []); await page.close();
  });

  await t.test('다른 주제를 보고 있으면 고쳤던 주제와 단계로 돌아간다', async () => {
    const page = await open('Win32');
    await page.locator('#list button').nth(1).click();
    await page.locator('#dir [data-v="left"]').click(); await is(page, '저장했습니다');
    await page.selectOption('#flowSel', 'other');
    await page.waitForFunction(() => document.querySelector('#stage .ipd-player')?.__ipd?.flow.id === 'other' && !document.body.inert);
    await page.locator('#undo').click(); await is(page, '되돌렸습니다');
    assert.equal(await page.locator('#flowSel').inputValue(), 'delay');
    assert.equal(await page.locator('#list .on .n').textContent(), '2');
    assert.equal(s.text(), first); await page.close();
  });

  await t.test('맥 단축키와 한글 입력 상태', async () => {
    const page = await open('MacIntel');
    assert.equal(await page.locator('#undo').getAttribute('title'), '되돌리기 (⌘Z)');
    await page.locator('#dir [data-v="left"]').click(); await is(page, '저장했습니다'); const changed = s.text();
    assert.equal(await key(page, { key: 'z', code: 'KeyZ', ctrlKey: true }), false, '맥에서 Ctrl+Z 는 쓰지 않는다');
    assert.ok(await key(page, { key: 'z', code: 'KeyZ', metaKey: true })); await is(page, '되돌렸습니다'); assert.equal(s.text(), first);
    assert.ok(await key(page, { key: 'Z', code: 'KeyZ', metaKey: true, shiftKey: true })); await is(page, '다시 실행했습니다'); assert.equal(s.text(), changed);
    assert.ok(await key(page, { key: 'ㅋ', code: 'KeyZ', metaKey: true })); await is(page, '되돌렸습니다'); assert.equal(s.text(), first);
    assert.equal(await key(page, { key: 'w', code: 'KeyZ', metaKey: true }), false, '자판 배열이 달라 같은 자리에 다른 글자가 있으면 쓰지 않는다');
    await page.close();
  });

  await t.test('밖에서 고친 파일은 남기고 알린다', async () => {
    const page = await open('Win32');
    await page.locator('#dir [data-v="left"]').click(); await is(page, '저장했습니다');
    const c = JSON.parse(s.text()); c.flows[0].chapters[0].steps[0].say = '에이전트가 고친 문구'; writeFileSync(s.file, JSON.stringify(c)); const kept = s.text();
    await page.keyboard.press('Control+z'); await page.waitForSelector('#status.err');
    assert.match(await page.locator('#status').textContent(), /밖에서/);
    assert.equal(s.text(), kept); assert.equal(await page.locator('#say').inputValue(), '에이전트가 고친 문구');
    assert.ok(await page.locator('#undo').isDisabled());
    await page.screenshot({ path: join(s.dir, 'outside.png') }); await page.close();
  });
});
