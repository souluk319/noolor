// 색 뽑기: 제품 화면이 실제로 쓰는 색에서 강조색을 고르고, 화면 밝기에 맞춰 판 색을 정한다.
// 실행: node engine/theme.mjs <쇼케이스 폴더> [--apply [--accent]] [--path=/어느화면]
// 결과: <작업 폴더>/theme.json (후보 목록 포함). --apply 를 붙이면 판 색과 뽑은 제품 색(product: '제품 색' 배합이 쓴다)을 showcase.json 의 theme 에 적는다.
// 강조색은 기본 하늘색을 그대로 두고(판이 밝으면 같은 색을 보일 만큼 진하게), --accent 까지 붙였을 때만 제품 색으로 바꾼다
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULTS, loadShowcase, login, makeReady, openBrowser, readRaw, saveShowcase, say } from './lib.mjs';

const args = process.argv.slice(2);
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
const path = args.find((a) => a.startsWith('--path='))?.slice(7);
const s = await openBrowser(sc, { dpr: 1 });
let found;
try {
  await login(sc, s);
  if (path) { await s.page.goto(sc.base + path); await s.page.waitForSelector(sc.cfg.app.ready, { timeout: 30000 }); }
  await makeReady(s.page, sc.cfg)(20000);
  found = await s.page.evaluate(() => {
    const out = [];
    const add = (css, w, from) => { if (css && css !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(css)) out.push({ css, w, from }); };
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
    // 선택된 메뉴, 주요 버튼, 링크, 배지 순으로 무게를 준다
    for (const e of document.querySelectorAll('[aria-current], [aria-selected="true"], nav .active, nav [class*="active"], aside [class*="active"]')) if (vis(e)) { const c = getComputedStyle(e); add(c.color, 3, '선택된 메뉴'); add(c.backgroundColor, 2, '선택된 메뉴 바탕'); add(c.borderLeftColor, 1, '선택된 메뉴'); }
    for (const e of document.querySelectorAll('button, [role="button"], input[type="submit"], a[class*="btn"], a[class*="button"]')) if (vis(e)) { const c = getComputedStyle(e); add(c.backgroundColor, 3, '버튼 바탕'); add(c.color, 0.5, '버튼 글자'); }
    for (const e of [...document.querySelectorAll('a[href]')].slice(0, 200)) if (vis(e)) add(getComputedStyle(e).color, 1, '링크');
    for (const e of [...document.querySelectorAll('svg, [class*="badge"], [class*="chip"], [class*="logo"], h1, h2')].slice(0, 300)) if (vis(e)) { const c = getComputedStyle(e); add(c.color, 0.6, '아이콘·배지'); add(c.fill, 0.6, '아이콘'); }
    const root = getComputedStyle(document.documentElement);
    for (const n of [...root].filter((p) => /^--.*(primary|brand|accent|main|theme)/i.test(p))) add(root.getPropertyValue(n).trim(), 4, `변수 ${n}`);
    add(document.querySelector('meta[name="theme-color"]')?.content, 3, 'theme-color');
    const m = document.querySelector('main') || document.body;
    return { out, bg: [getComputedStyle(m).backgroundColor, getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).backgroundColor] };
  });
} finally { await s.browser.close(); }

const parse = (c) => {
  let m = /^#([0-9a-f]{3,8})$/i.exec(c || '');
  if (m) { let h = m[1]; if (h.length === 3) h = [...h].map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?/.exec(c || '');
  if (!m || (m[4] != null && Number(m[4]) < 0.5)) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};
const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; };
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// 채도가 있는 색만 남겨 색상(hue)이 가까운 것끼리 묶는다
const groups = [];
for (const o of found.out) {
  const rgb = parse(o.css); if (!rgb) continue;
  const [h, sat, l] = hsl(rgb);
  if (sat < 0.35 || l < 0.22 || l > 0.72) continue;
  let g = groups.find((x) => Math.min(Math.abs(x.h - h), 360 - Math.abs(x.h - h)) < 14);
  if (!g) groups.push(g = { h, w: 0, best: null, from: new Set() });
  g.w += o.w; g.from.add(o.from);
  if (!g.best || o.w > g.best.w) g.best = { rgb, w: o.w };
}
groups.sort((a, b) => b.w - a.w);
const candidates = groups.slice(0, 8).map((g) => ({ hex: hex(g.best.rgb), weight: Math.round(g.w * 10) / 10, from: [...g.from].slice(0, 3).join(', ') }));
const bg = found.bg.map(parse).find(Boolean) || [255, 255, 255];
const light = lum(bg) > 0.4;
const surface = light ? '#16181d' : '#ffffff';
let accent = candidates[0]?.hex || sc.cfg.theme.accent; // 제품 색으로 쓸 강조색
const note = [];
if (!candidates.length) note.push('화면에서 채도가 있는 색을 찾지 못해 기본 강조색을 그대로 둡니다. 사람이 정해야 합니다');
// 강조색이 판 색 위에서 보여야 한다(핀·진행 표시). 대비가 낮으면 밝기를 조금씩 옮긴다
const visible = (c) => { let rgb = parse(c); for (let i = 0; i < 12 && contrast(rgb, parse(surface)) < 3; i++) rgb = rgb.map((v) => (light ? Math.min(255, v + (255 - v) * 0.12) : v * 0.88)); return hex(rgb); };
if (visible(accent) !== accent) { note.push(`제품 색 ${accent} 는 판 색 위에서 잘 안 보여 ${visible(accent)} 로 밝기를 맞췄습니다`); accent = visible(accent); }
const result = { accent, surface, highlight: accent, productBackground: hex(bg), productIsLight: light, candidates, note };
writeFileSync(join(sc.work, 'theme.json'), JSON.stringify(result, null, 2));
say(`강조색 ${accent} · 판 색 ${surface} (제품 화면 바탕 ${hex(bg)}, ${light ? '밝음' : '어두움'})`);
candidates.forEach((c, i) => say(`  후보 ${i + 1}: ${c.hex}  무게 ${c.weight}  (${c.from})`));
note.forEach((n) => say('  ·', n));
// --apply: 고른 색 배합(palette·custom)은 남긴다. 후보를 못 찾았으면 제품 색도 적지 않는다
if (args.includes('--apply')) {
  const raw = readRaw(sc), own = args.includes('--accent');
  const kept = { ...sc.cfg.theme, ...raw.theme };
  if (kept.accent === DEFAULTS.theme.accent) kept.accent = kept.highlight = visible(kept.accent);
  raw.theme = { ...kept, surface, ...(candidates.length ? { product: accent } : {}), ...(own ? { accent, highlight: accent } : {}) };
  saveShowcase(sc, raw);
  say(`showcase.json 에 적었습니다(강조색은 ${own ? '제품 색으로 바꿈' : `${raw.theme.accent} 그대로. 제품 색으로 바꾸려면 --accent`}). 다시 엮으면 반영됩니다`);
} else say('적용하려면 --apply. 다른 후보를 쓰려면 showcase.json 의 theme.accent 를 그 값으로 바꾸거나 에디터에서 고릅니다');
