// 스스로 검토: 찍어 엮은 데모를 단계마다 사진·문구·가리킨 글자로 묶어 보고, 도구가 고칠 수 있는 것은 고치고 남은 것을 알린다.
// 실행: node engine/review.mjs <쇼케이스 폴더> [--apply]
//   --apply  빈 화면이 나온 챕터를 다른 장면으로 바꾸고(문구는 비워 둔다), 시험 환경 표시를 가린다. 없으면 알리기만 한다
// 결과: <작업 폴더>/review/review.md · review.json   끝 번호: 0 남은 것 없음 · 2 고칠 것이 있음 · 1 실패
// 이름일 수 있는 글자를 가릴지, 문구가 이야기에 맞는지는 여기서 정하지 않는다. 물을 것으로 적어 낸다
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShowcase, readRaw, saveShowcase, say } from './lib.mjs';

const MAX_TRIES = 2;
const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or);
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const tight = (t) => flat(t).replace(/\s/g, '').toLowerCase();
const loose = (t) => tight(t).replace(/\d[\d,.]*/g, '#');
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 12);
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

// 시험 환경 표시. 앞의 것은 다른 뜻으로 쓰일 일이 드물어 스스로 가리고, 뒤의 것은 분류 이름일 수 있어 묻는다
const ENV_SURE = /^(staging|stg|uat|sandbox|스테이징|개발계|검증계|(스테이징|개발|검증|테스트) ?(환경|서버))$/i;
const ENV_MAYBE = /^(stage|dev|development|qa|test|testing|개발|검증|테스트)$/i;
// texts: 찍은 화면마다의 글자. 모든 화면에 한 번씩 나오는 것만 제품 틀에 붙은 표시로 본다(배포 화면의 'STAGING' 칸은 자료다)
export const envMarks = (texts) => {
  const lines = texts.map((t) => t.split('\n').map(flat)), sure = [], maybe = [];
  for (const w of new Set(lines[0] || [])) {
    const kind = ENV_SURE.test(w) ? sure : ENV_MAYBE.test(w) ? maybe : null;
    if (kind && lines.every((l) => l.filter((x) => x === w).length === 1)) kind.push(w);
  }
  return { sure, maybe };
};
// 제품 자신의 주소가 시험·내부 주소인데 화면에 글자로 보이면 예시 주소로 바꾼다. 밖에 알려진 주소는 그대로 둔다
export const hostRule = (base, texts) => {
  let host; try { host = new URL(base).hostname; } catch { return null; }
  const inner = /(^|[.-])(staging|stage|stg|dev|test|qa|uat|sandbox|internal|intra|local|corp|lan)\d*([.-]|$)|^\d+(\.\d+){3}$|^[^.]+$/i;
  return host !== 'localhost' && inner.test(host) && texts.some((t) => t.toLowerCase().includes(host.toLowerCase())) ? [host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?::\\d+)?', 'gi', 'app.example.com'] : null;
};
export const maskRule = (word) => [`^\\s*${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'gi', 'DEMO'];

// 문구가 화면과 맞는지 글자로 알 수 있는 것만 본다
// 가리킬 곳이 사진 밖이면 엮기(build.mjs)가 멈춘다. 목록이 바뀌어 누를 줄이 아래로 밀리면 생긴다. 같은 기준으로 먼저 잡는다
export const outside = (at, el) => {
  if (!el || !Number.isFinite(el.x) || !Number.isFinite(el.y)) return false;
  const [, edge = 'c', dx = 0, dy = 0] = Array.isArray(at) ? at : [at];
  const x = (edge === 'l' ? el.left : edge === 'r' ? el.right : el.x) + dx, y = (edge === 't' ? el.top : edge === 'b' ? el.bottom : el.y) + dy;
  return x < 0.01 || x > 0.99 || y < 0.03 || y > 0.97;
};

export const sayIssues = ({ say: words, press, text, screen }) => {
  const out = [], body = flat(words);
  if (press && text) for (const [, q] of body.matchAll(/['‘“"]([^'’”"]{2,})['’”"]/g)) if (!tight(text).includes(tight(q))) out.push(`문구의 '${q}' 이(가) 누르는 것의 글자에 없다: ${text}`);
  if (screen) for (const [n] of body.matchAll(/\d[\d,.]*\d|\d/g)) if (!new RegExp(`(?<![\\d,.])${n.replace(/\./g, '\\.')}(?![\\d]|[,.]\\d)`).test(screen)) out.push(`문구의 숫자 ${n} 이(가) 이 화면에 없다`);
  return out;
};

const movesOf = (scenes, c) => (c.scene ? scenes.scenes.filter((m) => m.id === c.scene) : scenes.stories.find((s) => s.id === c.story)?.moves || []);
const pageOf = (scenes, c) => (c.scene ? scenes.scenes.find((m) => m.id === c.scene)?.page : scenes.stories.find((s) => s.id === c.story)?.page);

// 빈 챕터 대신 쓸 장면: 다른 챕터가 보여 주지 않는 화면으로 가는 것, 같은 화면 것, 점수 순. 데모에 이미 나오거나 한 번 실패한 누르기는 뺀다
export const candidates = (scenes, plan, chapter, tried = []) => {
  const key = (page, m) => `${page}|${loose(m.name)}`, page = pageOf(scenes, chapter);
  const used = new Set([...tried, ...plan.flows.flatMap((f) => f.chapters).flatMap((c) => movesOf(scenes, c).map((m) => key(pageOf(scenes, c), m)))]);
  const pathOf = (m) => (m.to || '').split('?')[0];
  const shown = new Set(plan.flows.flatMap((f) => f.chapters).filter((c) => c !== chapter).flatMap((c) => movesOf(scenes, c).map(pathOf)).filter(Boolean));
  // 이 화면의 장면을 이미 바꿔 봤는데 또 안 되면 화면 자체가 계속 바뀌는 것이다. 그때는 다른 화면을 먼저 쓴다
  const same = tried.some((k) => k.startsWith(`${page}|`)) ? -1 : 1;
  return scenes.scenes.filter((m) => m.see?.length && m.score >= 4 && scenes.pages[m.page] && !used.has(key(m.page, m)))
    .sort((a, b) => shown.has(pathOf(a)) - shown.has(pathOf(b)) || same * ((b.page === page) - (a.page === page)) || b.score - a.score);
};
export const triedKeys = (scenes, chapter) => movesOf(scenes, chapter).map((m) => `${pageOf(scenes, chapter)}|${loose(m.name)}`);

// 문구는 비워 둔다. 앞 장면의 말을 그대로 두면 화면과 다른 말을 하게 된다
export const swapped = (scenes, m) => {
  const p = scenes.pages[m.page], head = flat(m.name.split(/\s+\d/)[0]) || m.name;
  return {
    scene: m.id, _화면: `${m.page} → ${flat(m.name)} (${m.score}점) · 사진 scenes/${m.shot}`, name: m.page, why: '', start: `${m.page} 눌러 보기`, closing: '',
    steps: [
      ...(p.look?.length ? [{ look: 0, _보이는글자: p.look.map((x, i) => `${i}: ${x.text}`), say: '' }] : []),
      { move: 0, _누르는것: head, _사진: `scenes/${m.shot}`, say: '', see: [{ point: 0, _보이는글자: m.see.map((x, i) => `${i}: ${x.text}`), say: '' }] },
    ],
  };
};

export const review = (dirArg, { apply = false } = {}) => {
  const sc = loadShowcase(dirArg), out = join(sc.work, 'review'), planFile = join(sc.dir, 'plan.json'), stateFile = join(out, 'state.json');
  const plan = read(planFile), scenes = read(join(sc.work, 'scenes', 'scenes.json')), state = read(stateFile, {});
  if (!sc.cfg.flows.length) throw new Error('검토할 주제가 없습니다. 초안을 만들고 찍은 뒤에 부르세요');
  const chapters = [], texts = [], questions = [], fixed = [], recapture = new Set();
  for (const flow of sc.cfg.flows) flow.chapters.forEach((ch, ci) => {
    const set = ch.set || flow.id, meta = read(join(sc.dir, 'assets', set, 'meta.json')), id = `${flow.id}-${ci + 1}`;
    const c = { id, flow: flow.id, index: ci, name: ch.name, set, steps: [], issues: [], broken: false };
    chapters.push(c);
    if (!meta) { c.issues.push('아직 찍지 않았다'); recapture.add(set); return; }
    for (const f of meta.failed || []) {
      const names = f.match(/^(.+?): 이름 후보 \d+곳 · (.+?) · 왼쪽 위/);
      if (names) questions.push({ chapter: id, shot: `assets/${set}/${names[1]}.jpg`, ask: `사람이나 회사 이름일 수 있는 글자: ${names[2]}. 가린다면 maskCss, 남겨도 되면 sensitiveAllow 에 그 글자를 적는다` });
      else { c.issues.push(flat(f)); if (/확인 실패/.test(f)) c.broken = true; }
    }
    const textOf = (shot) => { const f = join(sc.work, 'text', set, `${shot}.txt`); return existsSync(f) ? readFileSync(f, 'utf8') : ''; };
    for (const shot of Object.keys(meta.shots)) if (textOf(shot)) texts.push(textOf(shot));
    const planned = plan?.flows.find((f) => f.id === flow.id)?.chapters[ci];
    const moves = planned && scenes ? movesOf(scenes, planned) : [];
    const look = planned && scenes ? (planned.scene ? scenes.pages[pageOf(scenes, planned)]?.look : scenes.stories.find((s) => s.id === planned.story)?.look) || [] : [];
    const expect = (planned?.steps || []).flatMap((s) => (s.look != null ? [look[s.look]?.text] : (s.see || []).map((v) => moves[s.move]?.see[v.point]?.text)));
    for (const st of ch.steps || []) {
      if (!st.shot || !st.say) continue;
      const key = (Array.isArray(st.at) ? st.at[0] : st.at || '').toString().replace(/~$/, ''), el = meta.shots[st.shot]?.[key], text = flat(el?.text);
      if (typeof st.at !== 'object' || typeof st.at?.[0] === 'string') if (outside(st.at, el)) c.issues.push(`${st.shot}: ${st.press ? '누를 곳' : '가리킬 곳'}이 사진 밖에 있다: ${text.slice(0, 40) || key}`);
      const step = { shot: st.shot, image: `assets/${set}/${st.shot}.jpg`, say: flat(st.say), press: !!st.press, text, issues: sayIssues({ say: st.say, press: st.press, text, screen: textOf(st.shot) }), notes: [] };
      if (!st.press && expect.length) {
        const was = expect.shift();
        if (was && text && !loose(was).includes(loose(text)) && !loose(text).includes(loose(was))) step.notes.push(`가리킨 글자가 장면을 찾을 때와 다르다: "${flat(was).slice(0, 50)}" → "${text.slice(0, 50)}"`);
      }
      c.steps.push(step);
    }
  });

  // 시험 환경 표시
  const marks = texts.length ? envMarks(texts) : { sure: [], maybe: [] };
  for (const w of marks.maybe) questions.push({ ask: `모든 화면에 '${w}' 이(가) 있다. 시험 환경 표시라면 showcase.json 의 mask 에 ${JSON.stringify(maskRule(w))} 를 적는다` });
  const host = sc.cfg.product.url && hostRule(sc.base, texts), rules = [...marks.sure.map(maskRule), ...(host ? [host] : [])];
  if (rules.length && apply) {
    const raw = readRaw(sc);
    raw.mask = [...(raw.mask || []), ...rules.filter((r) => !(raw.mask || []).some((x) => x[0] === r[0]))];
    mkdirSync(out, { recursive: true }); copyFileSync(sc.file, join(out, `showcase-${stamp()}.json`));
    saveShowcase(sc, raw);
    if (marks.sure.length) fixed.push(`시험 환경 표시 ${marks.sure.join(', ')} 을(를) DEMO 로 바꿔 찍게 했다`);
    if (host) fixed.push('화면에 보이는 시험 서버 주소를 app.example.com 으로 바꿔 찍게 했다');
    chapters.forEach((c) => recapture.add(c.set));
  }

  // 챕터마다: 몇 번 고쳤는지 세고, 화면이 비었으면 다른 장면으로 바꾼다
  let changed = false;
  for (const c of chapters) {
    const bad = c.issues.length + c.steps.reduce((a, s) => a + s.issues.length, 0), s = (state[c.id] ??= { tries: 0, seen: '', tried: [] });
    const now = plan?.flows.find((f) => f.id === c.flow)?.chapters[c.index];
    if (!bad) { s.tries = 0; s.seen = ''; s.again = 0; continue; }
    const h = hash([now, sc.cfg.flows.find((f) => f.id === c.flow).chapters[c.index]]);
    if (s.seen && s.seen !== h) { s.tries++; s.again = 0; } else if (s.seen && apply) s.again = (s.again || 0) + 1;
    // 그대로 다시 찍었는데 또 같은 자리에서 막히면 그때뿐인 문제가 아니다. 장면을 바꾼다
    if (s.again && c.issues.length) c.broken = true;
    s.seen = h;
    if (s.tries >= MAX_TRIES) { c.stop = true; questions.push({ chapter: c.id, ask: `${MAX_TRIES}번 고쳐도 문제가 남았다. 이 챕터를 빼거나 보여 줄 화면을 사람이 정한다` }); continue; }
    // 덜 떴거나 자리를 못 읽은 것은 그때뿐일 수 있다. 장면을 바꾸지 않고 다시 찍게만 한다
    if (!c.broken) { if (c.issues.length) recapture.add(c.set); continue; }
    if (!now || !scenes) continue;
    const list = candidates(scenes, plan, now, s.tried);
    c.options = list.slice(0, 3).map((m) => ({ scene: m.id, page: m.page, name: flat(m.name), score: m.score, why: m.why, shot: m.shot }));
    if (!list.length) { questions.push({ chapter: c.id, ask: '화면이 비었는데 대신 쓸 장면이 없다. 장면 찾기를 다시 돌리거나 이 챕터를 뺀다' }); continue; }
    if (!apply) continue;
    s.tried.push(...triedKeys(scenes, now));
    plan.flows.find((f) => f.id === c.flow).chapters[c.index] = swapped(scenes, list[0]);
    c.refill = true; changed = true; recapture.add(c.set);
    fixed.push(`${c.id} '${c.name}': 빈 화면 대신 '${list[0].page} → ${flat(list[0].name)}' 로 바꿨다. 문구를 채운다`);
  }
  mkdirSync(out, { recursive: true });
  if (changed) { copyFileSync(planFile, join(out, `plan-${stamp()}.json`)); writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n'); }
  if (apply) writeFileSync(stateFile, JSON.stringify(state, null, 2));
  const todo = chapters.flatMap((c) => [...(c.refill ? [`${c.id}: 바꾼 장면의 문구를 plan.json 에 채운다`] : c.issues.map((i) => `${c.id}: ${i}`)), ...(c.refill ? [] : c.steps.flatMap((s) => s.issues.map((i) => `${c.id} ${s.shot}: ${i}`)))]);
  if (marks.sure.length && !apply) todo.push(`시험 환경 표시가 보인다: ${marks.sure.join(', ')} (--apply 로 가린다)`);
  if (host && !apply) todo.push('시험 서버 주소가 화면에 보인다 (--apply 로 가린다)');
  const notes = chapters.flatMap((c) => (c.refill ? [] : c.steps.flatMap((s) => s.notes.map((i) => `${c.id} ${s.shot}: ${i} (문구: ${s.say})`))));
  const result = { fixed, todo, notes, questions, recapture: [...recapture], chapters };
  writeFileSync(join(out, 'review.json'), JSON.stringify(result, null, 2));
  const list = (a) => (a.length ? a.map((x) => `- ${x}`) : ['- 없음']);
  writeFileSync(join(out, 'review.md'), [
    '# 검토', '', '## 도구가 고친 것', '', ...list(fixed), '', '## 고칠 것', '', ...list(todo), '', '## 사진으로 확인할 것', '', ...list(notes), '', '## 사람이 정할 것', '', ...list(questions.map((q) => `${q.chapter ? q.chapter + ': ' : ''}${q.ask}${q.shot ? ` (사진 ${q.shot})` : ''}`)), '',
    '## 단계마다 볼 것', '', '사진을 열어 방문자의 눈으로 본다. 문구가 가리킨 글자를 말하는가, 누르고 싶어지는가, 앞 단계와 이어지는가. 아니면 plan.json 의 문구나 번호를 고친다.', '',
    ...chapters.flatMap((c) => [`### ${c.id} ${c.name}`, '', '| 사진 | 가리킨 글자 | 문구 | 걸린 것 |', '| --- | --- | --- | --- |',
      ...c.steps.map((s) => `| ${s.image} | ${s.press ? '(누름) ' : ''}${s.text.replace(/\|/g, '/')} | ${s.say.replace(/\|/g, '/')} | ${[...s.issues, ...s.notes].join(' / ').replace(/\|/g, '/')} |`), ''])].join('\n'));
  return { ...result, file: join(out, 'review.md') };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    const r = review(args.find((a) => !a.startsWith('--')), { apply: args.includes('--apply') });
    r.fixed.forEach((x) => say('고침 · ' + x)); r.todo.forEach((x) => say('고칠 것 · ' + x)); r.notes.forEach((x) => say('확인할 것 · ' + x)); r.questions.forEach((q) => say(`물을 것 · ${q.chapter ? q.chapter + ': ' : ''}${q.ask}`));
    if (r.recapture.length) say(`다시 찍을 세트: ${r.recapture.join(', ')}`);
    say(`검토: 고침 ${r.fixed.length} · 고칠 것 ${r.todo.length} · 확인할 것 ${r.notes.length} · 물을 것 ${r.questions.length}`); say(`기록: ${r.file}`);
    process.exitCode = r.todo.length || r.questions.length || r.recapture.length ? 2 : 0;
  } catch (e) { console.error('검토 실패:', e.message); process.exit(1); }
}
