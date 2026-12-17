// 초안 만들기: 장면 찾기 결과와 짧은 plan.json(어느 이야기를, 무슨 말로)으로 찍을 순서(sets)와 단계(flows)를 만든다.
// 실행: node engine/draft.mjs <쇼케이스 폴더> [--new] [--replace]
//   plan.json 이 없으면(또는 --new) 점수가 높은 이야기로 뼈대를 만든다. 문구를 채우고 다시 부르면 showcase.json 에 적는다
// 선택자, 찍는 순서, 가리킬 자리, 말풍선 방향, 확대, 줄 나누기는 여기서 정한다. 에이전트는 무엇을 왜 보여 줄지와 문구만 정한다
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShowcase, readRaw, saveShowcase, say } from './lib.mjs';
import { BROKEN, NOTHING, menuButton } from './scenes.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');

// 받침을 보고 조사를 고른다. 한글이 아니면 '을(를)' 대신 따옴표 뒤에 자연스러운 쪽을 쓴다
export const eul = (w) => { const c = w.trim().replace(/['"\s.)]+$/, '').slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? '을' : '를') : /[013678lmnr]$/i.test(w.trim()) ? '을' : '를'; };

// 한 줄 16자 안팎, 최대 3줄로 뜻이 덜 끊기게 나눈다. 이미 줄을 나눈 글은 그대로 둔다
export const wrap = (text, want = 16) => {
  if (text.includes('\n')) return text;
  const words = text.trim().split(/\s+/), len = (a) => [...a.join(' ')].length;
  if (len(words) <= want + 3) return words.join(' ');
  let best = null;
  const cut = (from, lines) => {
    if (from === words.length) {
      const L = lines.map(len), cost = L.reduce((a, n) => a + (n > 21 ? 100 + n : 0) + (n - want) ** 2 / 4, 0) + lines.length * 6
        + lines.slice(0, -1).reduce((a, l) => a + (/[,.]$/.test(l[l.length - 1]) ? -6 : 0), 0) + (L[L.length - 1] < 5 ? 20 : 0);
      if (!best || cost < best.cost) best = { cost, lines };
      return;
    }
    if (lines.length === 3) return;
    for (let to = from + 1; to <= words.length; to++) { const l = words.slice(from, to); if (len(l) > 24 && l.length > 1) break; cut(to, [...lines, l]); }
  };
  cut(0, []);
  return best ? best.lines.map((l) => l.join(' ')).join('\n') : text;
};

// 줄이 촘촘한 표에서는 위아래로 띄운 점이 옆줄에 올라가 다른 줄을 가리키는 것처럼 보인다
// near: 글자 둘레의 여백. 알약 모양 칸처럼 글자보다 큰 것에 점이 걸치는 것까지 본다
const crowded = (box, dir, texts, near = 0.014) => {
  if (dir !== 'top' && dir !== 'bottom') return false;
  const py = dir === 'top' ? box.y - 0.026 : box.y + box.h + 0.026;
  return texts.some(([x, y, w, h]) => (y + h <= box.y + 0.004 || y >= box.y + box.h - 0.004) && py >= y - near && py <= y + h + near && x < box.x + box.w && x + w > box.x);
};
// 옆 칸이 바짝 붙어 있으면 옆으로 띄운 점이 그 칸에 올라간다
const tightSide = (box, dir, texts) => (dir === 'right' || dir === 'left') && texts.some(([x, y, w, h]) => y < box.y + box.h && y + h > box.y
  && (dir === 'right' ? x >= box.x + box.w - 0.004 && x <= box.x + box.w + 0.022 : x + w <= box.x + 0.004 && x + w >= box.x - 0.022));
// 말풍선이 붙을 쪽: 화면 안에 들어가고, 짚는 글자와 같이 짚을 다른 자리를 덜 덮는 쪽
// skip: 점검에서 걸려 쓰지 않을 쪽
export const sideOf = (box, others = [], texts = [], skip = []) => {
  const W = 0.22, H = 0.2, gap = 0.03, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const rects = { right: [box.x + box.w + gap, cy - H / 2], bottom: [cx - W / 2, box.y + box.h + gap * 2], left: [box.x - gap - W, cy - H / 2], top: [cx - W / 2, box.y - gap * 2 - H] };
  const over = (x, y, b) => Math.max(0, Math.min(x + W, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y + H, b.y + b.h) - Math.max(y, b.y));
  let best = 'bottom', low = Infinity;
  ['right', 'bottom', 'left', 'top'].forEach((d, i) => {
    if (skip.includes(d)) return;
    const [x, y] = rects[d], main = d === 'right' || d === 'left';
    const out = Math.max(0, -x, x + W - 1) * (main ? 10 : 2) + Math.max(0, -y, y + H - 1) * (main ? 2 : 10);
    const cost = out * 10 + others.reduce((a, b) => a + over(x, y, b), 0) * 20 + texts.reduce((a, [bx, by, w, h]) => a + over(x, y, { x: bx, y: by, w, h }), 0) * 8 + i * 0.02 + (crowded(box, d, texts) || tightSide(box, d, texts) ? 1 : 0);
    if (cost < low) { low = cost; best = d; }
  });
  return best;
};
const ANCHOR = { right: ['r', 0.014, 0], left: ['l', -0.014, 0], bottom: ['b', 0, 0.026], top: ['t', 0, -0.026] };
export const pointAt = (key, box, dir, texts = []) => {
  let [edge, dx, dy] = ANCHOR[dir];
  // 옆에 붙일 수 없어 위아래로 온 경우: 옆줄과 틈이 있으면 그 틈에, 없으면 그 줄의 가장자리에 붙인다
  if (dy && crowded(box, dir, texts)) dy = Math.sign(dy) * (crowded(box, dir, texts, 0.004) ? -0.004 : 0.01);
  if (dx && tightSide(box, dir, texts)) dx = Math.sign(dx) * 0.003;
  // 화면 끝에 닿으면 안쪽으로 들인다
  const x = (edge === 'r' ? box.x + box.w : edge === 'l' ? box.x : box.x + box.w / 2) + dx, y = (edge === 't' ? box.y : edge === 'b' ? box.y + box.h : box.y + box.h / 2) + dy;
  const inX = Math.min(0.98, Math.max(0.02, x)) - x, inY = Math.min(0.95, Math.max(0.05, y)) - y;
  return [key + '~', edge, Math.round((dx + inX) * 1000) / 1000, Math.round((dy + inY) * 1000) / 1000];
};

// 누를 것의 짧은 이름. 숫자가 붙은 카드('지연 중 3 약속한 …')는 숫자 앞까지만 쓴다
const shortName = (n) => { const head = n.split(/\s+\d/)[0].trim(); return [...(head.length >= 2 ? head : n)].slice(0, 16).join('').trim(); };

export const skeleton = (sc, scenes, count = 3) => ({
  _읽기: '문구(say, title, why …)를 채우고 draft 를 다시 부른다. 이야기를 빼거나 순서를 바꾸거나, look·see 의 번호를 scenes.json 의 다른 글자로 바꾸거나, story 대신 "scene": "m3" 처럼 장면 하나만 써도 된다. _ 로 시작하는 줄은 참고용이다',
  scenesAt: scenes.at,
  audience: /확인 필요/.test(sc.cfg.product.audience || '확인') ? '' : sc.cfg.product.audience, pain: '', promise: '',
  flows: [{
    id: 'main', tab: '', title: '', subtitle: '',
    chapters: scenes.stories.slice(0, count).map((s) => ({
      story: s.id, _화면: `${s.page} (${s.score}점) · 사진 scenes/${s.shot}`, name: s.page, why: '', start: `${s.page} 눌러 보기`, closing: '',
      steps: [
        ...(s.look.length ? [{ look: 0, _보이는글자: s.look.map((x, i) => `${i}: ${x.text}`), say: '' }] : []),
        ...s.moves.map((m, k) => ({
          move: k, _사진: `scenes/${m.shot}`, say: m.kind === 'search' ? '찾는 이름을 넣으면 그것만 남습니다.' : `'${shortName(m.name)}'${eul(shortName(m.name))} 누릅니다.`,
          see: m.see.length ? [{ point: 0, _보이는글자: m.see.map((x, i) => `${i}: ${x.text}`), say: '' }] : [],
        })),
      ],
    })),
  }],
});

// real(세트, 사진, 이름): 실제로 찍힌 자리. 있으면 장면을 찾을 때의 자리 대신 쓴다(화면에 띠가 생기거나 사라져 밀렸을 수 있다)
export const compile = (sc, scenes, plan, real = () => null, avoid = {}) => {
  const errors = [], sets = {}, flows = [];
  const need = (v, where) => { if (typeof v !== 'string' || !v.trim()) errors.push(`${where} 이(가) 비어 있다`); return String(v || ''); };
  const prefix = new URL(sc.base).pathname.replace(/\/$/, '');
  if (!plan.flows?.length) errors.push('flows 가 없다');
  // 장면을 다시 찾으면 번호가 달라진다. 예전 번호로 엉뚱한 장면을 찍지 않게 한다
  if (plan.scenesAt && scenes.at && plan.scenesAt !== scenes.at) errors.push(`구성안을 만든 뒤에 장면을 다시 찾았다. story·scene 과 look·see 번호를 새 scenes.json 에 맞추고 scenesAt 을 "${scenes.at}" 로 바꾼다`);
  for (const f of plan.flows || []) {
    if (!/^[a-z0-9_-]+$/i.test(f.id || '')) errors.push(`주제 id 는 영문·숫자·줄표만 쓴다: '${f.id}'`);
    const flow = { id: f.id, title: wrap(need(f.title, `${f.id} title`), 18), subtitle: need(f.subtitle, `${f.id} subtitle`), tab: f.tab || f.title, chapters: [] };
    (f.chapters || []).forEach((c, ci) => {
      const one = c.scene && scenes.scenes?.find((m) => m.id === c.scene), where = `${f.id} 의 ${ci + 1}번째 챕터`;
      const story = one ? { ...scenes.pages[one.page], page: one.page, moves: [one] } : scenes.stories.find((s) => s.id === c.story);
      if (!story) { errors.push(`${where}: 이야기 '${c.scene || c.story}' 가 scenes.json 에 없다`); return; }
      const set = `${f.id}-${ci + 1}`, shots = [{ name: '01-start', targets: {}, boxes: [], texts: story.boxes, filled: story.filled }], steps = [];
      const path = prefix && story.open.path.startsWith(prefix) ? story.open.path.slice(prefix.length) || '/' : story.open.path;
      const caps = [{ do: 'open', path }];
      if (story.open.menu) caps.push({ do: 'click', at: menuButton({ name: story.open.menu }), settle: 1500 });
      const point = (src, i, say, label) => {
        const p = src[i]; if (!p) { errors.push(`${where}: ${label} 의 ${i}번 글자가 없다(0~${src.length - 1})`); return; }
        const sh = shots[shots.length - 1], key = `p${Object.keys(sh.targets).length}`;
        const box = real(set, sh.name, key) || p.box;
        sh.targets[key] = p.at; sh.boxes.push(box);
        steps.push({ shot: sh.name, key, box, was: p.box, say: need(say, `${where} ${label} 문구`), zoom: p.box.w < 0.3 && p.box.h < 0.09 });
      };
      // 장면을 찾은 뒤로 데이터가 바뀌어 비거나 실패한 화면이면 찍기가 실패로 알린다
      const shoot = (sh) => caps.push({ do: 'check', at: scenes.app?.main || 'body', notText: [BROKEN, ...(sh.filled ? [NOTHING] : [])].map((r) => r.source).join('|'), why: `'${c.name}' 의 ${sh.name} 화면이 장면을 찾을 때와 다르게 비었거나 불러오지 못했다. 다시 찍거나 다른 장면을 고른다` },
        { do: 'shot', name: sh.name, targets: sh.targets });
      let k = 0;
      for (const st of c.steps || []) {
        if (st.look != null) { if (k) errors.push(`${where}: look 은 첫 화면에서만 쓴다`); else point(story.look, st.look, st.say, '첫 화면'); continue; }
        if (st.move !== k) { errors.push(`${where}: 누르는 순서는 0부터 차례대로 적는다(${k} 자리에 ${st.move})`); break; }
        const m = story.moves[k]; if (!m) { errors.push(`${where}: ${k}번 누르기가 이 이야기에 없다`); break; }
        const sh = shots[shots.length - 1], n = String(++k).padStart(2, '0');
        const box = real(set, sh.name, 'press') || m.box;
        sh.targets.press = m.at; sh.boxes.push(box);
        steps.push({ shot: sh.name, key: 'press', box, was: m.box, say: need(st.say, `${where} ${k}번째 누르기 문구`), press: true });
        shoot(sh);
        caps.push({ do: 'clip', name: `v${n}`, actions: [m.kind === 'search' ? { do: 'type', at: m.at, text: m.text } : { do: 'click', at: m.at }] });
        steps.push({ clip: `v${n}`, ...(m.kind === 'search' ? { play: true } : {}) });
        shots.push({ name: `${String(k + 1).padStart(2, '0')}-after`, targets: {}, boxes: [], texts: m.boxes, filled: m.filled });
        for (const v of st.see || []) point(m.see, v.point, v.say, `${k}번 누른 뒤`);
      }
      const last = shots[shots.length - 1];
      shoot(last);
      // 확대는 연달아 하지 않는다(커졌다 작아졌다가 되풀이되면 어지럽다)
      let zoomed = false;
      const done = steps.map((s, si) => {
        if (s.clip) { zoomed = false; return s; }
        const sh = shots.find((x) => x.name === s.shot), down = s.box.y + s.box.h / 2 - s.was.y - s.was.h / 2;
        // 둘레의 글자도 같은 만큼 밀렸다고 본다
        const texts = Math.abs(down) > 0.01 ? (sh.texts || []).map(([x, y, w, h]) => [x, y + down, w, h]) : sh.texts, dir = sideOf(s.box, sh.boxes.filter((b) => b !== s.box), texts, avoid[`${set}:${si + 1}`]);
        const zoom = s.zoom && !s.press && !zoomed; zoomed = zoom;
        return { shot: s.shot, at: s.press ? 'press' : pointAt(s.key, s.box, dir, texts), dir, say: wrap(s.say), ...(s.press ? { press: true } : {}), ...(zoom ? { zoom: true } : {}) };
      });
      if (!done.some((s) => s.press)) errors.push(`${where}: 누르는 단계가 없다`);
      if (done.length && done[done.length - 1].clip) errors.push(`${where}: 누른 뒤 무엇이 달라졌는지 짚는 단계(see)가 없다`);
      for (const s of done) if (s.say && s.say.split('\n').length > 3) errors.push(`${where}: 말풍선이 세 줄을 넘는다: "${s.say.replace(/\n/g, ' ')}"`);
      sets[set] = { steps: caps };
      flow.chapters.push({ name: need(c.name, `${where} name`), set, intro: '01-start', end: last.name, why: wrap(need(c.why, `${where} why`), 20), start: need(c.start, `${where} start`), closing: need(c.closing, `${where} closing`), steps: done });
    });
    if (!flow.chapters.length) errors.push(`${f.id}: 챕터가 없다`);
    flows.push(flow);
  }
  return { sets, flows, errors: [...new Set(errors)] };
};

// 짚는 글자는 칸 전체가 아니라 글자가 차지한 자리를 쓴다. 칸 폭으로 보면 글자 옆의 빈자리를 없는 것으로 안다
export const placeOf = (b, key) => (!b || !Number.isFinite(b.left) ? null : key !== 'press' && b.tight ? { ...b.tight } : { x: b.left, y: b.top, w: b.right - b.left, h: b.bottom - b.top });

export const draft = (dirArg, { fresh = false, replace = false, place = false, avoid = {} } = {}) => {
  const sc = loadShowcase(dirArg), file = join(sc.work, 'scenes', 'scenes.json'), planFile = join(sc.dir, 'plan.json'), mark = join(sc.work, 'draft.json');
  if (!existsSync(file)) throw new Error('장면 찾기 결과가 없습니다. scenes 를 먼저 돌리세요');
  const scenes = read(file);
  if (fresh || !existsSync(planFile)) {
    if (!scenes.stories.length) throw new Error('이야기로 쓸 장면이 없습니다');
    if (existsSync(planFile)) copyFileSync(planFile, join(sc.work, `plan-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`));
    writeFileSync(planFile, JSON.stringify(skeleton(sc, scenes), null, 2) + '\n');
    return { planFile, made: 'plan' };
  }
  const metas = {}, metaOf = (set) => (metas[set] ??= existsSync(join(sc.dir, 'assets', set, 'meta.json')) ? read(join(sc.dir, 'assets', set, 'meta.json')) : {});
  const real = (set, shot, key) => { return placeOf(metaOf(set).shots?.[shot]?.[key], key); };
  const plan = read(planFile), out = compile(sc, scenes, plan, place ? real : undefined, avoid);
  if (out.errors.length) return { planFile, errors: out.errors };
  const raw = readRaw(sc), before = existsSync(mark) ? read(mark) : { flows: {}, sets: [] };
  // 사람이 에디터에서 고친 주제는 덮어쓰지 않는다
  const touched = (raw.flows || []).filter((f) => out.flows.some((n) => n.id === f.id) && before.flows[f.id] !== hash(f)).map((f) => f.id);
  if (touched.length && !replace) throw new Error(`주제 ${touched.join(', ')} 은(는) 초안을 만든 뒤에 고친 것이 있어 덮어쓰지 않습니다. 그래도 새로 만들려면 replace 를 주세요(지금 것은 작업 폴더에 남깁니다)`);
  if (touched.length) copyFileSync(sc.file, join(sc.work, `showcase-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`));
  raw.sets = { ...Object.fromEntries(Object.entries(raw.sets || {}).filter(([k]) => !before.sets.includes(k))), ...out.sets };
  raw.flows = [...(raw.flows || []).filter((f) => !before.flows[f.id] && !out.flows.some((n) => n.id === f.id)), ...out.flows];
  if (plan.audience) raw.product.audience = plan.audience;
  raw.app = { ...raw.app, main: raw.app?.main || scenes.app.main, loadingText: scenes.app.loadingText };
  saveShowcase(sc, raw);
  writeFileSync(mark, JSON.stringify({ flows: Object.fromEntries(out.flows.map((f) => [f.id, hash(f)])), sets: Object.keys(out.sets) }));
  return { planFile, made: 'showcase', sets: Object.keys(out.sets), steps: out.flows.flatMap((f) => f.chapters).reduce((a, c) => a + c.steps.filter((s) => s.shot).length, 0) };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), avoid = {};
  // --avoid=main-1:5:bottom,… 세트:단계 번호:쓰지 않을 쪽
  for (const v of (args.find((a) => a.startsWith('--avoid=')) || '').slice(8).split(',').filter(Boolean)) { const [s, n, d] = v.split(':'); (avoid[`${s}:${n}`] ||= []).push(d); }
  try {
    const r = draft(args.find((a) => !a.startsWith('--')), { fresh: args.includes('--new'), replace: args.includes('--replace'), place: args.includes('--place'), avoid });
    if (r.errors) { console.error(`plan.json 을 더 채워야 합니다 (${r.planFile}):`); r.errors.forEach((e) => console.error('  · ' + e)); process.exit(1); }
    if (r.made === 'plan') { say(`뼈대를 만들었습니다: ${r.planFile}`); say('사진(작업 폴더의 scenes/)을 열어 보고 이야기를 고른 뒤 문구를 채우고 다시 부르세요'); }
    else { say(`초안을 적었습니다: 세트 ${r.sets.join(', ')} · 단계 ${r.steps}`); say('다음: theme(apply) → capture → build → check'); }
  } catch (e) { console.error('초안 만들기 실패:', e.message); process.exit(1); }
}
