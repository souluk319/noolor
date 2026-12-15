// node --test engine/ocr.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadShowcase, ROOT } from './lib.mjs';
import { checkImages } from './ocr.mjs';

const image = 'assets/demo/photo.jpg';
function fixture(sources = [image]) {
  mkdirSync(join(ROOT, '.work'), { recursive: true });
  const dir = mkdtempSync(join(ROOT, '.work', 'ocr-'));
  mkdirSync(join(dir, 'assets/demo'), { recursive: true });
  mkdirSync(join(dir, 'flows'));
  // 원본 HTML, 촬영 때 남긴 글자 파일 없이 JPEG 한 장만 사용한다.
  copyFileSync(join(ROOT, 'examples/sample-showcase/assets/delay/01-home.jpg'), join(dir, image));
  const steps = [{ type: 'chapter', background: image }, { type: 'video', src: 'assets/demo/clip.mp4' },
    ...sources.map((src) => ({ type: 'image', src }))];
  writeFileSync(join(dir, 'flows/test.json'), JSON.stringify({ steps }));
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify({
    product: { url: 'https://example.org' }, flows: [{ id: 'test' }], sensitive: ['Parcel Desk'],
  }));
  return loadShowcase(dir);
}

test('그림 속 로고만으로 금지어를 찾고 해당 줄은 보고서에서 뺀다', async (t) => {
  const sc = fixture();
  console.log(sc.dir);
  const report = await checkImages(sc);
  if (/Tesseract|OCR 언어/.test(report.notChecked[0] || '')) return t.skip(report.notChecked[0]);
  assert.deepEqual(report.notChecked, []);
  assert.equal(report.images.length, 1);
  assert.deepEqual(report.images[0].kinds, ['적어 둔 금지어']);
  assert.equal(report.problems, 1);
  assert.doesNotMatch(JSON.stringify(report), /Parcel Desk/i);
  if (report.images[0].languages.some((s) => s.includes('ko'))) assert.match(report.images[0].lines.join(' '), /오늘\s*현황/);
});

test('허용 목록, 민감 정보 꼴, 배경 중복과 누락을 구분한다', async () => {
  const sc = fixture([image, 'assets/demo/missing.png', 'https://example.org/other.png', 'assets/../outside.jpg']);
  sc.cfg.sensitiveAllow = ['parcel desk'];
  let count = 0;
  const report = await checkImages(sc, async () => async () => {
    count++;
    return [{ language: 'en', lines: ['Parcel Desk', 'demo.internal', 'demo.internal'] }];
  });
  assert.equal(count, 1);
  assert.equal(report.notChecked.length, 3);
  assert.deepEqual(report.images[0].kinds, ['서버 이름 꼴']);
  assert.deepEqual(report.images[0].lines, ['Parcel Desk']);
});

test('미설치, 읽기 실패, 글자가 없는 화면을 미확인으로 남긴다', async () => {
  const sc = fixture();
  for (const make of [
    async () => { throw new Error(); },
    async () => async () => { throw new Error(); },
    async () => async () => [],
    async () => async () => [{ language: 'ko', lines: [''] }],
  ]) {
    const report = await checkImages(sc, make);
    assert.equal(report.notChecked.length, 1);
  }
});
