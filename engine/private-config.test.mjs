// node --test engine/private-config.test.mjs
// 제품 주소와 바꾸기 전 이름이 showcase.json·meta.json 이 아니라 작업 폴더에만 남는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from './build.mjs';
import { editorApi } from './editor-api.mjs';
import { loadShowcase, openBrowser, login, readRaw, ROOT, saveShowcase } from './lib.mjs';

const work = join(ROOT, '.work'); mkdirSync(work, { recursive: true });
const URL0 = 'https://shop.staging.example.com', NAME = '홍길동';
// 예전처럼 모두 showcase.json·meta.json 에 적힌 폴더
const old = (name) => {
  const dir = mkdtempSync(join(work, `private-${name}-`)), from = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(from, 'assets'), join(dir, 'assets'), { recursive: true, filter: () => true });
  const cfg = JSON.parse(readFileSync(join(from, 'showcase.json'), 'utf8'));
  cfg.product = { ...cfg.product, url: URL0, hostMustMatch: '\\.staging\\.' }; cfg.mask = [[NAME, 'g', '데모 사용자']]; cfg.sensitive = [NAME];
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify(cfg, null, 2));
  const mf = join(dir, 'assets', 'delay', 'meta.json'); writeFileSync(mf, JSON.stringify({ ...JSON.parse(readFileSync(mf, 'utf8')), blocked: [`POST ${URL0}/api/x`] }));
  return dir;
};
const text = (dir, f) => readFileSync(join(dir, f), 'utf8');
const clean = (dir) => ['showcase.json', 'assets/delay/meta.json', 'flows/delay.json', 'index.html', 'embed.html'].filter((f) => existsSync(join(dir, f))).forEach((f) => { for (const w of [NAME, 'staging']) assert.ok(!text(dir, f).includes(w), `${f} 에 ${w}`); });

test('예전 폴더를 열고 엮으면 주소·이름이 작업 폴더로 옮겨지고 설정은 그대로다', () => {
  const dir = old('move'); build(dir); clean(dir);
  const sc = loadShowcase(dir);
  assert.equal(sc.base, URL0); assert.equal(sc.cfg.product.hostMustMatch, '\\.staging\\.'); assert.equal(sc.cfg.product.name, 'Parcel Desk');
  assert.deepEqual(sc.cfg.mask, [[NAME, 'g', '데모 사용자']]); assert.deepEqual(sc.cfg.sensitive, [NAME]);
  assert.deepEqual(JSON.parse(text(dir, '.work/blocked.json')).delay, [`POST ${URL0}/api/x`]);
});

test('showcase.json 에 새로 적은 것은 더해지고, 같은 이름이면 새 것이 이긴다', () => {
  const dir = old('join'); loadShowcase(dir);
  const raw = JSON.parse(text(dir, 'showcase.json')); raw.mask = [[NAME, 'g', '데모 담당자'], ['가나상사', 'g', '데모 고객사']];
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify(raw));
  assert.deepEqual(loadShowcase(dir).cfg.mask, [[NAME, 'g', '데모 담당자'], ['가나상사', 'g', '데모 고객사']]);
  const sc = loadShowcase(dir), all = readRaw(sc); all.mask.push(['라마바', 'g', '데모']); saveShowcase(sc, all);
  assert.equal(loadShowcase(dir).cfg.mask.length, 3); assert.equal(loadShowcase(dir).base, URL0); assert.ok(!/가나상사|라마바/.test(text(dir, 'showcase.json')));
});

test('작업 폴더 없이 받은 폴더: 엮기는 되고, 제품을 열 때만 주소가 없다고 알린다', async () => {
  const dir = old('given'); build(dir); renameSync(join(dir, '.work'), dir + '-work');
  build(dir);
  const sc = loadShowcase(dir); assert.throws(() => sc.base, /제품 주소가 없습니다/);
  const s = await openBrowser(sc); try { await assert.rejects(login(sc, s), /제품 주소가 없습니다/); } finally { await s.browser.close(); }
});

test('에디터: 주소와 이름을 화면에 보내지 않고, 고치고 되돌려도 다시 들어가지 않는다', async () => {
  const dir = old('editor'), api = editorApi(dir), state = await api['GET /__api/state']();
  assert.ok(!JSON.stringify(state).includes('staging') && !JSON.stringify(state).includes(NAME)); assert.equal(state.product.name, 'Parcel Desk');
  const before = text(dir, 'showcase.json');
  await api['POST /__api/theme'](null, { accent: '#123456' }); assert.notEqual(text(dir, 'showcase.json'), before); clean(dir);
  await api['POST /__api/undo'](null, {}); assert.equal(text(dir, 'showcase.json'), before); clean(dir);
  assert.equal(loadShowcase(dir).cfg.mask.length, 1);
});
