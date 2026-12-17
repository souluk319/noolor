// 장면 찾기(scenes)와 초안 만들기(draft)의 판단 규칙 시험. 실제 화면으로 처음부터 끝까지 도는 시험은 selftest 에 있다
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forbidRe } from './lib.mjs';
import { isLive, looseName, pageValue, scoreScene, steadyOnly, textPattern, textValue, whyNot } from './scenes.mjs';
import { compile, eul, sideOf, wrap, pointAt, placeOf } from './draft.mjs';

const rules = { forbid: forbidRe({ readonly: {} }), production: false };
const btn = (name, more = {}) => ({ kind: 'button', name, ...more });
const link = (name, href, more = {}) => ({ kind: 'link', name, href, sameOrigin: true, ...more });

test('바꾸거나 일을 벌일 수 있는 것은 누르지 않는다', () => {
  for (const n of ['저장', '주문 삭제', '지연 시간 다시 계산', '새 정책', '전체 재스캔', 'PULSE 동기화', '구성 저장', '차단 해제', '서버 재시작', '진단 시작', '사용하기', 'Run now', 'Delete', 'Edit', '']) assert.ok(whyNot(btn(n), rules), n);
  for (const n of ['필터', '내부 영향만', '지연', '스캔 완료 상세 보기', '조치 필요 43 자세히']) { if (n.startsWith('조치')) continue; assert.equal(whyNot(btn(n), rules), null, n); }
  assert.ok(whyNot(btn('검색', { submit: true }), rules));
  assert.ok(whyNot(btn('필터', { disabled: true }), rules));
});

test('링크는 같은 사이트 안에서 보기만 하는 것만 누른다', () => {
  assert.equal(whyNot(link('반입 승인', '/approvals'), rules), null);
  for (const l of [link('로그아웃', '/logout'), link('보고서', '/report/export'), link('규칙', '/rules/new'), link('새 요청', '/requests'), link('문서', 'https://x.test', { sameOrigin: false }), link('엑셀', '/a.xlsx', { download: true }), link('도움', '/h', { blank: true })]) assert.ok(whyNot(l, rules), l.name);
});

test('운영 환경에서는 버튼을 누르지 않는다', () => {
  const prod = { ...rules, production: true };
  assert.ok(whyNot(btn('필터'), prod));
  assert.equal(whyNot({ kind: 'tab', name: '이력' }, prod), null);
  assert.equal(whyNot(link('주문', '/orders'), prod), null);
});

const scene = (o) => ({ kind: 'link', name: '보기', changed: 0.2, rowsBefore: 0, rowsAfter: 0, to: '/a', fresh: [], ...o });
const T = (text, more = {}) => ({ text, ...more });

test('원인이 나타나는 장면이 그냥 바뀌는 장면보다 높고, 까닭을 남긴다', () => {
  const good = scoreScene(scene({ detail: true, fresh: [T('지연 사유: 허브에서 분류를 기다립니다')] })), plain = scoreScene(scene({ fresh: [T('목록')] }));
  assert.ok(good.score > plain.score + 4);
  assert.ok(good.why.some((w) => /원인/.test(w)));
});

test('데모에 나가면 안 되는 화면은 점수가 낮다', () => {
  const base = { detail: true, fresh: [T('차단 사유가 적혀 있습니다')] }, ok = scoreScene(scene(base)).score;
  for (const bad of [{ broken: true }, { empty: true }, { to: '/policies/new' }, { admin: true }, { name: 'qa-fixture-20261019' }]) assert.ok(scoreScene(scene({ ...base, ...bad })).score <= ok - 3, JSON.stringify(bad));
  assert.ok(scoreScene(scene({ changed: 0, fresh: [] })).score < 0);
  assert.ok(textValue(T('저장소 정보 조회 실패')) < 0);
});

test('관리 화면과 빈 화면은 뒤로, 다른 화면이 자주 말하는 기능은 앞으로', () => {
  const p = (name, text, more = {}) => ({ name, text, tables: [{ rows: 5 }], ...more });
  const all = [p('방화벽', '차단 5'), p('대시보드', '방화벽 차단'), p('로그', '방화벽 기록'), p('역할', '권한'), p('반품', '없음', { empty: true })];
  const [fw, , log, role, ret] = all.map((x) => pageValue(x, all));
  assert.ok(fw > log && role < 0 && ret < 0);
});

test('말풍선 문구를 세 줄 안에서 나눈다', () => {
  assert.equal(wrap('짧은 문구'), '짧은 문구');
  assert.equal(wrap('직접\n나눈 글'), '직접\n나눈 글');
  const w = wrap('약속한 날짜를 넘긴 주문이 몇 건인지 먼저 봅니다.').split('\n');
  assert.ok(w.length <= 3 && w.every((l) => [...l].length <= 21));
  assert.equal(eul('지연 중'), '을'); assert.equal(eul('필터'), '를');
});

test('말풍선은 화면 안에서 글자를 덜 가리는 쪽에 붙는다', () => {
  assert.equal(sideOf({ x: 0.2, y: 0.5, w: 0.1, h: 0.05 }), 'right');
  assert.notEqual(sideOf({ x: 0.85, y: 0.5, w: 0.12, h: 0.05 }), 'right');
  assert.notEqual(sideOf({ x: 0.2, y: 0.5, w: 0.1, h: 0.05 }, [], [[0.33, 0.4, 0.2, 0.2]]), 'right');
});

const box = { x: 0.3, y: 0.3, w: 0.1, h: 0.04 }, pt = (text) => ({ at: { text }, text, box });
const scenes = { stories: [{ id: 's1', page: '주문', open: { path: '/app/orders' }, look: [pt('지연 3')], boxes: [], moves: [{ kind: 'link', name: 'PD-1', at: { role: 'link', name: 'PD-1' }, box, see: [pt('사유')], boxes: [] }] }] };
const plan = () => ({ flows: [{ id: 'main', title: '제목', subtitle: '설명', chapters: [{ story: 's1', name: '주문', why: '왜', start: '눌러 보기', closing: '끝', steps: [{ look: 0, say: '먼저 봅니다.' }, { move: 0, say: '누릅니다.', see: [{ point: 0, say: '이유를 읽습니다.' }] }] }] }] });

test('문구만 적은 계획으로 찍을 순서와 단계를 만든다', () => {
  const r = compile({ base: 'http://x.test/app' }, scenes, plan());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.sets['main-1'].steps.map((s) => s.do), ['open', 'check', 'shot', 'clip', 'check', 'shot']);
  assert.equal(r.sets['main-1'].steps[0].path, '/orders');
  const steps = r.flows[0].chapters[0].steps;
  assert.deepEqual(steps.map((s) => s.shot || s.clip), ['01-start', '01-start', 'v01', '02-after']);
  assert.ok(steps[1].press);
  for (const s of steps.filter((x) => x.shot)) assert.ok((Array.isArray(s.at) ? s.at[0].replace('~', '') : s.at) in r.sets['main-1'].steps.find((x) => x.name === s.shot).targets);
});

test('빠진 문구, 없는 이야기, 건너뛴 순서를 알려 준다', () => {
  const p = plan(); p.flows[0].chapters[0].steps[0].say = ''; p.flows[0].chapters[0].steps[1].see = [];
  const e = compile({ base: 'http://x.test' }, scenes, p).errors.join('\n');
  assert.match(e, /첫 화면 문구/); assert.match(e, /달라졌는지/);
  const q = plan(); q.flows[0].chapters[0].story = 's9';
  assert.match(compile({ base: 'http://x.test' }, scenes, q).errors.join('\n'), /s9/);
  const z = plan(); z.flows[0].chapters[0].steps[1].move = 1;
  assert.match(compile({ base: 'http://x.test' }, scenes, z).errors.join('\n'), /차례대로/);
});

test('건수가 바뀌어도 같은 버튼을 찾는다', () => {
  const at = looseName({ role: 'link', name: '정책 위반 1,204 (최근 7일)', exact: true });
  assert.ok(at.re && new RegExp(at.name).test('정책 위반 9 (최근 7일)'));
  assert.ok(!new RegExp(at.name).test('정책 위반 없음 (최근 7일)'));
  assert.equal(looseName({ role: 'button', name: '필터' }), null);
  assert.equal(looseName({ css: '#a1' }), null);
});

test('찍기 전에 화면이 비거나 실패했는지 확인한다', () => {
  const s = structuredClone(scenes); s.stories[0].filled = false; s.stories[0].moves[0].filled = true;
  const [before, after] = compile({ base: 'http://x.test' }, s, plan()).sets['main-1'].steps.filter((x) => x.do === 'check').map((x) => new RegExp(x.notText));
  assert.ok(after.test('조건에 맞는 권고가 없습니다') && after.test('저장소 정보 조회 실패'));
  assert.ok(after.test('결과 0건') && !after.test('페이지당 20건') && !after.test('plexus 오류 취약점 0건'));   // 표 한 칸의 0건은 빈 화면이 아니다
  assert.ok(after.test('필터\n조건에 맞는 스캔 결과가 없습니다\n초기화') && !after.test('같은 입력을 다시 검사해도 누락된 정보가 새로 생기는 일은 없습니다. 원본 설정을 먼저 보완하세요.'));   // 설명 문장은 빈 화면이 아니다
  assert.ok(!before.test('처리할 것이 없습니다') && before.test('저장소 정보 조회 실패'));   // 처음부터 있던 안내는 문제가 아니다
});

test('장면을 다시 찾은 뒤에는 예전 번호로 만들지 않는다', () => {
  const s = { ...structuredClone(scenes), at: 'B' };
  assert.ok(compile({ base: 'http://x.test' }, s, { ...plan(), scenesAt: 'A' }).errors.some((e) => /다시 찾았다/.test(e)));
  assert.equal(compile({ base: 'http://x.test' }, s, { ...plan(), scenesAt: 'B' }).errors.length, 0);
});

test('촘촘한 표에서는 점이 옆줄로 넘어가지 않는다', () => {
  const box = { x: 0.6, y: 0.5, w: 0.35, h: 0.03 }, rows = [[0.6, 0.46, 0.35, 0.03], [0.6, 0.54, 0.35, 0.03]];
  assert.equal(sideOf(box, [], rows), 'left');                                         // 위아래에 줄이 있으면 옆에 붙인다
  assert.equal(pointAt('p', box, 'top')[3], -0.026);                                  // 옆에 아무것도 없으면 띄운다
  assert.ok(pointAt('p', box, 'top', [[0.6, 0.46, 0.35, 0.03]])[3] >= 0);              // 윗줄이 있으면 그 줄 안에 둔다
  assert.ok(pointAt('p', box, 'bottom', [[0.6, 0.54, 0.1, 0.03]])[3] <= 0);
});

test('몇 분 뒤에도 그대로 있을 장면만 남긴다', () => {
  const head = ['스캔', '패키지', '저장소', '검사 결과', '전체 7,831'], rows = (k) => Array.from({ length: 8 }, (_, i) => `${k}-${'가나다라마바사아'[i]}`);
  assert.ok(isLive([...head, ...rows('a')], [...head, ...rows('b')]));                      // 줄이 모두 바뀌었다
  assert.ok(!isLive([...head, ...rows('a')], ['스캔', '패키지', '저장소', '검사 결과', '전체 7,912', ...rows('a')]));   // 건수만 바뀌었다
  const a = { page: '스캔', score: 8, inRow: true }, b = { page: '스캔', score: 6, inRow: false }, c = { page: '방화벽', score: 7, inRow: true }, d = { page: '방화벽', score: 5, inRow: false };
  const r = steadyOnly([a, b, c, d], [{ moves: [a] }, { moves: [c] }, { moves: [d] }], new Set([d]), new Set(['스캔']));
  assert.deepEqual(r.scenes, [b, c]); assert.deepEqual(r.stories, [{ moves: [c] }]);
  assert.equal(steadyOnly([a], [{ moves: [a] }], new Set([a]), new Set()).scenes.length, 1);   // 하나도 안 남으면 그대로 둔다
});

test('윗줄과 틈이 좁으면 점을 그 틈에 둔다', () => {
  const box = { x: 0.74, y: 0.274, w: 0.11, h: 0.051 };
  assert.equal(pointAt('p', box, 'top', [[0.74, 0.222, 0.1, 0.02]])[3], -0.01); assert.equal(pointAt('p', box, 'top', [[0.74, 0.1, 0.1, 0.02]])[3], -0.026);
});

test('짚을 글자는 숫자가 달라져도, 요소 사이에 빈칸이 없어도 찾는다', () => {
  const re = new RegExp(textPattern('정책 위반 413건 · 대기 6,388건 (최근)'));
  assert.ok(re.test('정책 위반 7건 · 대기 12건 (최근)') && re.test(' 정책위반413건·대기6,388건(최근)\n') && !re.test('내 정책 위반 413건 · 대기 6,388건 (최근)'));
});
test('옆 칸이 바짝 붙어 있으면 점이 그 칸에 올라가지 않는다', () => {
  const box = { x: 0.6614, y: 0.387, w: 0.0851, h: 0.041 }, next = [0.757, 0.3986, 0.07, 0.018];
  assert.equal(pointAt('p', box, 'right', [])[2], 0.014); assert.equal(pointAt('p', box, 'right', [next])[2], 0.003); assert.notEqual(sideOf(box, [], [next]), 'right');
});

test('실제로 찍힌 자리가 있으면 말풍선을 그 자리에 맞춘다', () => {
  const at = (real) => compile({ base: 'http://x.test/app' }, scenes, plan(), real).flows[0].chapters[0].steps.filter((s) => s.shot);
  const low = at((set, shot, key) => (key === 'press' ? null : { x: 0.4, y: 0.86, w: 0.2, h: 0.03 })), was = at();
  assert.equal(low.length, was.length); assert.ok(low.filter((s) => !s.press).every((s) => s.dir !== 'bottom'));   // 맨 아래로 밀리면 아래에 붙이지 않는다
});

test('점검에서 걸린 쪽은 피해서 말풍선을 놓는다', () => {
  const steps = (avoid) => compile({ base: 'http://x.test/app' }, scenes, plan(), undefined, avoid).flows[0].chapters[0].steps, was = steps()[0].dir;
  const now = steps({ 'main-1:1': [was] }); assert.notEqual(now[0].dir, was); assert.equal(now[1].dir, steps()[1].dir);
});

test('찍힌 자리는 짚는 글자면 글자 폭, 누를 곳이면 전체를 쓴다', () => {
  const b = { left: 0.27, right: 0.56, top: 0.6, bottom: 0.7, tight: { x: 0.27, y: 0.64, w: 0.09, h: 0.02 } };
  assert.deepEqual(placeOf(b, 'p0'), b.tight); assert.ok(Math.abs(placeOf(b, 'press').w - 0.29) < 1e-9); assert.equal(placeOf(undefined, 'p0'), null);
});
