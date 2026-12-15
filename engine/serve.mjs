// 쇼케이스 폴더를 띄우는 작은 서버. 영상의 원하는 위치부터 받을 수 있게 구간 요청(Range)을 지원한다.
// 실행: node engine/serve.mjs <쇼케이스 폴더> [포트]
// 포트를 주면 그 포트로만 뜬다. 안 주면 4310 부터 비어 있는 포트를 찾아 뜬다(여럿이 한 컴퓨터에서 띄워도 겹치지 않게)
//   /            미리보기(index.html)
//   /__editor    에디터(문구·핀·색을 손으로 고친다). 저장하면 showcase.json 이 바뀌고 다시 엮인다
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { ROOT } from './lib.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon' };

const sendFile = (req, res, file) => {
  let st;
  try { st = statSync(file); if (!st.isFile()) throw 0; } catch { res.writeHead(404).end('not found'); return; }
  const head = { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...head, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
};

// api: { 'GET /__api/x': (req, body) => 값 } 형태로 넘기면 JSON 으로 답한다
export const startServer = (dirArg, port = 0, api = {}) => new Promise((ok, fail) => {
  const root = resolve(dirArg);
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      let p = decodeURIComponent(u.pathname);
      const h = api[`${req.method} ${p}`];
      if (h) {
        // 같은 컴퓨터의 이 페이지에서 온 요청만 받는다
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) { res.writeHead(403).end('forbidden'); return; }
        let body = '';
        for await (const c of req) { body += c; if (body.length > 5e6) throw new Error('too large'); }
        const out = await h(u, body ? JSON.parse(body) : null);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(out ?? { ok: true }));
        return;
      }
      if (p === '/__editor' || p === '/__editor/') return sendFile(req, res, join(ROOT, 'editor', 'index.html'));
      if (p.startsWith('/__editor/')) {
        const f = normalize(join(ROOT, 'editor', p.slice(10)));
        if (!f.startsWith(join(ROOT, 'editor') + sep)) { res.writeHead(404).end(); return; }
        return sendFile(req, res, f);
      }
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(root, p));
      // 쇼케이스 폴더 밖, 설정·작업 기록·계정 파일은 내보내지 않는다
      if (!(file + sep).startsWith(root + sep) || /(^|[\\/])(\.[^\\/]+|showcase\.json)$/.test(file.slice(root.length))) { res.writeHead(404).end('not found'); return; }
      sendFile(req, res, file);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ error: String(e.message || e) }));
    }
  });
  server.on('error', fail);
  server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port, url: `http://localhost:${server.address().port}` }));
});

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('engine/serve.mjs')) {
  const { editorApi } = await import('./editor-api.mjs');
  const dir = process.argv[2] || '.';
  const want = Number(process.argv[3]) || 0;
  let s;
  if (want) s = await startServer(dir, want, editorApi(dir));
  else {
    for (let p = 4310; p < 4330 && !s; p++) s = await startServer(dir, p, editorApi(dir)).catch((e) => { if (e.code !== 'EADDRINUSE') throw e; });
    s ||= await startServer(dir, 0, editorApi(dir));   // 스무 개가 다 쓰이고 있으면 아무 빈 포트
  }
  console.log(`미리보기 ${s.url}/   에디터 ${s.url}/__editor   (끝내려면 Ctrl+C)`);
}
