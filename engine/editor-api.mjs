// 에디터가 부르는 저장 기능. 고친 것은 showcase.json 한 곳에 들어가고 바로 다시 엮인다.
// 그래서 나중에 다시 찍거나 에이전트가 다시 엮어도 사람이 고친 문구·핀 위치·색이 남는다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from './build.mjs';
import { loadShowcase, PALETTES, resolveTheme, saveShowcase, syncPlayer } from './lib.mjs';

export const editorApi = (dirArg) => {
  // 에디터 미리보기는 쇼케이스 폴더의 재생기 사본을 싣는다. 예전에 엮은 폴더면 사본이 옛 판이라 배치·색 배합이 미리보기에 안 나오므로 먼저 맞춘다
  try { syncPlayer(loadShowcase(dirArg).dir); } catch { /* 쇼케이스 폴더가 아니면 열 때 알린다 */ }
  let backedUp = false;
  // 에디터는 showcase.json 만 다룬다. 제품 주소와 바꿀 이름(작업 폴더의 private.json)은 화면에 보내지도, 되돌리기 기록에 넣지도 않는다
  const open = () => { const sc = loadShowcase(dirArg); return { sc, raw: JSON.parse(readFileSync(sc.file, 'utf8')) }; };
  // 되돌리기 기록: 고치기 전·후의 파일 내용과 그때 보던 단계. 단계 id 가 순서 번호라 반대 동작을 만들지 않고 파일째 바꾼다.
  // 에디터가 켜져 있는 동안만 갖는다
  let past = [], future = [], last = null, typing = null;
  const count = () => ({ undo: past.length, redo: future.length });
  const rebuild = () => { try { const o = build(dirArg); return { ok: true, warn: o.warn, history: count() }; } catch (e) { return { ok: false, error: e.message, history: count() }; } };
  // at: 고친 단계, to: 고친 뒤 볼 단계, text: 문구만 고친 것인가
  const commit = (sc, raw, { flow = null, at = null, to = at, text = false } = {}) => {
    const before = readFileSync(sc.file, 'utf8');
    if (JSON.stringify(JSON.parse(before)) === JSON.stringify(raw)) return rebuild();   // 달라진 것이 없으면 기록하지 않는다
    if (!backedUp) {   // 이번에 처음 고칠 때 원래 파일을 한 번 남겨 둔다
      const dir = join(sc.work, 'backup'); mkdirSync(dir, { recursive: true });
      copyFileSync(sc.file, join(dir, `showcase-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`));
      backedUp = true;
    }
    if (last !== null && before !== last) { past = []; typing = null; }   // 밖에서 고친 내용보다 앞으로는 되돌리지 않는다
    saveShowcase(sc, raw);
    last = readFileSync(sc.file, 'utf8');
    future = [];
    // 같은 단계의 문구를 이어서 치면 저장이 여러 번 나뉘어 와도 한 번으로 묶는다
    const key = text ? `${flow}/${at}` : null, now = Date.now();
    if (key && typing?.key === key && now - typing.time < 3000) past.at(-1).after = last;
    else { past.push({ before, after: last, flow, at, to }); if (past.length > 100) past.shift(); }
    typing = key && { key, time: now };
    return rebuild();
  };
  const travel = (from, into, side) => {
    const sc = loadShowcase(dirArg), e = from().at(-1);
    if (!e) return { ok: true, none: true, history: count() };
    if (readFileSync(sc.file, 'utf8') !== last) {
      past = []; future = []; typing = null; last = null;
      return { ok: false, error: '에디터 밖에서 내용이 바뀌어 되돌리지 않았습니다. 바뀐 내용을 불러왔습니다', history: count() };
    }
    writeFileSync(sc.file, e[side]);
    last = e[side]; typing = null;
    into().push(from().pop());
    return { ...rebuild(), flow: e.flow, id: side === 'before' ? e.at : e.to };
  };
  const find = (raw, flow, id) => {
    const f = raw.flows.find((x) => x.id === flow); if (!f) throw new Error('없는 주제: ' + flow);
    const m = /^c(\d+)-(\d+)$/.exec(id); if (!m) throw new Error('고칠 수 없는 단계: ' + id);
    const ch = f.chapters[Number(m[1])], k = Number(m[2]) - 1, st = ch?.steps[k];
    if (!st || st.clip) throw new Error('고칠 수 없는 단계: ' + id);
    return { f, ch, k, st };
  };
  // 그 화면을 찍을 때 위치를 읽어 둔 요소들(핀이 가리킬 수 있는 곳)
  const targetsOf = (sc, set, shot) => {
    try { const m = JSON.parse(readFileSync(join(sc.dir, 'assets', set, 'meta.json'), 'utf8')).shots[shot] || {}; return Object.entries(m).filter(([, v]) => v).map(([k, v]) => ({ key: k, text: (v.text || '').slice(0, 24) })); } catch { return []; }
  };
  const targetName = (at) => String(Array.isArray(at) ? at[0] : at || '').replace(/~$/, '');
  return {
    'GET /__api/state': () => {
      const { sc, raw } = open();
      const themeFile = join(sc.work, 'theme.json');
      let warn = [];
      try { warn = build(dirArg).warn; } catch (e) { warn = ['엮기 실패: ' + e.message]; }
      return {
        history: count(), product: raw.product, theme: { ...sc.cfg.theme }, viewport: sc.cfg.browser.viewport, warn,
        // 보여 주는 방식과 색 배합: 고른 값(design·theme)과, 자동으로 정해진 색을 보여 주려고 푼 값(look)
        design: raw.design || null, palettes: PALETTES, look: (() => { try { return resolveTheme(sc.cfg.theme).theme; } catch { return null; } })(),
        colors: existsSync(themeFile) ? JSON.parse(readFileSync(themeFile, 'utf8')) : null,
        flows: raw.flows.map((f) => ({
          id: f.id, title: f.title, subtitle: f.subtitle,
          chapters: f.chapters.map((c, i) => ({
            index: i, name: c.name, why: c.why || c.desc || '', closing: c.closing || '',
            steps: c.steps.map((s, k) => (s.clip ? { id: `c${i}-${k + 1}`, clip: s.clip, play: !!s.play } : { id: `c${i}-${k + 1}`, say: s.say, dir: s.dir || 'right', zoom: s.zoom || false, press: !!s.press, pinned: !!s.pin, shot: s.shot, target: typeof targetName(s.at) === 'string' && !/^\d/.test(targetName(s.at)) ? targetName(s.at) : '', targets: targetsOf(sc, s.set || c.set, s.shot) })),
          })),
        })),
      };
    },
    'POST /__api/step': (u, b) => {
      const { sc, raw } = open();
      const { st } = find(raw, b.flow, b.id);
      if (typeof b.say === 'string') st.say = b.say.replace(/\r/g, '').trim();
      if (['right', 'left', 'top', 'bottom'].includes(b.dir)) st.dir = b.dir;
      if ('zoom' in b) { if (b.zoom) st.zoom = typeof b.zoom === 'number' ? Math.max(1.1, Math.min(2.2, b.zoom)) : true; else delete st.zoom; }
      if ('pin' in b) { if (Array.isArray(b.pin)) st.pin = b.pin.map((n) => Math.round(Math.max(0.01, Math.min(0.99, n)) * 10000) / 10000); else delete st.pin; }
      // 가리킬 요소를 바꾼다: 찍을 때 읽어 둔 요소 가운데서만 고른다. 손으로 옮긴 핀 자리는 지운다
      if (typeof b.target === 'string') {
        const { ch } = find(raw, b.flow, b.id);
        if (!targetsOf(sc, st.set || ch.set, st.shot).some((t) => t.key === b.target)) throw new Error('그 화면에서 위치를 읽어 둔 요소가 아닙니다: ' + b.target);
        st.at = st.press ? b.target : [b.target + '~', 'r', 0.012]; delete st.pin;
      }
      return commit(sc, raw, { flow: b.flow, at: b.id, text: Object.keys(b).every((k) => ['flow', 'id', 'say'].includes(k)) });
    },
    // 같은 화면을 설명하는 단계를 하나 더 넣는다(지금 단계 바로 뒤). 화면이 넘어가는 순서는 그대로다
    'POST /__api/add': (u, b) => {
      const { sc, raw } = open();
      const { ch, k, st } = find(raw, b.flow, b.id);
      const at = Array.isArray(st.at) ? [...st.at] : st.at;
      const fresh = { shot: st.shot, ...(st.set ? { set: st.set } : {}), at, dir: st.dir || 'right', say: '여기에 설명을\n적어 주세요.', ...(st.zoom ? { zoom: st.zoom } : {}) };
      // 누를 곳 단계 뒤에는 영상이 오므로, 그때는 앞에 넣는다
      const j = st.press ? k : k + 1;
      ch.steps.splice(j, 0, fresh);
      const id = `${b.id.split('-')[0]}-${j + 1}`;
      return { ...commit(sc, raw, { flow: b.flow, at: b.id, to: id }), id };
    },
    'POST /__api/chapter': (u, b) => {
      const { sc, raw } = open();
      const c = raw.flows.find((x) => x.id === b.flow)?.chapters[b.index]; if (!c) throw new Error('없는 챕터');
      if (typeof b.why === 'string') c.why = b.why.trim();
      if (typeof b.closing === 'string') c.closing = b.closing.trim();
      return commit(sc, raw, { flow: b.flow, at: b.id });
    },
    // 같은 화면을 설명하는 이웃 단계끼리만 순서를 바꾼다(화면이 다른 단계는 영상과 엮여 있어 순서를 바꾸면 흐름이 깨진다)
    'POST /__api/move': (u, b) => {
      const { sc, raw } = open();
      const { ch, k, st } = find(raw, b.flow, b.id);
      const j = k + (b.by < 0 ? -1 : 1), other = ch.steps[j];
      if (!other || other.clip || other.shot !== st.shot || other.press || st.press) throw new Error('같은 화면을 설명하는 이웃 단계끼리만 순서를 바꿀 수 있습니다');
      [ch.steps[k], ch.steps[j]] = [other, st];
      const id = `${b.id.split('-')[0]}-${j + 1}`;
      return { ...commit(sc, raw, { flow: b.flow, at: b.id, to: id }), id };
    },
    'POST /__api/remove': (u, b) => {
      const { sc, raw } = open();
      const { ch, k, st } = find(raw, b.flow, b.id);
      if (st.press) throw new Error('누를 곳 단계는 지울 수 없습니다(다음 화면으로 넘어가는 단계입니다)');
      ch.steps.splice(k, 1);
      return commit(sc, raw, { flow: b.flow, at: b.id });
    },
    'POST /__api/theme': (u, b) => {
      const { sc, raw } = open();
      const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : null);
      raw.theme = { ...(raw.theme || {}) };
      if (hex(b.accent)) { raw.theme.accent = hex(b.accent); raw.theme.highlight = hex(b.accent); if (raw.theme.palette === 'product') raw.theme.product = hex(b.accent); }
      if (hex(b.surface)) raw.theme.surface = hex(b.surface);
      // 색 배합: 고르면 하나씩 덮은 색(custom)은 비운다. null 이면 배합을 쓰지 않는다(예전 색)
      if ('palette' in b) {
        if (b.palette !== null && !PALETTES[b.palette]) throw new Error('없는 색 배합: ' + b.palette);
        if (b.palette) raw.theme.palette = b.palette; else delete raw.theme.palette;
        delete raw.theme.custom;
      }
      // 하나씩 덮기: 값이 null 이면 배합의 색(또는 자동)으로 돌아간다
      if (b.custom && typeof b.custom === 'object') {
        if (!raw.theme.palette) throw new Error('색 배합을 먼저 고릅니다');
        const c = { ...(raw.theme.custom || {}) };
        for (const [k, v] of Object.entries(b.custom)) {
          if (!['bg', 'title', 'accent', 'surface', 'onAccent', 'shadow'].includes(k)) throw new Error('고칠 수 없는 색: ' + k);
          if (v === null) delete c[k]; else if (hex(v)) c[k] = hex(v); else throw new Error('색은 #rrggbb 꼴로 적는다: ' + k);
        }
        if (Object.keys(c).length) raw.theme.custom = c; else delete raw.theme.custom;
      }
      return commit(sc, raw);
    },
    // 보여 주는 방식: original(design 없음: 예전 모습) · remote · stage · story, 설명 방식, 제어기 자리
    'POST /__api/design': (u, b) => {
      const { sc, raw } = open();
      if (b.layout === 'original') delete raw.design;
      else {
        const d = { layout: 'remote', guide: 'bubble', ...(raw.design || {}) };
        if (b.layout) { if (!['remote', 'stage', 'story'].includes(b.layout)) throw new Error('없는 배치: ' + b.layout); d.layout = b.layout; }
        if (b.guide) { if (!['bubble', 'line', 'mini'].includes(b.guide)) throw new Error('없는 설명 방식: ' + b.guide); d.guide = b.guide; }
        if (b.controls) { if (!['overlay', 'below'].includes(b.controls)) throw new Error('없는 제어기 자리: ' + b.controls); d.controls = b.controls; }
        raw.design = d;
      }
      return commit(sc, raw);
    },
    'POST /__api/undo': () => travel(() => past, () => future, 'before'),
    'POST /__api/redo': () => travel(() => future, () => past, 'after'),
  };
};
