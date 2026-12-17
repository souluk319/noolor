// node --test engine/capture-hangul.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

test('한글 폴더에서 같은 세트를 다시 찍어도 죽지 않고 이전 결과를 남긴다', async (t) => {
  const server = createServer((_, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<!doctype html><main><h1>주문 목록</h1></main>'); });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); }); t.after(() => server.close());
  const dir = join(mkdtempSync(join(tmpdir(), 'capture-')), '새 쇼케이스'); mkdirSync(dir);
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify({ version: 1, product: { name: 'Acme', url: `http://127.0.0.1:${server.address().port}` }, app: { ready: 'main' }, sets: { home: { steps: [{ do: 'open', path: '/' }, { do: 'shot', name: '01-home', targets: {} }] } }, flows: [] }));
  for (let i = 0; i < 2; i++) {
    const r = await new Promise((done) => { const c = spawn(process.execPath, [join(ROOT, 'engine', 'capture.mjs'), dir, 'home']); let text = ''; for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { text += d; }); c.on('close', (code) => done({ code, text })); });
    assert.equal(r.code, 0, `${i + 1}번째 찍기: ${r.text.slice(-300)}`);
  }
  const bk = join(dir, '.work', 'backup'), [name] = readdirSync(bk);
  assert.ok(existsSync(join(bk, name, 'meta.json')) && existsSync(join(dir, 'assets', 'home', 'meta.json')));
});
