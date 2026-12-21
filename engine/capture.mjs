// 찍기: showcase.json 의 sets 에 적힌 순서대로 제품을 조작하면서 정지 화면(선명하게), 화면이 넘어가는 영상, 요소 위치를 남긴다.
// 실행: node engine/capture.mjs <쇼케이스 폴더> [세트 이름 …]
// 결과: <폴더>/assets/<세트>/NN-이름.jpg, vNN-이름.mp4, meta.json(요소 위치 0~1 비율)
// 읽기 전용: 요청 잠금(GET 만)과 버튼 잠금(바꾸는 이름의 버튼은 누르지 않음)이 걸려 있다. 풀려면 그 단계에 allow: "사유" 를 적어야 하고, 보고에 남는다.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { forbidRe, hasFfmpeg, keepBlocked, loadShowcase, loc as locOf, login, makeReady, openBrowser, q, retime, say } from './lib.mjs';
import { scanNames } from './name-scan.mjs';
import { inOrder, installLoadingLog, keepFrames } from './clip-loading.mjs';
import { cursorInit, cursorOff, cursorOn } from './clip-cursor.mjs';

const [dirArg, ...only] = process.argv.slice(2);
const sc = loadShowcase(dirArg);
const { cfg } = sc;
const names = Object.keys(cfg.sets).filter((n) => !n.startsWith('_') && (!only.length || only.includes(n)));   // _ 로 시작하는 항목은 메모다
if (!names.length) throw new Error('찍을 세트가 없습니다. showcase.json 의 sets 를 확인하세요' + (only.length ? ` (요청: ${only.join(', ')})` : ''));
const ffmpeg = hasFfmpeg();
if (!ffmpeg) say('주의: ffmpeg 가 없어 영상은 건너뜁니다. 정지 화면과 위치만 남깁니다');

const s = await openBrowser(sc);
const { page, guard } = s;
const cdp = await s.ctx.newCDPSession(page);
const ready = makeReady(page, cfg);
// 영상을 찍는 동안 "불러오는 중" 구간을 재서, 그 구간의 프레임은 영상에서 뺀다(단계에 keepLoading: true 면 남긴다)
const loadLog = await installLoadingLog(page, cfg);
// 화면 녹화에는 마우스 커서가 찍히지 않는다. 영상을 찍는 동안에만 페이지에 커서 점과 누를 때 퍼지는 원을 그린다(showcase.json 의 clipCursor: false 면 끈다)
const showCursor = cfg.clipCursor !== false;
if (showCursor) { await page.addInitScript(cursorInit); await page.evaluate(cursorInit).catch(() => {}); }
const VW = cfg.browser.viewport.width, VH = cfg.browser.viewport.height;
const FORBID = forbidRe(cfg);
const NAV_FORBID = /로그아웃|탈퇴|삭제|제거|취소|log ?out|sign ?out|delete|remove|revoke|unsubscribe/i;
const settle = async (ms = 900) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(ms); };
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

let out, meta, vars, setName;
const metas = {}, held = {};   // held: 세트별로 막은 요청
const save = () => { for (const [n, m] of Object.entries(metas)) writeFileSync(join(sc.dir, 'assets', n, 'meta.json'), JSON.stringify(m, null, 2)); keepBlocked(sc, held); };
const L = (spec) => locOf(page, spec, vars, cfg);

const boxOf = async (l) => {
  const first = l.first();
  const b = await first.boundingBox({ timeout: 2500 }).catch(() => null);
  if (!b) return null;
  // 글자만의 자리(요소 상자는 줄 전체 폭일 수 있다). 점검에서 '말풍선이 설명 대상을 덮는가'를 볼 때 쓴다
  const tb = await first.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const c = r.getBoundingClientRect(); return c.width && c.height ? { x: c.x, y: c.y, w: c.width, h: c.height } : null; }).catch(() => null);
  const text = await first.innerText({ timeout: 1000 }).then((t) => t.replace(/\s+/g, ' ').trim().slice(0, 70)).catch(() => '');
  return { x: q((b.x + b.width / 2) / VW), y: q((b.y + b.height / 2) / VH), left: q(b.x / VW), right: q((b.x + b.width) / VW), top: q(b.y / VH), bottom: q((b.y + b.height) / VH), text, tight: tb ? { x: q(tb.x / VW), y: q(tb.y / VH), w: q(tb.w / VW), h: q(tb.h / VH) } : null };
};

const shot = async (st) => {
  if (!(await ready())) { say('  (데이터 대기 시간 초과:', st.name + ')'); meta.failed.push(`${st.name}: 로딩이 끝나지 않은 채로 찍혔을 수 있음`); }
  await page.mouse.move(1, 1);
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(out, `${st.name}.jpg`), type: 'jpeg', quality: 86 });
  const names = await page.evaluate(scanNames, cfg.sensitiveAllow || []);
  if (names.length) {
    const places = names.slice(0, 8).map(({ kind, x, y }) => `${kind} (${x}, ${y})`);
    meta.failed.push(`${st.name}: 이름 후보 ${names.length}곳 · ${places.join(', ')} · 왼쪽 위 기준 CSS px. mask 또는 maskCss로 가린 뒤 다시 찍으세요`);
  }
  const boxes = {};
  for (const [k, spec] of Object.entries(st.targets || {})) { try { boxes[k] = await boxOf(L(spec)); } catch (e) { boxes[k] = null; } }
  meta.shots[st.name] = boxes;
  meta.pages[st.name] = new URL(page.url()).pathname;
  // 민감 정보 점검용으로 그 순간 화면의 글자를 남긴다(공개 폴더가 아닌 작업 폴더에)
  const tdir = join(sc.work, 'text', setName); mkdirSync(tdir, { recursive: true });
  const text = await page.evaluate(() => document.body.innerText + '\n' + [...document.querySelectorAll('input,textarea')].map((i) => i.value).filter(Boolean).join('\n')).catch(() => '');
  writeFileSync(join(tdir, `${st.name}.txt`), text);
  const miss = Object.entries(boxes).filter(([, v]) => !v).map(([k]) => k);
  if (miss.length) meta.failed.push(`${st.name}: 위치를 못 읽은 요소 ${miss.join(', ')}`);
  say('shot', st.name, miss.length ? 'MISSING: ' + miss.join(',') : names.length ? '이름 확인 필요' : 'ok');
};

// 누르기 전에 확인한다: 무언가를 바꾸는 버튼이면 멈춘다
const guardClick = async (l, a) => {
  const info = await l.first().evaluate((e) => ({
    tag: e.tagName, type: e.getAttribute('type') || '', href: e.getAttribute('href') || '',
    text: [(e.innerText || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 60), e.getAttribute('aria-label') || '', e.getAttribute('title') || ''].filter(Boolean).join(' | '),
    inForm: !!e.closest('form'),
  }));
  const submit = (info.tag === 'BUTTON' || info.tag === 'INPUT') && info.type === 'submit' && info.inForm;
  // 같은 사이트 안의 주소로 가는 링크(메뉴 등)는 이동일 뿐이다. 이름에 '승인' 같은 말이 있어도 누른다(예: '반입 승인' 메뉴).
  // 단, 로그아웃·삭제처럼 주소로 가기만 해도 일이 벌어질 수 있는 이름은 링크여도 막는다
  const navLink = info.tag === 'A' && /^\/(?!\/)/.test(info.href);
  const bad = (navLink ? NAV_FORBID.test(info.text) : FORBID.test(info.text)) || submit;
  if (bad && !a.allow) throw new Error(`읽기 전용 잠금: '${info.text}' 는 누르지 않습니다. 화면을 열기만 하는 버튼이면 이 단계에 allow: "사유" 를 적으세요`);
  if (bad) meta.overrides.push({ text: info.text, reason: a.allow });
};
const glide = async (l) => {
  const b = await l.first().boundingBox();
  if (!b) throw new Error('요소가 화면에 없습니다');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.waitForTimeout(150);
};
// 일정한 곡선으로 직접 스크롤한다(브라우저 기본 스크롤은 영상에서 버벅인다).
// 요소를 주면 그 요소에서 가장 가까운 스크롤 상자를 찾는다. 요소 없이 top 만 주면 본문 상자를 쓴다
const scroll = async (a) => {
  const arg = { pad: a.pad ?? 120, top: a.top ?? 0, ms: a.ms ?? null, main: a.box || cfg.app.main };
  const run = (node, o) => new Promise((res) => {
    const el = o.useEl ? node : null;
    const scrollable = (b) => /(auto|scroll)/.test(getComputedStyle(b).overflowY) && b.scrollHeight > b.clientHeight + 4;
    let box = null;
    if (el && !o.forceMain) { box = el.parentElement; while (box && !scrollable(box)) box = box.parentElement; }
    if (!box) { const m = o.main && document.querySelector(o.main); box = m && scrollable(m) ? m : document.scrollingElement; }
    box.style.scrollBehavior = 'auto';
    const s0 = box.scrollTop;
    const base = box === document.scrollingElement ? 0 : box.getBoundingClientRect().top;
    const want = el ? s0 + el.getBoundingClientRect().top - base - o.pad : o.top;
    const d = Math.max(0, Math.min(want, box.scrollHeight - box.clientHeight)) - s0;
    if (Math.abs(d) < 2) return res();
    const dur = o.ms ?? Math.max(700, Math.min(1500, 500 + Math.abs(d) * 0.6)), t0 = performance.now();
    const f = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      box.scrollTop = s0 + d * e;
      if (k < 1) requestAnimationFrame(f); else res();
    };
    requestAnimationFrame(f);
  });
  if (a.at) await L(a.at).first().evaluate(run, { ...arg, useEl: true, forceMain: !!a.box });
  else await page.locator('body').evaluate(run, { ...arg, useEl: false });
  await page.waitForTimeout(250);
};

// 영상 안팎에서 쓰는 조작들
const act = async (a) => {
  if (a.do === 'open') {
    await page.goto(sc.base + a.path);
    await page.waitForSelector(cfg.app.ready, { timeout: 30000 });
    await settle(a.settle ?? 1800);
  } else if (a.do === 'click') {
    const l = L(a.at);
    if (a.optional && !(await l.count())) return;   // 있을 때만 누른다(열린 것을 닫을 때)
    if (a.reveal !== false) await l.first().scrollIntoViewIfNeeded().catch(() => {});
    await guardClick(l, a);
    await glide(l);
    const before = page.url();
    await l.first().click();
    if (a.waitUrl) await page.waitForURL(a.waitUrl.startsWith('re:') ? new RegExp(a.waitUrl.slice(3)) : a.waitUrl, { timeout: 20000 });
    else if (a.navigates) await page.waitForFunction((u) => location.href !== u, before, { timeout: 15000 }).catch(() => {});
    if (a.waitFor) await L(a.waitFor).first().waitFor({ timeout: 20000 });
    await settle(a.settle ?? 900);
  } else if (a.do === 'scroll') {
    await scroll(a);
  } else if (a.do === 'type') {
    // 글자를 넣는 것은 목록을 거르는 검색창에만 한다
    const l = L(a.at);
    const info = await l.first().evaluate((e) => ({ tag: e.tagName, type: (e.getAttribute('type') || 'text').toLowerCase(), hint: [e.getAttribute('placeholder'), e.getAttribute('aria-label'), e.getAttribute('name'), e.getAttribute('role')].filter(Boolean).join(' ') }));
    const searchy = info.type === 'search' || /검색|찾기|필터|search|filter|find|query/i.test(info.hint);
    if (!searchy && !a.allow) throw new Error(`읽기 전용 잠금: 검색창이 아닌 입력 칸('${info.hint}')에는 글자를 넣지 않습니다. 목록을 거르기만 하는 칸이면 allow: "사유" 를 적으세요`);
    if (!searchy) meta.overrides.push({ text: `입력: ${info.hint}`, reason: a.allow });
    await glide(l); await l.first().click(); await page.waitForTimeout(250);
    const text = a.text.replace(/\{(\w+)\}/g, (m, k) => { if (typeof vars[k] !== 'string') throw new Error(`적어 둔 글자가 없습니다: ${k} (먼저 grab 으로 읽으세요)`); return vars[k]; });
    await page.keyboard.type(text, { delay: a.delay ?? 115 });
    if (a.enter) { await page.waitForTimeout(350); await page.keyboard.press('Enter'); }
    await settle(a.settle ?? 1400);
  } else if (a.do === 'key') {
    if (!/^(Escape|Tab|ArrowDown|ArrowUp|ArrowLeft|ArrowRight)$/.test(a.key)) throw new Error('누를 수 있는 키는 Escape, Tab, 화살표뿐입니다');
    await page.keyboard.press(a.key); await page.waitForTimeout(a.settle ?? 300);
  } else if (a.do === 'wait') {
    if (a.for) await L(a.for).first().waitFor({ timeout: a.timeout ?? 20000 });
    if (a.ready) await ready(a.timeout ?? 45000);
    if (a.ms) await page.waitForTimeout(Math.min(a.ms, 10000));
  } else if (a.do === 'reveal') {
    // 메뉴가 길어 화면 밖에 있는 요소를 보이게 한다(스크롤만 한다)
    await L(a.at).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(a.settle ?? 300);
  } else if (a.do === 'check') {
    // 찍기 전에 화면을 확인한다. 조건에 안 맞으면 그 단계를 실패로 남기고 찍지 않는다
    const t = await L(a.at).first().innerText({ timeout: 5000 });
    if (a.notText && new RegExp(a.notText).test(t)) throw new Error(`확인 실패: ${a.why || `'${a.notText}' 가 화면에 있습니다`}`);
    if (a.hasText && !new RegExp(a.hasText).test(t)) throw new Error(`확인 실패: ${a.why || `'${a.hasText}' 가 화면에 없습니다`}`);
  } else if (a.do === 'grab') {
    // 목록에서 글자를 읽어 이름을 붙여 둔다. type 의 text 에서 {이름} 으로 쓴다(검색어를 화면에 실제로 있는 값으로 넣을 때)
    const rows = L(a.rows), n = await rows.count(), re = new RegExp(a.match, 'i');
    for (let k = 0; k < n; k++) {
      const i = (k + (a.from || 0)) % n;
      const t = (await (a.col ? rows.nth(i).locator(a.col).first() : rows.nth(i)).innerText().catch(() => '')).trim();
      const m = re.exec(t);
      if (m) { vars[a.as] = m[1] ?? m[0]; meta.notes[`grab:${a.as}`] = vars[a.as]; say('grab', a.as, '→', vars[a.as]); return; }
    }
    throw new Error(`조건에 맞는 글자가 없습니다: ${a.match}`);
  } else if (a.do === 'viewport') {
    await page.setViewportSize({ width: a.width, height: a.height });
  } else throw new Error('모르는 조작: ' + a.do);
};

// 화면 변화를 프레임으로 받아 영상으로 만든다. 누르는 자리는 커서 점과 원으로 보이고, 화면이 멈춰 있던 시간은 0.1초로 줄이고, 로딩 화면이던 프레임은 뺀다
const MAX_GAP = 0.1;
const clip = async (st) => {
  if (!ffmpeg) { for (const a of st.actions) await act(a); return; }
  const fdir = join(sc.work, 'frames', setName, st.name);
  rmSync(fdir, { recursive: true, force: true });
  mkdirSync(fdir, { recursive: true });
  const frames = [];
  const onFrame = async (f) => {
    const file = `f${String(frames.length).padStart(4, '0')}.jpg`;
    writeFileSync(join(fdir, file), Buffer.from(f.data, 'base64'));
    frames.push({ file, ts: f.metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  };
  await loadLog.start();
  if (showCursor) await cursorOn(page);
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: VW, maxHeight: VH + 18, everyNthFrame: 1 });
  await page.waitForTimeout(200);
  let err = null;
  try { for (const a of st.actions) await act(a); await ready(); } catch (e) { err = e; }   // 영상은 데이터가 다 뜬 화면에서 끝낸다(다음 정지 화면과 같아야 한다)
  await page.waitForTimeout(450);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  const spans = await loadLog.stop();
  if (showCursor) await cursorOff(page);
  if (err) throw err;
  const late = inOrder(frames);
  if (frames.length < 3) { say('clip', st.name, `SKIPPED (프레임 ${frames.length}개: 화면이 거의 바뀌지 않음)`); meta.notes[`clip:${st.name}`] = '화면 변화가 없어 영상을 만들지 않음'; return; }
  // 로딩 화면 빼기: 첫 프레임(누르기 전)과 마지막 프레임(다 뜬 뒤)은 남는다
  let loadingCut = 0;
  if (!st.keepLoading && spans.length) {
    const keep = keepFrames(frames, spans);
    loadingCut = frames.length - keep.length;
    const kept = keep.map((i) => frames[i]);
    frames.length = 0; frames.push(...kept);
  }
  let trimmed = 0;
  const raw = frames.map((f, i) => {
    const gap = i < frames.length - 1 ? frames[i + 1].ts - f.ts : 0.5;
    const d = i < frames.length - 1 ? Math.min(MAX_GAP, Math.max(0.016, gap)) : 0.5;
    trimmed += gap - d;
    return d;
  });
  // 글자를 치는 시연 영상은 그대로 두고, 화면이 넘어가는 영상은 3.2초를 넘지 않게 한다(st.max 로 바꿀 수 있다)
  const typing = st.actions.some((a) => a.do === 'type');
  const durs = retime(raw, st.max ?? (typing ? 9 : 3.2));
  const total = durs.reduce((a, b) => a + b, 0);
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${durs[i].toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`;
  writeFileSync(join(fdir, 'list.txt'), list);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt',
    '-vf', `fps=30,scale=${VW}:${VH}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow',
    '-g', '15', '-movflags', '+faststart', '-an', join(out, `${st.name}.mp4`)], { cwd: fdir });
  meta.clips[st.name] = { frames: frames.length, seconds: q(total), trimmedSeconds: q(trimmed), loadingFrames: loadingCut, ...(late ? { lateFrames: late } : {}) };
  say('clip', st.name, frames.length, 'frames', total.toFixed(1) + 's', `(멈춘 구간 ${trimmed.toFixed(1)}s 제거${loadingCut ? `, 로딩 화면 ${loadingCut}장 뺌` : ''}${total < raw.reduce((a, b) => a + b, 0) - 0.05 ? ', 기다린 구간 빨리 감음' : ''})`);
};

// 목록에서 행을 조건으로 고른다(위에서 몇 번째가 아니라). 고른 행은 다른 단계에서 { row: 이름 } 으로 쓴다
const pick = async (st) => {
  const rows = L(st.rows);
  const n = await rows.count();
  // where 를 여러 개 적으면 앞의 조건부터 맞는 행을 찾는다(까다로운 조건 → 느슨한 조건)
  for (const w of [].concat(st.where || {})) {
  const has = w.has ? new RegExp(w.has) : null, not = w.not ? new RegExp(w.not) : null;
  const cols = Object.entries(w.cols || {}).map(([i, p]) => [Number(i), new RegExp(p)]);
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i);
    const text = (await row.innerText()).replace(/\s+/g, ' ');
    if (has && !has.test(text)) continue;
    if (not && not.test(text)) continue;
    let ok = true;
    for (const [ci, re] of cols) { const t = await row.locator('td').nth(ci).innerText().catch(() => ''); if (!re.test(t.replace(/\s+/g, ' '))) { ok = false; break; } }
    if (!ok) continue;
    // 다시 찾을 수 있는 열쇠: 행 안 링크의 주소. 없으면 그 순간의 순번(목록이 바뀌면 틀어질 수 있다)
    let href = null;
    if (st.key) href = await row.locator(st.key).first().getAttribute('href').catch(() => null);
    const spec = st.rows;
    vars[st.as] = href
      ? (pg) => locOf(pg, spec, vars, cfg).filter({ has: pg.locator(`a[href="${href}"]`) }).first()
      : (pg) => locOf(pg, spec, vars, cfg).nth(i);
    meta.notes[`pick:${st.as}`] = text.slice(0, 160);
    say('pick', st.as, '→', text.slice(0, 90));
    return;
  }
  }
  throw new Error(`조건에 맞는 행이 없습니다 (${n}개 중): ${JSON.stringify(st.where)}`);
};

const runStep = async (st) => {
  if (st.do === 'shot') return shot(st);
  if (st.do === 'clip') return clip(st);
  if (st.do === 'pick') return pick(st);
  if (st.do === 'note') { meta.notes[st.key] = await L(st.at).first().innerText({ timeout: 3000 }).then((t) => t.replace(/\s+/g, ' ').trim().slice(0, 800)).catch(() => null); return; }
  return act(st);
};

let fatal = null;
try {
  const how = await login(sc, s);
  say('LOGIN', how === 'ok' ? 'OK' : how, '· 찍기 시작');
  for (const name of names) {
    setName = name; vars = {};
    out = join(sc.dir, 'assets', name);
    // 다시 찍을 때는 기존 결과를 지우지 않고 날짜 폴더로 복사해 둔다
    if (existsSync(join(out, 'meta.json'))) {
      const bk = join(sc.work, 'backup', `${name}-${stamp}`);
      // filter 를 빼지 않는다: 윈도의 Node 24 는 filter 없이 한글 경로의 폴더를 복사하면 오류 글도 없이 죽는다
      cpSync(out, bk, { recursive: true, filter: () => true });
      say('기존 결과 보존:', bk);
    }
    mkdirSync(out, { recursive: true });
    meta = metas[name] = { size: { width: VW, height: VH }, capturedAt: new Date().toISOString(), shots: {}, pages: {}, clips: {}, notes: {}, failed: [], overrides: [] };
    await page.setViewportSize({ width: VW, height: VH });
    const steps = cfg.sets[name].steps || [];
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i], label = st.name || st.as || `${i + 1}:${st.do}`;
      try { await runStep(st); } catch (e) {
        // 한 단계가 실패해도 나머지는 계속 찍고, 실패한 단계를 보고한다
        const msg = e.message.split('\n')[0];
        say('STEP FAILED', label, '-', msg);
        meta.failed.push(`${label}: ${msg}`);
        await page.screenshot({ path: join(sc.work, `error-${name}-${label.replace(/[^\w가-힣-]/g, '_')}.png`) }).catch(() => {});
        await page.keyboard.press('Escape').catch(() => {});
      }
      held[name] = [...new Set(guard.blocked)];
      save();
    }
    guard.blocked.length = 0;
  }
} catch (e) { fatal = e; }
save();
await s.browser.close();
if (fatal) { console.error('중단:', fatal.message); process.exit(1); }

let shots = 0, clips = 0; const failed = [], overrides = [], blocked = [];
for (const [n, m] of Object.entries(metas)) {
  shots += Object.keys(m.shots).length; clips += Object.keys(m.clips).length;
  failed.push(...m.failed.map((f) => `${n}/${f}`)); overrides.push(...m.overrides.map((o) => `${n}: '${o.text}' (${o.reason})`)); blocked.push(...(held[n] || []));
}
say(`DONE 정지 화면 ${shots} · 영상 ${clips} · 실패 ${failed.length}`);
failed.forEach((f) => say('  실패:', f));
if (overrides.length) { say('잠금을 풀고 누른 것(사유 포함):'); overrides.forEach((o) => say('  ·', o)); }
if (blocked.length) { say(`막은 요청 ${blocked.length}건(제품에 아무것도 보내지 않았다):`); [...new Set(blocked)].slice(0, 10).forEach((b) => say('  ·', b)); say('  화면이 비어 보이면 조회에 POST 를 쓰는 제품이다. readonly.allowPost 에 그 주소를 적는다'); }
process.exit(failed.length ? 2 : 0);
