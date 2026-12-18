// node --test engine/name-scan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from './lib.mjs';
import { scanNames } from './name-scan.mjs';

const demo = '<meta charset="utf-8"><table><tr><th>담당자</th><th>고객사</th><th>상태</th></tr>' +
  '<tr><td class="staff">가나별</td><td class="client">노을상자</td><td>배송중</td></tr></table>';
test('이름 단서와 예외를 함께 검사하고 경고에 원문을 남기지 않는다', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(demo + '<dl><dt>회사명</dt><dd>종이구름</dd></dl><p>나가별 님 환영합니다</p>' +
    '<div class="user-name">Sample Tester</div><span>㈜하늘연습</span><p>고객사: 별사탕</p>' +
    '<input aria-label="담당자" value="다가별"><span>Paper Demo LLC</span>');
  const hits = await page.evaluate(scanNames);
  assert.deepEqual(hits.map((h) => h.kind).sort(), [...Array(4).fill('사람'), ...Array(5).fill('고객사')].sort());
  assert.ok(hits.every((h) => h.x >= 0 && h.y >= 0));
  assert.doesNotMatch(JSON.stringify(hits), /가나별|노을상자|Tester/);
  await page.setContent('<div class="me">다가별<br>user@example.com</div><p>Full name: Sample Tester</p>');
  assert.deepEqual((await page.evaluate(scanNames)).map((h) => h.kind), ['사람', '사람']);
  await page.setContent('<button>고객사</button><button>검색</button><div hidden>나가별님</div>' +
    '<div style="filter:blur(7px)">㈜연습용</div><p>담당자: 미지정</p><span>담당자</span><span>데모 사용자</span>' +
    '<label>담당자<input type="password" value="가나별"></label><p>Client: Sample Co</p><p>가나별님</p>');
  assert.deepEqual(await page.evaluate(scanNames, ['sample co', '가나별']), []);
  // 라벨 낱말로 시작하는 보통 글은 이름이 아니다
  await page.setContent('<h3>조직 준비</h3><p>조직 문서나 검토 기록이 필요한 항목입니다. 상세에서 추가하세요.</p><p>회사 규정을 확인하세요</p><p>고객사 정보를 먼저 확인합니다</p>');
  assert.deepEqual(await page.evaluate(scanNames), []);
  await page.setContent('<p>고객사 별사탕</p><p>회사명 노을상자</p><p>조직: 종이구름</p><p>담당자 가나별</p>');
  assert.deepEqual((await page.evaluate(scanNames)).map((h) => h.kind).sort(), ['고객사', '고객사', '고객사', '사람']);
});

test('촬영 결과에 이름 후보가 남고, 가린 뒤 재촬영하면 통과한다', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(demo);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  mkdirSync(join(ROOT, '.work'), { recursive: true });
  const dir = mkdtempSync(join(ROOT, '.work', 'names-'));
  const cfg = { product: { url: 'http://127.0.0.1:' + server.address().port }, sets: { sample: { steps: [{ do: 'shot', name: 'table' }] } } };
  const capture = async () => {
    writeFileSync(join(dir, 'showcase.json'), JSON.stringify(cfg));
    return promisify(execFile)(process.execPath, [join(ROOT, 'engine/capture.mjs'), dir]);
  };
  await assert.rejects(capture(), (e) => {
    assert.equal(e.code, 2);
    assert.match(e.stdout, /sample\/table: 이름 후보 2곳.*사람.*고객사/);
    assert.doesNotMatch(e.stdout, /가나별|노을상자/);
    return true;
  });
  cfg.maskCss = [['.staff', '데모 사용자'], ['.client', 'blur']];
  const result = await capture();
  assert.match(result.stdout, /실패 0/);
  assert.ok(existsSync(join(dir, 'assets/sample/table.jpg')));
  console.log(dir);
});
