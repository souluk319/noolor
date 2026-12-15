// node --test engine/selectors.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { loc, ROOT } from './lib.mjs';
import { collectSelectors } from './selectors.mjs';

test('이름과 구조가 같은 요소, 숨은 요소, 입력값, 프레임과 열린 섀도 DOM', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button>열기</button><button>열기</button><button hidden>숨김</button>' +
    '<input type=password data-testid="pw" value="hidden-value"><input placeholder="검색" value="typed-value">' +
    '<div id="wrap"></div><iframe srcdoc="<button>안쪽</button>"></iframe>' +
    '<script>document.getElementById("wrap").attachShadow({mode:"open"}).innerHTML=' +
    "'<div role=\"button\" aria-label=\"상세\"></div><button>열기</button>'</script>" +
    '<button>demo.internal</button><button style="opacity:0">숨김</button>' +
    '<div data-cy="card"><span aria-controls="list" style="cursor:pointer">더 표시</span></div>');
  const { selectors, selectorNotes } = await collectSelectors(page, {});
  assert.match(selectorNotes.join(' '), /iframe/);
  assert.doesNotMatch(JSON.stringify(selectors), /숨김|hidden-value|typed-value|안쪽|demo\.internal/);
  assert.equal(selectors.filter((s) => s.name === '열기').length, 3);
  assert.ok(selectors.some((s) => s.at.placeholder === '검색'));
  assert.ok(selectors.some((s) => s.name === '더 표시' && s.at.css));
  for (const s of selectors) {
    const target = loc(page, s.at);
    assert.equal(await target.count(), 1);
    const box = await target.boundingBox();
    assert.equal(Math.round(box.x), s.box.x);
    assert.equal(Math.round(box.y), s.box.y);
  }
  assert.match((await collectSelectors(page, {}, 2)).selectorNotes.join(' '), /2개까지/);
});

test('첫 화면과 메뉴에서 찾은 선택자를 그대로 촬영에 넣어 두 번째 영역만 연다', async (t) => {
  const html = '<section id="one"><h2>상품</h2><button onclick="result.textContent=1">보기</button></section>' +
    '<section id="two"><h2>주문</h2><button onclick="result.textContent=2">보기</button></section>' +
    '<div id="custom"></div><output id="result">0</output>' +
    '<script>const root = document.getElementById("custom").attachShadow({mode:"open"});' +
    'root.innerHTML = \'<div role="button" aria-label="열기"><span>상세 정보</span></div>\';' +
    'root.firstChild.onclick=()=>document.getElementById("result").textContent+="!";</script>';
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end((req.url === '/menu/' ? '<nav><a href="/menu/">관리</a></nav>' : '') + html);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  mkdirSync(join(ROOT, '.work'), { recursive: true });
  const dir = mkdtempSync(join(ROOT, '.work', 'selectors-'));
  console.log(dir);
  const base = 'http://127.0.0.1:' + server.address().port;
  const run = (tool) => promisify(execFile)(process.execPath, [join(ROOT, 'engine', tool + '.mjs'), dir]);
  const write = (cfg) => writeFileSync(join(dir, 'showcase.json'), JSON.stringify(cfg));
  for (const suffix of ['', '/menu']) {
    const product = { url: base + suffix };
    write({ product, work: suffix ? '.work-menu' : '.work' });
    await run('explore');
    const out = join(dir, suffix ? '.work-menu' : '.work', 'explore');
    const [entry] = JSON.parse(readFileSync(join(out, 'pages.json'), 'utf8')).pages;
    assert.equal(!!entry.noMenu, !suffix);
    assert.match(readFileSync(join(out, 'summary.md'), 'utf8'), /촬영용 선택자/);
    const order = entry.selectors.find((s) => s.name === '보기' && s.section === '주문');
    const details = entry.selectors.find((s) => s.name === '열기');
    assert.deepEqual(order.at, { in: '#two', role: 'button', name: '보기', exact: true });
    assert.ok(details?.at);
    if (suffix) continue;
    write({ product, sets: { example: { steps: [
      { do: 'click', at: order.at, settle: 0 }, { do: 'click', at: details.at, settle: 0 },
      { do: 'check', at: '#result', hasText: '^2!$' },
      { do: 'shot', name: 'open', targets: { order: order.at, details: details.at } },
    ] } } });
    assert.match((await run('capture')).stdout, /실패 0/);
    const meta = JSON.parse(readFileSync(join(dir, 'assets/example/meta.json'), 'utf8'));
    assert.equal(meta.shots.open.details.text, '상세 정보');
    assert.equal(meta.shots.open.order.text, '보기');
  }
});
