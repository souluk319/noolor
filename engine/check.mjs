// 점검: 쇼케이스를 여러 브라우저·화면 크기에서 실제로 열어 모든 단계를 확인한다. 서버는 이 도구가 잠깐 띄웠다 내린다.
// 실행: node engine/check.mjs <쇼케이스 폴더> [--quick] [--timeline] [--page=index.html]
//   --quick     크롬 큰 화면 하나만
//   --timeline  진행 표시의 모든 칸을 실제로 눌러 본다(오래 걸린다)
// 결과: 콘솔 요약 + <작업 폴더>/check/report.json + 화면 사진
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSensitive, hasFfmpeg, loadShowcase, say } from './lib.mjs';
import { startServer } from './serve.mjs';
import { checkNext } from './check-next.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
const pageName = ([...flags].find((f) => f.startsWith('--page=')) || '--page=index.html').slice(7);
const outDir = join(sc.work, 'check');
mkdirSync(outDir, { recursive: true });
const { chromium, firefox, webkit, devices } = await import('playwright');

const all = [
  { name: 'chromium-desktop', type: chromium, ctx: { viewport: { width: 1440, height: 900 } } },
  { name: 'chromium-tablet', type: chromium, ctx: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
  { name: 'chromium-mobile', type: chromium, phone: true, ctx: { ...devices['Pixel 7'] } },
  { name: 'firefox-desktop', type: firefox, ctx: { viewport: { width: 1440, height: 900 } } },
  { name: 'webkit-desktop', type: webkit, ctx: { viewport: { width: 1440, height: 900 } } },
  { name: 'webkit-iphone', type: webkit, phone: true, ctx: { ...devices['iPhone 14'] } },
];
const targets = flags.has('--quick') ? all.slice(0, 1) : all;

// 브라우저 안에서 도는 점검: 모든 재생기의 모든 단계를 열어 본다. geo 가 참이면 핀·말풍선·설명 대상의 겹침도 잰다
const inPage = async (geo) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { flows: {}, bad: [], images: 0, videos: 0, steps: 0 };
  const st = document.createElement('style');
  st.textContent = '.ipd-canvas,.ipd-hotspots{transition:none!important}';
  document.head.append(st);
  const players = [...document.querySelectorAll('.ipd-player')];
  const tabs = [...document.querySelectorAll('.ipd-tab')];
  const cut = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  for (let i = 0; i < players.length; i++) {
    const el = players[i], p = el.__ipd;
    if (!p) { out.bad.push(`재생기 ${i} 가 뜨지 않음`); continue; }
    if (tabs[i]) { tabs[i].click(); await sleep(60); }
    const id = p.flow.id;
    out.flows[id] = { steps: p.steps.size, image: 0, video: 0, chapter: 0 };
    for (const s of p.steps.values()) {
      out.steps++;
      out.flows[id][s.type]++;
      const ts = [...(s.paths || []).map((x) => x.target), ...(s.hotspots || []).map((x) => x.target).filter(Boolean)];
      ts.forEach((t) => { if (!p.steps.has(t)) out.bad.push(`${id}/${s.id} → 없는 단계 ${t}`); });
      if (s.type === 'chapter' && !(s.paths || []).length) out.bad.push(`${id}/${s.id} 막다른 화면(나갈 버튼 없음)`);
      if (s.type === 'video') {
        out.videos++;
        const r = await fetch(new URL(s.src, location.href), { method: 'HEAD' }).catch(() => null);
        if (!r || !r.ok) out.bad.push(`${id}/${s.id} 영상 없음 ${s.src}`);
      }
      if (s.type === 'image') {
        out.images++;
        p.go(s.id, false);
        await sleep(45);
        const d = p.design, r = (p.screen || el).getBoundingClientRect();
        if (d) {
          const ring = el.querySelector('.ipd-ring')?.getBoundingClientRect();
          if (!ring || !cut(ring, r)) out.bad.push(`${id}/${s.id} 볼 곳 표시가 화면 밖`);
          const one = el.querySelector('.ipd-canvas').getBoundingClientRect().width / (s.size?.width || 1568);
          if (p.narrow && one < 0.6) out.bad.push(`${id}/${s.id} 모바일에서 제품 글자가 작음 (원래의 ${one.toFixed(2)}배)`);
          if (d.guide !== 'bubble') {
            const n = el.querySelector('.ipd-next').getBoundingClientRect(), say = el.querySelector('.ipd-say');
            if (!n.width || (!say.textContent && s.hotspots?.[0]?.label)) out.bad.push(`${id}/${s.id} 아래 줄에 설명이나 다음 버튼이 없음`);
            continue;
          }
        }
        const c = el.querySelector('.ipd-callout');
        if (!c) { out.bad.push(`${id}/${s.id} 말풍선 없음`); continue; }
        const cr = c.getBoundingClientRect();
        if (cr.left < r.left + 1 || cr.right > r.right - 1 || cr.top < r.top + 1 || cr.bottom > r.bottom - 1) {
          out.bad.push(`${id}/${s.id} 말풍선이 화면 밖 [왼 ${Math.round(cr.left - r.left)}, 위 ${Math.round(cr.top - r.top)}, 오른 ${Math.round(r.right - cr.right)}, 아래 ${Math.round(r.bottom - cr.bottom)}]`);
        }
        const tl = el.querySelector('.ipd-bar.tl')?.getBoundingClientRect();
        if (tl && !(cr.right < tl.left || cr.left > tl.right || cr.bottom < tl.top || cr.top > tl.bottom)) out.bad.push(`${id}/${s.id} 말풍선이 왼쪽 위 조작 버튼과 겹침`);
        if (d && s.hotspots[0].ref) {
          // 볼 곳 테두리 가운데 화면에 보이는 부분을 말풍선이 얼마나 덮는가
          const k = el.querySelector('.ipd-ring').getBoundingClientRect(), seen = cut(k, r), over = cut(cr, { left: Math.max(k.left, r.left), right: Math.min(k.right, r.right), top: Math.max(k.top, r.top), bottom: Math.min(k.bottom, r.bottom) });
          if (seen > 0 && over / seen > 0.4) out.bad.push(`${id}/${s.id} 말풍선이 설명하는 요소를 덮음 (${Math.round(over / seen * 100)}%)`);
        }
        const dot = el.querySelector('.ipd-hs-dot');
        if (dot) {
          const d = dot.getBoundingClientRect();
          const cx = d.left + d.width / 2, cy = d.top + d.height / 2;
          if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) out.bad.push(`${id}/${s.id} 핀이 화면 밖`);
          const h = s.hotspots[0];
          if (geo && h.ref) {
            // 설명하는 요소의 화면 위 자리: 핀 층(확대가 적용된 층)의 크기에 0~1 좌표를 곱한다
            const L = el.querySelector('.ipd-hotspots').getBoundingClientRect();
            const ref = { left: L.left + h.ref.x * L.width, top: L.top + h.ref.y * L.height, right: L.left + (h.ref.x + h.ref.w) * L.width, bottom: L.top + (h.ref.y + h.ref.h) * L.height };
            const area = (ref.right - ref.left) * (ref.bottom - ref.top);
            if (area > 0) {
              const covered = cut(cr, ref) / area;
              if (covered > 0.2) out.bad.push(`${id}/${s.id} 말풍선이 설명하는 요소를 덮음 (${Math.round(covered * 100)}%)`);
              // 핀 가운데의 색 점(지름의 절반쯤)이 요소 글자 위에 얹혔는가. 넓은 요소의 가장자리에 걸친 것은 괜찮다
              const core = { left: cx - d.width * 0.22, right: cx + d.width * 0.22, top: cy - d.height * 0.22, bottom: cy + d.height * 0.22 };
              const on = cut(core, ref) / ((core.right - core.left) * (core.bottom - core.top));
              // 한 줄짜리 글자·작은 버튼일 때만 본다. 표의 칸이나 카드처럼 큰 요소는 안에 빈 자리가 있어 겹쳐도 글자를 가린다고 할 수 없다
              const oneLine = (ref.bottom - ref.top) < r.height * 0.05, small = (ref.right - ref.left) < r.width * 0.05;
              if (on > 0.6 && (small || (oneLine && h.style !== 'pulsating'))) out.bad.push(`${id}/${s.id} 핀이 그 요소의 글자를 가림${small ? ' (작은 요소 한가운데)' : ''}`);
            }
          }
        }
      }
    }
    p.history = [];
    p.go(p.flow.startStepId || 'main', false);
  }
  st.remove();
  if (tabs[0]) tabs[0].click();
  await sleep(300);
  out.brokenImages = [...document.images].filter((im) => im.complete && !im.naturalWidth).map((im) => im.src.split('/').slice(-2).join('/'));
  out.overflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  return out;
};

const srv = await startServer(sc.dir, 0);
const url = `${srv.url}/${pageName}`;
const report = { url: pageName, at: new Date().toISOString(), browsers: {}, files: {}, notChecked: [] };
let problems = 0;

for (const t of targets) {
  let browser;
  try { browser = await t.type.launch(); } catch (e) {
    report.browsers[t.name] = { skipped: '브라우저가 설치돼 있지 않음' };
    report.notChecked.push(`${t.name}: 브라우저 미설치(npx playwright install 로 설치)`);
    say(`- ${t.name}: 건너뜀 (설치 안 됨)`);
    continue;
  }
  const r = { errors: [] };
  try {
    const ctx = await browser.newContext(t.ctx);
    const open = async (p) => {
      // 컴퓨터가 바쁠 때 첫 열기가 늦는 일이 있어 한 번은 다시 연다
      await p.goto(url, { waitUntil: 'networkidle' }).catch(() => p.goto(url, { waitUntil: 'load', timeout: 60000 }));
      await p.waitForFunction(() => { const ps = [...document.querySelectorAll('.ipd-player')]; return ps.length && ps.every((e) => e.__ipd && e.__ipd.current); }, null, { timeout: 15000 });
    };
    const page = await ctx.newPage();
    page.on('pageerror', (e) => r.errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') r.errors.push('console: ' + m.text().slice(0, 160)); });
    await open(page);
    Object.assign(r, await page.evaluate(inPage, t.name === 'chromium-desktop'));

    // 휴대폰: 모든 정지 화면에서 '다음' 버튼의 가운데를 실제로 눌러, 가려지지 않았고 맞는 단계로 가는지 본다.
    // 첫 버튼부터 가려지면 아래 재생 점검이 멈추므로 먼저, 새 탭에서 한다(아래 점검의 상태를 바꾸지 않게)
    if (t.phone) {
      const tab = await ctx.newPage();
      await open(tab);
      r.next = await checkNext(tab);
      await tab.close();
    }

    // 실제로 눌러서 한 구간을 재생한다: 챕터 고르기 → 시작 → 말풍선 → 영상이 끝나고 다음으로
    const player = page.locator('.ipd-player').first();
    await player.scrollIntoViewIfNeeded();
    const p0 = () => page.evaluate(() => document.querySelector('.ipd-player').__ipd.current.id);
    await player.locator('.ipd-chapter button').first().click();
    await page.waitForTimeout(500);
    await player.locator('.ipd-chapter button').first().click();
    await page.waitForTimeout(700);
    const atImage = await p0();
    await player.locator('.ipd-callout button').or(page.locator('[data-guide=line] .ipd-next, [data-guide=mini] .ipd-next')).first().click();
    await page.waitForTimeout(300);
    const atNext = await p0();
    const isVideo = await page.evaluate(() => document.querySelector('.ipd-player').__ipd.current.type === 'video');
    if (isVideo) {
      const t0 = Date.now();
      await page.waitForFunction((id) => document.querySelector('.ipd-player').__ipd.current.id !== id, atNext, { timeout: 20000 }).catch(() => {});
      r.playthrough = { atImage, atVideo: atNext, after: await p0(), videoMs: Date.now() - t0 };
      if (r.playthrough.after === atNext) r.errors.push('영상이 끝나고 다음 단계로 넘어가지 않음');
    } else {
      r.playthrough = { atImage, after: atNext };
      if (atNext === atImage) r.errors.push('말풍선을 눌러도 다음 단계로 넘어가지 않음');
    }
    await page.screenshot({ path: join(outDir, `${t.name}.png`) });

    // 키보드: → 다음, ← 이전
    await player.focus().catch(() => {});
    const before = await p0();
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
    const afterRight = await p0();
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(250);
    r.keyboard = { before, afterRight, afterLeft: await p0() };
    await ctx.close();
  } catch (e) {
    r.errors.push('점검 중단: ' + e.message.split('\n')[0]);
  }
  await browser.close();
  report.browsers[t.name] = r;
  const n = (r.bad || []).length + r.errors.length + (r.brokenImages || []).length + ((r.overflowX || 0) > 0 ? 1 : 0) + (r.next?.bad.length || 0);
  problems += n;
  say(`${n ? '✘' : '✔'} ${t.name}: 단계 ${r.steps ?? '-'} (정지 ${r.images ?? '-'}, 영상 ${r.videos ?? '-'}) · 문제 ${(r.bad || []).length} · 오류 ${r.errors.length} · 깨진 그림 ${(r.brokenImages || []).length} · 가로 넘침 ${r.overflowX ?? '-'}px · 영상 진행 ${r.playthrough?.videoMs != null ? r.playthrough.videoMs + 'ms' : '-'}${r.next ? ` · '다음' 버튼 ${r.next.clicks}회 누름, 문제 ${r.next.bad.length}` : ''}`);
  for (const b of (r.bad || []).slice(0, 15)) say('    ·', b);
  for (const b of (r.next?.bad || []).slice(0, 15)) say('    ·', b);
  for (const b of r.errors.slice(0, 6)) say('    !', b);
}

if (flags.has('--quick')) report.notChecked.push("휴대폰에서 '다음' 버튼을 실제로 눌러 보기(--quick 은 크롬 큰 화면만 본다)");

// 페이지에 없는 주제: 점검은 페이지에 있는 재생기만 열므로, showcase.json 의 주제가 빠지면 그 주제는 통째로 확인되지 않는다
const ranFlows = Object.values(report.browsers).find((b) => b.flows)?.flows;
if (ranFlows) {
  const missing = sc.cfg.flows.map((f) => f.id).filter((id) => !ranFlows[id]);
  report.missingFlows = missing;
  if (missing.length && pageName === 'index.html') {
    problems += missing.length;
    say(`✘ 페이지에 없는 주제: ${missing.join(', ')} (점검하지 못함. 다시 엮으면 미리보기 페이지에 탭이 생긴다. 사람이 고친 페이지면 탭을 직접 넣는다)`);
  } else if (missing.length) report.notChecked.push(`${pageName} 에 없는 주제 ${missing.join(', ')} 는 점검하지 못함(이 페이지에 일부 주제만 넣었다면 괜찮다)`);
  else say(`✔ 주제: ${sc.cfg.flows.length}개 모두 페이지에서 열었다`);
}

// 진행 표시의 칸: k번째 칸을 누르면 k번째 단계로 가는가(실제 마우스로)
if (flags.has('--timeline')) {
  const b = await chromium.launch(); let bad = 0, clicks = 0, skipped = 0;
  for (const f of sc.cfg.flows) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(`${srv.url}/embed.html?flow=${f.id}`, { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#p').__ipd);
    await p.addStyleTag({ content: '.ipd-canvas,.ipd-hotspots{transition:none!important}' });
    const runs = await p.evaluate(() => { const x = document.querySelector('#p').__ipd; const seen = new Set(), out = []; for (const v of x.pos.values()) if (!seen.has(v.run)) { seen.add(v.run); out.push(v.run); } return out; });
    const r = await p.evaluate(() => { const x = document.querySelector('#p'), b = (x.__ipd.screen || x).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
    for (const run of runs) {
      for (const startAt of [...new Set([0, Math.floor(run.length / 2), run.length - 1])]) {
        for (let k = 0; k < run.length; k++) {
          await p.evaluate((id) => document.querySelector('#p').__ipd.go(id), run[startAt]);
          await p.mouse.move(r.x + r.width / 2, r.y + r.height - 30); await p.waitForTimeout(380);
          const segs = p.locator('.ipd-tl-seg');
          const n = await segs.count();
          if (n !== run.length) { bad++; say(`    · ${f.id} ${run[startAt]}: 칸 ${n}개 / 단계 ${run.length}개`); break; }
          const box = await segs.nth(k).boundingBox();
          if (!box) { skipped++; continue; }   // 시연 영상 단계에서는 막대가 재생 막대로 바뀐다
          if (k === startAt) continue;
          await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); clicks++;
          await p.waitForTimeout(60);
          const got = await p.evaluate(() => document.querySelector('#p').__ipd.current.id);
          if (got !== run[k]) { bad++; say(`    · ${f.id} ${run[startAt]} 에서 ${k + 1}번째 칸 → ${got} (기대 ${run[k]})`); }
        }
      }
    }
    await p.close();
  }
  await b.close();
  report.timeline = { bad, clicks, skipped };
  problems += bad;
  say(`${bad ? '✘' : '✔'} 진행 표시 칸: 문제 ${bad} · 누른 횟수 ${clicks} · 시연 영상 단계라 건너뜀 ${skipped}`);
} else report.notChecked.push('진행 표시의 칸을 하나씩 눌러 보기(--timeline 으로 켠다)');
srv.server.close();

// ── 파일로 확인하는 것
const flowsOf = () => sc.cfg.flows.map((f) => JSON.parse(readFileSync(join(sc.dir, 'flows', `${f.id}.json`), 'utf8')));
// 1) 영상의 마지막 장면과 다음 정지 화면이 같은가(다르면 영상이 끝날 때 화면이 튄다)
const jumps = [], longClips = [];
if (hasFfmpeg()) {
  for (const flow of flowsOf()) {
    flow.steps.forEach((s, i) => {
      if (s.type !== 'video') return;
      const next = flow.steps[i + 1];
      const vid = join(sc.dir, s.src);
      const dur = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', vid], { encoding: 'utf8' }).stdout) || 0;
      if (!s.play && dur > 5) longClips.push(`${flow.id}/${s.id} 전환 영상이 ${dur.toFixed(1)}초 (${s.src})`);
      if (!next || next.type !== 'image') return;
      const o = spawnSync('ffmpeg', ['-hide_banner', '-sseof', '-0.2', '-i', vid, '-i', join(sc.dir, next.src), '-update', '1',
        '-lavfi', '[0:v]scale=392:196,format=gray[a];[1:v]scale=392:196,format=gray[b];[a][b]psnr', '-f', 'null', '-'], { encoding: 'utf8' });
      const m = /average:([\d.]+|inf)/.exec(o.stderr || '');
      const db = m ? (m[1] === 'inf' ? 99 : Number(m[1])) : null;
      (report.files.psnr ??= {})[`${flow.id}/${s.id}`] = db;
      if (db == null) report.notChecked.push(`${flow.id}/${s.id}: 영상 끝 장면을 비교하지 못함`);
      else if (db < 30) jumps.push(`${flow.id}/${s.id} → ${next.id}: 영상 끝 장면과 다음 화면이 다름 (닮은 정도 ${db.toFixed(1)}dB, 30 미만)`);
    });
  }
} else report.notChecked.push('영상 끝 장면과 다음 화면 비교(ffmpeg 없음)');
report.files.jumps = jumps; report.files.longClips = longClips;
problems += jumps.length;
say(`${jumps.length ? '✘' : '✔'} 영상 끝 장면 = 다음 화면: 다른 곳 ${jumps.length}`);
jumps.forEach((j) => say('    ·', j));
longClips.forEach((j) => say('    (참고)', j));

// 2) 민감 정보: 찍을 때 남긴 화면 글자와 말풍선 문구에서 이메일·내부 IP·키 꼴, 적어 둔 금지어를 찾는다
const sens = [], noText = new Set();
const usedShots = new Set();
for (const flow of flowsOf()) for (const s of flow.steps) {
  const src = s.src || s.background;
  const m = src && /^assets\/([^/]+)\/([^/]+)\.jpg$/.exec(src);
  if (m) usedShots.add(`${m[1]}/${m[2]}`);
  const texts = [s.title, s.subtitle, ...(s.hotspots || []).map((h) => h.label)].filter(Boolean).join('\n');
  for (const h of findSensitive(texts, sc.cfg.sensitive, sc.cfg.sensitiveAllow || [])) sens.push(`${flow.id}/${s.id} 문구: ${h.kind} "${h.v}"`);
}
for (const key of usedShots) {
  const [set, shot] = key.split('/');
  const p = join(sc.work, 'text', set, `${shot}.txt`);
  if (!existsSync(p)) { noText.add(set); continue; }
  for (const h of findSensitive(readFileSync(p, 'utf8'), sc.cfg.sensitive, sc.cfg.sensitiveAllow || [])) sens.push(`${key} 화면: ${h.kind} "${h.v}"`);
}
if (noText.size) report.notChecked.push(`민감 정보: ${[...noText].join(', ')} 세트는 찍을 때 화면 글자를 남기지 않아 확인하지 못함(이 도구로 다시 찍으면 확인된다)`);
report.notChecked.push('민감 정보: 그림 속 글자(사진·로고 안)는 읽지 못한다. 사람 이름·고객사 이름은 showcase.json 의 sensitive 에 적어 둔 것만 찾는다');
// 영상은 정지 화면 사이를 지나가며 다른 목록·메뉴를 잠깐 보여 줄 수 있는데, 그 글자는 남기지 않아 읽지 못한다
const usedClips = new Set(flowsOf().flatMap((f) => f.steps.filter((s) => s.type === 'video').map((s) => s.src)));
if (usedClips.size) report.notChecked.push(`민감 정보: 영상 ${usedClips.size}개 속 화면은 글자를 읽지 않았다(앞뒤 정지 화면만 확인). 영상은 사람이 장면을 넘겨 보며 확인한다`);
report.files.sensitive = sens;
problems += sens.length;
say(`${sens.length ? '✘' : '✔'} 민감 정보처럼 생긴 글자: ${sens.length}건 (확인한 화면 ${usedShots.size - [...usedShots].filter((k) => noText.has(k.split('/')[0])).length}/${usedShots.size}${usedClips.size ? ` · 영상 ${usedClips.size}개는 확인하지 않음` : ''})`);
sens.slice(0, 15).forEach((j) => say('    ·', j));

report.problems = problems;
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
say(problems ? `\n문제 ${problems}건. 고치고 다시 돌린다.` : '\n문제 0건.');
if (report.notChecked.length) { say('확인하지 않은 것:'); report.notChecked.forEach((n) => say('  ·', n)); }
say('기록:', join(outDir, 'report.json'));
process.exit(problems ? 2 : 0);
