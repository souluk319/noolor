// node --test engine/check-next-report.test.mjs
// 기본 점검이 휴대폰 '다음' 버튼 검사(check-next.mjs)의 결과를 콘솔·보고서·MCP 답에 싣는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { ROOT } from './lib.mjs';
import { build } from './build.mjs';

const PHONES = ['chromium-mobile', 'webkit-iphone'];
const work = join(ROOT, '.work');
mkdirSync(work, { recursive: true });

// 견본을 복사해 엮는다. 결과는 확인할 수 있게 .work 에 남긴다
const sample = (name) => {
  const dir = mkdtempSync(join(work, `check-next-${name}-`));
  const from = join(ROOT, 'examples', 'sample-showcase');
  cpSync(join(from, 'assets'), join(dir, 'assets'), { recursive: true });
  cpSync(join(from, 'showcase.json'), join(dir, 'showcase.json'));
  build(dir);
  return dir;
};

// 사람이 쓰는 길과 같이 MCP 의 productshow_check 로 부른다
const check = (dir, args = {}) => new Promise((done, fail) => {
  const child = spawn(process.execPath, [join(ROOT, 'mcp', 'server.mjs')], { stdio: ['pipe', 'pipe', 'ignore'] });
  child.on('error', fail);
  createInterface({ input: child.stdout }).on('line', (l) => {
    const { result } = JSON.parse(l);
    child.stdin.end();
    done({ text: result.content[0].text, isError: !!result.isError, report: JSON.parse(readFileSync(join(dir, '.work', 'check', 'report.json'), 'utf8')) });
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'productshow_check', arguments: { dir, ...args } } }) + '\n');
});

test("정상 배치: 휴대폰 두 환경에서 '다음'을 누른 횟수가 남고 문제가 없다", async () => {
  const { text, isError, report } = await check(sample('ok'));
  assert.equal(isError, false, text);
  assert.match(text, /문제 0건/);
  for (const name of PHONES) assert.deepEqual(report.browsers[name].next, { clicks: 9, bad: [] }, name);
  for (const [name, r] of Object.entries(report.browsers)) if (!PHONES.includes(name)) assert.equal(r.next, undefined, name);
  assert.match(text, /'다음' 버튼 9회 누름, 문제 0/);
});

test('가리는 배치: 해당 환경과 단계가 콘솔·보고서에 나오고 점검이 실패한다', async () => {
  const dir = sample('covered');
  const page = join(dir, 'index.html');
  // 휴대폰 폭에서만 진행 막대가 화면 전체를 덮게 한다
  writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', '<style>@media (max-width:500px){.ipd-timeline{inset:0!important;height:100%!important}}</style></head>'));
  const { text, report } = await check(dir);
  assert.match(text, /고칠 것이 남아 있습니다/);
  for (const name of PHONES) {
    const { next } = report.browsers[name];
    assert.ok(next.bad.some((b) => b.includes('delay/c0-13') && b.includes('진행 막대')), `${name}: ${JSON.stringify(next)}`);
    // 이 환경의 요약 줄 아래(다음 요약 줄 전)에 가려진 단계가 적혀야 한다
    const block = text.split(/\n(?=[✔✘])/).find((b) => b.startsWith(`✘ ${name}`)) || '';
    assert.match(block, /'다음' 버튼 0회 누름, 문제 9/, name);
    assert.match(block, /· delay\/c0-13 다음 버튼 가림 · 진행 막대/, name);
  }
  assert.ok(report.problems >= PHONES.reduce((n, name) => n + report.browsers[name].next.bad.length, 0));
});

test('빠른 점검: 휴대폰 검사를 생략했다고 알린다', async () => {
  const { text, report } = await check(sample('quick'), { quick: true });
  assert.equal(report.browsers['chromium-mobile'], undefined);
  assert.ok(report.notChecked.some((n) => n.includes("'다음' 버튼")));
  assert.match(text, /확인하지 않은 것:[\s\S]*'다음' 버튼/);
});
