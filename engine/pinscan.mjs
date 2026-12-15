// 핀 밑 살피기: 단계마다 핀이 놓인 자리의 화면 그림을 읽어, 핀이 글자나 아이콘 위에 얹혔는지 본다.
// 점검(check)은 "핀이 가리키는 요소의 글자"만 본다. 이 도구는 그 옆의 다른 글자까지 잡는다(그림을 직접 읽으므로 요소 위치 기록이 없어도 된다).
// 실행: node engine/pinscan.mjs <쇼케이스 폴더> [--min=0.12]   결과: <작업 폴더>/check/pinscan.json, 걸린 단계는 shots 로 찍어 눈으로 본다
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadShowcase, say } from './lib.mjs';
import { startServer } from './serve.mjs';
const args = process.argv.slice(2);
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
const min = Number(args.find((a) => a.startsWith('--min='))?.slice(6)) || 0.12;
const srv = await startServer(sc.dir, 0);
const { chromium } = await import('playwright');
const b = await chromium.launch(); const page = await b.newPage();
await page.goto(srv.url + '/embed.html');
const out = [];
for (const f of sc.cfg.flows) {
  const flow = JSON.parse(readFileSync(join(sc.dir, 'flows', `${f.id}.json`), 'utf8'));
  for (const s of flow.steps) {
    const h = s.hotspots?.[0]; if (!h || s.type !== 'image') continue;
    // 핀(지름이 화면 폭의 약 1.1%) 자리에서, 주변 바탕색과 뚜렷이 다른 점의 비율
    const ink = await page.evaluate(async ({ src, x, y }) => {
      const img = new Image(); img.src = '/' + src; await img.decode();
      const r = Math.round(img.naturalWidth * 0.0055), cx = Math.round(x * img.naturalWidth), cy = Math.round(y * img.naturalHeight);
      const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d');
      g.drawImage(img, cx - r, cy - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
      const d = g.getImageData(0, 0, r * 2, r * 2).data; const lum = [];
      for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) { if ((i - r) ** 2 + (j - r) ** 2 > r * r) continue; const k = (j * r * 2 + i) * 4; lum.push(0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]); }
      const sorted = [...lum].sort((a, b) => a - b), bg = sorted[sorted.length >> 1];
      return lum.filter((v) => Math.abs(v - bg) > 40).length / lum.length;
    }, { src: s.src, x: h.x, y: h.y });
    out.push({ flow: f.id, id: s.id, press: h.style === 'pulsating', ink: Math.round(ink * 100) / 100, label: h.label.replace(/\n/g, ' ') });
  }
}
await b.close(); srv.server.close();
out.sort((a, b) => b.ink - a.ink);
mkdirSync(join(sc.work, 'check'), { recursive: true });
writeFileSync(join(sc.work, 'check', 'pinscan.json'), JSON.stringify(out, null, 2));
const hit = out.filter((o) => o.ink >= min);
say(`핀 ${out.length}개 중 글자·아이콘 위에 얹힌 것으로 보이는 것 ${hit.length}개 (기준: 핀 자리의 ${Math.round(min * 100)}% 이상이 바탕과 다른 색)`);
hit.forEach((o) => say(`  · ${o.flow}/${o.id} ${Math.round(o.ink * 100)}%${o.press ? ' (누를 곳)' : ''}  ${o.label}`));
say('누를 곳 단계의 핀은 버튼 가장자리에 걸칠 수 있다. 걸린 단계는 shots 로 찍어 눈으로 본다');
