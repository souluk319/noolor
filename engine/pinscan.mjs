// 핀 밑 살피기: 단계마다 핀이 놓인 자리의 화면 그림을 읽어, 핀이 글자나 아이콘 위에 얹혔는지 본다.
// 점검(check)은 "핀이 가리키는 요소의 글자"만 본다. 이 도구는 그 옆의 다른 글자까지 잡는다(그림을 직접 읽으므로 요소 위치 기록이 없어도 된다).
// 실행: node engine/pinscan.mjs <쇼케이스 폴더> [--min=0.12] [--fix]   결과: <작업 폴더>/check/pinscan.json, 걸린 단계는 shots 로 찍어 눈으로 본다
//   --fix  걸린 단계의 핀을 가리키는 요소의 바깥 빈자리(오른쪽·왼쪽·위·아래)로 옮긴다. showcase.json 의 그 단계 at·dir 만 고치고 다시 엮는다.
//          누를 곳 단계, 사람이 pin 을 적은 단계, 좌표를 직접 적은 단계는 건드리지 않는다
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from './build.mjs';
import { loadShowcase, say } from './lib.mjs';
import { startServer } from './serve.mjs';
const args = process.argv.slice(2);
const dirArg = args.find((a) => !a.startsWith('--'));
let sc = loadShowcase(dirArg);
const min = Number(args.find((a) => a.startsWith('--min='))?.slice(6)) || 0.12;
const fix = args.includes('--fix');
const srv = await startServer(sc.dir, 0);
const { chromium } = await import('playwright');
const b = await chromium.launch(); const page = await b.newPage();
await page.goto(srv.url + '/embed.html');

// 그림 한 장에서 여러 자리를 잰다: 핀(지름이 화면 폭의 약 1.1%) 자리에서 주변 바탕색과 뚜렷이 다른 점의 비율
const inkAt = (src, pts) => page.evaluate(async ({ src, pts }) => {
  const img = new Image(); img.src = '/' + src; await img.decode();
  const r = Math.round(img.naturalWidth * 0.0055);
  const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d');
  return pts.map(([x, y]) => {
    const cx = Math.round(x * img.naturalWidth), cy = Math.round(y * img.naturalHeight);
    g.clearRect(0, 0, r * 2, r * 2);
    g.drawImage(img, cx - r, cy - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
    const d = g.getImageData(0, 0, r * 2, r * 2).data; const lum = [];
    for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) { if ((i - r) ** 2 + (j - r) ** 2 > r * r) continue; const k = (j * r * 2 + i) * 4; lum.push(0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]); }
    const sorted = [...lum].sort((a, b) => a - b), bg = sorted[sorted.length >> 1];
    return Math.round((lum.filter((v) => Math.abs(v - bg) > 40).length / lum.length) * 100) / 100;
  });
}, { src, pts });

// 말풍선이 놓일 네모 안에서 바탕과 다른 점의 비율(그 밑에 가려지는 글자·그림이 얼마나 되나). 촘촘히 건너 뛰며 잰다
const inkIn = (src, rects) => page.evaluate(async ({ src, rects }) => {
  const img = new Image(); img.src = '/' + src; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return rects.map(([l, t, w, h]) => {
    const d = g.getImageData(Math.round(l * W), Math.round(t * H), Math.max(1, Math.round(w * W)), Math.max(1, Math.round(h * H)));
    const lum = []; for (let k = 0; k < d.data.length; k += 4 * 7) lum.push(0.3 * d.data[k] + 0.59 * d.data[k + 1] + 0.11 * d.data[k + 2]);
    const bg = [...lum].sort((a, b) => a - b)[lum.length >> 1];
    return Math.round((lum.filter((v) => Math.abs(v - bg) > 40).length / lum.length) * 100) / 100;
  });
}, { src, rects });

const scan = async () => {
  const out = [];
  for (const f of sc.cfg.flows) {
    const flow = JSON.parse(readFileSync(join(sc.dir, 'flows', `${f.id}.json`), 'utf8'));
    for (const s of flow.steps) {
      const h = s.hotspots?.[0]; if (!h || s.type !== 'image') continue;
      const [ink] = await inkAt(s.src, [[h.x, h.y]]);
      out.push({ flow: f.id, id: s.id, src: s.src, press: h.style === 'pulsating', ink, label: h.label.replace(/\n/g, ' ') });
    }
  }
  return out.sort((a, b) => b.ink - a.ink);
};

// 요소의 바깥 네 자리. 가로는 화면 폭의 1.2%, 세로는 화면 높이의 2%(화면이 가로로 길어 비슷한 거리가 된다) 떨어진 곳과 그 두 배 거리
const SIDES = [['r', 0.012, 0, 'right'], ['l', -0.012, 0, 'left'], ['t', 0, -0.02, 'top'], ['b', 0, 0.02, 'bottom']];
const metaCache = {};
const boxOf = (set, shot, name) => {
  const text = name.endsWith('~'), bare = text ? name.slice(0, -1) : name;
  const [sh, k] = bare.includes(':') ? bare.split(':') : [shot, bare];
  const p = join(sc.dir, 'assets', set, 'meta.json');
  if (!existsSync(p)) return null;
  const el = (metaCache[set] ??= JSON.parse(readFileSync(p, 'utf8'))).shots[sh]?.[k];
  if (!el) return null;
  if (text && el.tight) { const t = el.tight; return { left: t.x, right: t.x + t.w, top: t.y, bottom: t.y + t.h, x: t.x + t.w / 2, y: t.y + t.h / 2 }; }
  return el;
};
const SIDE_NAME = { r: '오른쪽', l: '왼쪽', t: '위', b: '아래' };
// 말풍선이 놓일 자리를 어림해(화면 대비 폭 24%·높이 20%, 핀에서 3% 떨어짐, 화면 안으로 밀어 넣음) 요소를 얼마나 덮는지 잰다
const BW = 0.24, BH = 0.2, GAP = 0.03;
const bubbleAt = ({ x, y, dir }) => {
  const l = dir === 'right' ? x + GAP : dir === 'left' ? x - GAP - BW : x - BW / 2;
  const t = dir === 'bottom' ? y + GAP : dir === 'top' ? y - GAP - BH : y - BH / 2;
  return [Math.min(Math.max(l, 0), 1 - BW), Math.min(Math.max(t, 0), 1 - BH), BW, BH];
};
const bubbleCover = (c, el) => {
  const [l, t] = bubbleAt(c);
  const w = Math.max(0, Math.min(l + BW, el.right) - Math.max(l, el.left)), h = Math.max(0, Math.min(t + BH, el.bottom) - Math.max(t, el.top));
  const area = (el.right - el.left) * (el.bottom - el.top);
  return area > 0 ? (w * h) / area : 0;
};

const tryFix = async (hits) => {
  const mapP = join(sc.work, 'stepmap.json');
  if (!existsSync(mapP)) { say('고치기: 엮은 기록(stepmap.json)이 없어 건너뜀. 먼저 엮는다'); return []; }
  const map = JSON.parse(readFileSync(mapP, 'utf8'));
  const cfgP = join(sc.dir, 'showcase.json');
  const cfg = JSON.parse(readFileSync(cfgP, 'utf8'));
  const moved = [], skipped = [];
  for (const o of hits) {
    if (o.press) { skipped.push(`${o.flow}/${o.id} (누를 곳)`); continue; }
    const pos = map[o.flow]?.[o.id]; if (!pos) continue;
    const ch = cfg.flows[pos[0]].chapters[pos[1]], st = ch.steps[pos[2]];
    const at = typeof st.at === 'string' ? [st.at] : st.at;
    if (st.pin || !at || typeof at[0] !== 'string') { skipped.push(`${o.flow}/${o.id} (${st.pin ? '사람이 적은 pin' : '좌표를 직접 적음'})`); continue; }
    const set = st.set || ch.set, el = boxOf(set, st.shot, at[0]);
    if (!el) { skipped.push(`${o.flow}/${o.id} (요소 위치 기록 없음)`); continue; }
    // 가장자리에 붙은 자리(절반 거리)부터 두 배 거리까지 본다. 말풍선이 요소를 덮게 되는 자리는 뺀다
    const cands = [0.5, 1, 2].flatMap((m) => SIDES.map(([edge, sx, sy, dir]) => {
      const dx = sx * m, dy = sy * m;
      const x = (edge === 'l' ? el.left : edge === 'r' ? el.right : el.x) + dx, y = (edge === 't' ? el.top : edge === 'b' ? el.bottom : el.y) + dy;
      return { edge, dx: Math.round(dx * 1000) / 1000, dy: Math.round(dy * 1000) / 1000, dir, x, y, m };
    })).filter((c) => c.x > 0.02 && c.x < 0.98 && c.y > 0.04 && c.y < 0.96 && bubbleCover(c, el) <= 0.2);
    if (!cands.length) { skipped.push(`${o.flow}/${o.id} (말풍선이 요소를 덮지 않고 놓일 자리가 없음)`); continue; }
    const inks = await inkAt(o.src, cands.map((c) => [c.x, c.y]));
    const under = await inkIn(o.src, cands.map(bubbleAt));
    // 점수: 핀 밑 글자 + 말풍선 밑 글자(절반 무게) + 거리(멀수록 무엇을 가리키는지 흐려진다)
    const scored = cands.map((c, i) => ({ ...c, ink: inks[i], under: under[i], score: inks[i] + under[i] * 0.5 + c.m * 0.03 }));
    const ok = scored.filter((c) => c.ink < min && c.ink < o.ink - 0.05).sort((a, b) => a.score - b.score);
    const best = ok[0];
    if (!best) { skipped.push(`${o.flow}/${o.id} (둘레에 빈자리가 없음, 가장 나은 곳 ${Math.round(Math.min(...inks) * 100)}%)`); continue; }
    st.at = [at[0], best.edge, best.dx, best.dy];
    st.dir = best.dir;
    moved.push(`${o.flow}/${o.id} ${Math.round(o.ink * 100)}% → ${Math.round(best.ink * 100)}% (요소 ${SIDE_NAME[best.edge]}, 말풍선 ${best.dir})  ${o.label}`);
  }
  if (moved.length) {
    writeFileSync(cfgP, JSON.stringify(cfg, null, 2) + '\n');
    build(sc.dir);
    sc = loadShowcase(dirArg);
  }
  say(`고치기: 옮긴 핀 ${moved.length}개, 건너뛴 단계 ${skipped.length}개`);
  moved.forEach((m) => say('  ↦', m));
  skipped.forEach((m) => say('  ·', m));
  return moved;
};

let out = await scan();
if (fix) {
  const moved = await tryFix(out.filter((o) => o.ink >= min));
  if (moved.length) out = await scan();
}
await b.close(); srv.server.close();
mkdirSync(join(sc.work, 'check'), { recursive: true });
writeFileSync(join(sc.work, 'check', 'pinscan.json'), JSON.stringify(out.map(({ src, ...o }) => o), null, 2));
const hit = out.filter((o) => o.ink >= min);
say(`핀 ${out.length}개 중 글자·아이콘 위에 얹힌 것으로 보이는 것 ${hit.length}개 (기준: 핀 자리의 ${Math.round(min * 100)}% 이상이 바탕과 다른 색)`);
hit.forEach((o) => say(`  · ${o.flow}/${o.id} ${Math.round(o.ink * 100)}%${o.press ? ' (누를 곳)' : ''}  ${o.label}`));
say(fix ? '옮긴 단계는 shots 로 찍어 눈으로 본다. 누를 곳 단계의 핀은 버튼 가장자리에 걸칠 수 있다' : '누를 곳 단계의 핀은 버튼 가장자리에 걸칠 수 있다. 걸린 단계는 shots 로 찍어 눈으로 본다(--fix 로 빈자리를 찾아 옮길 수 있다)');
