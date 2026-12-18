// 한 번에 만들기: 둘러보기부터 검토까지 이어서 돈다. 사람은 주소와 계정만 준비한다.
// 실행: node engine/auto.mjs <쇼케이스 폴더> [--from=explore|scenes|write|capture] [--focus=화면,…] [--rounds=4]
// 결과: 재생 파일과 <작업 폴더>/auto.json   끝 번호: 0 남은 것 없음 · 2 사람이 볼 것이 남음 · 1 실패
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShowcase, say } from './lib.mjs';
import { fillPlan, lookPlan, pickFocus, sweepNames, writePlan } from './write.mjs';
import { usageSummary } from './ai-api.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), STEPS = ['explore', 'scenes', 'write', 'capture'];
const flatten = (e) => e.message.split('\n').slice(0, 2).join(' ').slice(0, 200);
const NET = /Timeout \d+ms exceeded|net::ERR_|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up/;
const runTool = (dir) => (tool, ...args) => new Promise((done) => {
  const c = spawn(process.execPath, [join(HERE, `${tool}.mjs`), dir, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let text = ''; for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { text += d; }); c.on('close', (code) => done({ code, text }));
});

// run·ai 를 바꿔 끼워 순서만 시험할 수 있다
export const auto = async (dirArg, { from = 'explore', focus = null, rounds = 4, run = runTool(dirArg), ai = { pickFocus, writePlan, fillPlan, lookPlan, sweepNames }, log = say, wait = (s) => new Promise((r) => { setTimeout(r, s * 1000); }) } = {}) => {
  const sc = loadShowcase(dirArg), at = STEPS.indexOf(from), t0 = Date.now(), left = [], history = [], renamed = [];
  if (at < 0) throw new Error(`from 은 ${STEPS.join(', ')} 가운데 하나다`);
  const note = (t) => { history.push(t); log(`[${Math.round((Date.now() - t0) / 1000)}초] ${t}`); };
  // 제품 서버가 잠깐 응답하지 않으면(시간 초과, 연결 끊김) 기다렸다 두 번까지 다시 한다
  const must = async (tool, ...a) => { let r = await run(tool, ...a);
    for (let k = 0; k < 2 && r.code !== 0 && r.code !== 2 && NET.test(r.text); k++) { note(`제품 서버가 응답하지 않아 ${60 * (k + 1)}초 뒤 다시 한다`); await wait(60 * (k + 1)); r = await run(tool, ...a); } if (r.code !== 0 && r.code !== 2) throw new Error(`${tool} 에서 멈췄다: ${r.text.trim().split('\n').slice(-4).join(' ').slice(0, 400)}`); return r; };
  if (at <= 0) { note('제품을 둘러본다'); await must('explore'); }
  if (at <= 1) {
    const f = focus?.length ? focus : await ai.pickFocus(dirArg); note(`중심 화면: ${f.join(', ')}. 장면을 찾는다`);
    await must('scenes', `--focus=${f.join(',')}`);
  }
  if (at <= 2) { note(`이야기를 고르고 문구를 쓴다`); note(`챕터: ${(await ai.writePlan(dirArg)).chapters.join(', ')}`); }
  await must('draft'); if (at <= 2) await must('theme', '--apply');
  let sets = [], ok = false, review = null, looks = 0, seen = [], stale = false, dropped = 0, fails = 0, waited = 0, sweeps = 0, unnamed = [];
  // 실패만 센다. 가릴 것을 더했거나 문구를 고쳐 다시 찍는 것은 실패가 아니다. 어떤 경우에도 스무 바퀴를 넘지 않는다
  for (let i = 1; i <= 20 && !ok; i++) {
    note(`찍는다${sets.length ? ` (${sets.join(', ')} 만)` : ''}`); await must('capture', ...sets);
    await must('review', '--apply'); review = JSON.parse(readFileSync(join(sc.work, 'review', 'review.json'), 'utf8'));
    review.fixed.forEach((x) => note(`고침: ${x}`));
    sets = review.recapture;
    const stuck = review.chapters.filter((c) => c.stop);
    if (sets.length || stuck.length) {
      if (review.todo.length) fails++;
      const over = fails >= rounds || stuck.length > 0 || i === 20;
      // 제품이 잠시 바쁜 것(동기화, 느린 조회)일 수 있다. 연달아 찍지 않고 점점 길게 기다린다. 가릴 것만 바뀐 경우는 기다리지 않는다
      if (review.todo.length && !over) { const s = [30, 120, 240][Math.min(fails, 3) - 1]; note(`제품이 잠시 바쁠 수 있어 ${s}초 기다린다`); await wait(s); }
      if (review.chapters.some((c) => c.refill)) { note('바뀐 장면의 문구를 쓴다'); await ai.fillPlan(dirArg); await must('draft'); }
      if (over) {
        // 끝내 안 되는 챕터는 빼고, 되는 챕터만으로 완성본을 낸다
        const bad = stuck.length ? stuck : review.chapters.filter((c) => sets.includes(c.set)), file = join(sc.dir, 'plan.json'), plan = JSON.parse(readFileSync(file, 'utf8')), f = plan.flows.find((x) => x.id === bad[0]?.flow);
        if (dropped > 1 || !bad.length || !f || bad.length >= f.chapters.length) { left.push(`찍히지 않는 챕터가 남았다: ${bad.map((c) => c.name || c.set).join(', ') || sets.join(', ')}`); break; }
        dropped++; fails = 0; sets = [];
        // 뒤 챕터의 번호가 당겨진다. 뺀 챕터의 실패 기록이 그 번호를 물려받은 챕터로 넘어가지 않게 비운다
        writeFileSync(join(sc.work, 'review', 'state.json'), '{}');
        copyFileSync(file, join(sc.work, `plan-뺀챕터${dropped || ''}.json`)); f.chapters = f.chapters.filter((_, k) => !bad.some((c) => c.index === k)); writeFileSync(file, JSON.stringify(plan, null, 2) + '\n');
        note(`여러 번 해도 찍히지 않는 챕터를 뺐다: ${bad.map((c) => c.name).join(', ')}`); await must('draft');
      }
      continue;
    }
    // 시험용 이름은 새 이름이 나오지 않을 때까지 정리한다. 제품의 목록이 바뀌면 다시 찍은 화면에 새 이름이 들어온다
    if (sweeps < 6) {
      const r = await ai.sweepNames(dirArg).catch((e) => ({ names: [], nameSets: [], left: [], error: flatten(e) }));
      sweeps = r.error ? 6 : sweeps + 1; unnamed = r.error ? [`시험용 이름 정리를 마치지 못했다: ${r.error}`] : r.left.length ? [`시험용으로 보이는 이름이 남았다: ${r.left.slice(0, 8).join(', ')}`] : [];
      if (r.names.length) {
        renamed.push(...r.names); note(`시험용 이름을 예시 이름으로 바꿨다: ${r.names.map((v) => `${v.from} → ${v.to}`).join(', ')}`);
        // 마지막으로 바꾼 뒤의 화면은 다시 훑지 못한다. 사람이 보게 한다
        if (sweeps === 6) unnamed = ['목록이 계속 바뀌어 새로 들어온 시험용 이름을 끝까지 확인하지 못했다'];
        sets = r.nameSets; stale = true; continue;
      }
    }
    await must('draft', '--place'); await must('build');   // 말풍선을 실제로 찍힌 자리에 맞춘다
    if (looks < 3) {
      await must('shots', 'main'); stale = false; note('방문자 눈으로 사진을 본다');
      // 검토가 실패해도 만든 것은 내놓고, 검토하지 못했다고 알린다
      const r = await ai.lookPlan(dirArg).catch((e) => ({ fixes: [], cannot: [`사진 검토를 마치지 못했다: ${flatten(e)}`] })), names = r.names || [], again = r.retake || []; seen = r.cannot.map((x) => `사진에서 본 것: ${x}`);
      // 고친 것이 있으면 고친 결과를 다시 본다. 보는 것은 세 번까지다
      looks++;
      if (names.length) { renamed.push(...names); note(`화면의 이름을 예시 이름으로 바꿨다: ${names.map((v) => `${v.from} → ${v.to}`).join(', ')}`); }
      // 제품이 잠시 작업 중이면 기다렸다 다시 찍는다(세 번까지, 점점 길게. 기다린 것은 검토 횟수로 치지 않는다). 그래도 그대로면 사람에게 알린다
      const pause = again.length > 0 && waited < 3; if (!pause) seen.push(...again.map((x) => `사진에서 본 것: ${x.set} ${x.problem}`));
      if (pause) { const s = [120, 300, 600][waited++]; looks--; note(`제품이 잠시 작업 중이라 ${s}초 뒤 다시 찍는다: ${again.map((x) => x.set).join(', ')}`); await wait(s); }
      if (r.fixes.length || names.length || pause) { r.fixes.forEach((x) => note(`고침: ${x.set} ${x.problem}`)); sets = [...new Set([...r.fixes.map((x) => x.set), ...(r.nameSets || []), ...(pause ? again.map((x) => x.set) : [])])].sort(); stale = true; await must('draft'); continue; }
    }
    ok = true;
  }
  left.push(...unnamed, ...seen, ...(review?.todo || []), ...(review?.questions || []).map((q) => `정할 것: ${q.ask}`));
  if (ok) { note('6가지 환경에서 점검한다'); let r = await run('check');
    // 말풍선이나 점의 자리가 걸리면 그 단계만 다른 쪽에 놓고 다시 점검한다. 세 번까지 해 본다
    const avoid = new Set();
    for (let k = 0; k < 3 && r.code !== 0; k++) {
      const flows = JSON.parse(readFileSync(sc.file, 'utf8')).flows || [], size = avoid.size;
      for (const [, id, c, n] of r.text.matchAll(/· ([\w-]+)\/c(\d+)-(\d+) (?:말풍선|핀)/g)) { const ch = flows.find((x) => x.id === id)?.chapters[c], s = ch?.steps[n - 1]; if (s?.dir) avoid.add(`${ch.set}:${n}:${s.dir}`); }
      if (avoid.size === size) break;
      note(`점검에 걸린 말풍선을 다른 쪽에 놓는다: ${[...avoid].slice(size).join(', ')}`); stale = true;
      await must('draft', '--place', `--avoid=${[...avoid].join(',')}`); await must('build'); r = await run('check');
    }
    // 남는 단계 사진이 마지막 결과와 같게 다시 찍는다
    if (stale) await must('shots', 'main');
    if (r.code !== 0) { ok = false; left.push(`점검: ${r.text.split('\n').filter((l) => /✘|^문제/.test(l)).join(' ').slice(0, 300)}`); } }
  // API 로 물었으면 쓴 토큰과 비용도 남긴다(claude 명령으로 물었으면 없다)
  const spent = usageSummary();
  const result = { ok: ok && !left.length, seconds: Math.round((Date.now() - t0) / 1000), left: [...new Set(left)], renamed, history, ...(spent ? { ai: spent } : {}) };
  if (spent) log(`AI: ${spent.calls}번 · 입력 ${spent.input + spent.cacheRead + spent.cacheWrite} · 출력 ${spent.output} 토큰 · 약 ${spent.usd}달러`);
  writeFileSync(join(sc.work, 'auto.json'), JSON.stringify(result, null, 2));
  return result;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  try {
    for (const t of ['scenes', 'draft', 'review']) if (!existsSync(join(HERE, `${t}.mjs`))) throw new Error(`engine/${t}.mjs 가 없다`);
    const r = await auto(args.find((a) => !a.startsWith('--')), { from: opt('from'), focus: opt('focus')?.split(',').filter(Boolean), rounds: Number(opt('rounds')) || 4 });
    r.left.forEach((x) => say('남은 것 · ' + x)); say(r.ok ? `끝: 남은 것 없음 (${r.seconds}초)` : `끝: 사람이 볼 것 ${r.left.length}건 (${r.seconds}초)`);
    process.exitCode = r.ok ? 0 : 2;
  } catch (e) { console.error('한 번에 만들기 실패:', e.message); process.exit(1); }
}
