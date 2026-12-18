import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { auto } from './auto.mjs';
import { fillPlan, initialRule, lookPlan, nameIssues, nameRule, personIssues, pickFocus, planIssues, sweepNames, testLines, fullNames, testImages, testNames, testPackages, until, writePlan } from './write.mjs';

const see = (...t) => t.map((text) => ({ text }));
const scenes = {
  at: 'A', pages: { 홈: { shot: '01.jpg', look: see('지연 중 3') } },
  stories: [{ id: 's1', page: '홈', score: 12, shot: '01.jpg', look: see('지연 중 3'), moves: [{ name: '지연 중 3', kind: 'click', shot: '02.jpg', see: see('PD-1042 기다림') }, { name: 'PD-1042', kind: 'click', shot: '03.jpg', see: see('늦는 이유') }] }],
  scenes: [{ id: 'm1', page: '홈', name: '주문 목록', kind: 'click', score: 8, shot: '04.jpg', see: see('주문') }],
};
const ch = (o = {}) => ({ use: 's1', name: '배송 지연', why: '늦는 주문을 먼저 압니다.', start: '늦는 주문 보기', closing: '이유를 찾았습니다', look: [{ point: 0, say: '늦은 주문이 있는지 봅니다.' }], moves: [{ say: "'지연 중'을 눌러 늦은 것만 남깁니다.", see: [{ point: 0, say: 'PD-1042 가 기다리고 있습니다.' }] }], ...o });
const plan = (o = {}) => ({ audience: '운영 담당', pain: 'a', promise: 'b', tab: '배송', title: '늦는 배송을 먼저 압니다', subtitle: '늦는 주문을 직접 눌러 보세요.', chapters: [ch()], ...o });
const make = (extra = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'write-')), put = (p, v) => { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), JSON.stringify(v)); };
  put('showcase.json', { product: { name: 'Acme', url: 'https://example.org' }, sets: {}, flows: [] }); put('.work/scenes/scenes.json', scenes);
  for (const [k, v] of Object.entries(extra)) put(k, v);
  return dir;
};
const json = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));

test('기준: 숫자, 없는 버튼 이름, 꾸민 말, 없는 번호를 거른다', () => {
  assert.deepEqual(planIssues(scenes, plan()), []);
  const bad = (c) => planIssues(scenes, plan({ chapters: [c] })).join('\n');
  assert.match(bad(ch({ look: [{ point: 0, say: '늦은 주문 3건을 봅니다.' }] })), /숫자 3/);
  assert.match(bad(ch({ moves: [{ say: "'설정'을 누릅니다.", see: [{ point: 0, say: '봅니다.' }] }] })), /버튼에 적힌 글자가 아니다/);
  assert.match(bad(ch({ why: '빠르게 처리합니다.' })), /쓰지 않기로 한 말/);
  assert.match(bad(ch({ moves: [{ say: "'지연 중'을 누릅니다.", see: [{ point: 5, say: '봅니다.' }] }] })), /5번 글자가 없다/);
  assert.match(bad(ch({ use: 's9' })), /없는 번호/);
  assert.match(planIssues(scenes, plan({ chapters: [ch(), ch()] })).join('\n'), /두 번 쓰지 않는다/);
});

test('한 화면으로 챕터를 여럿 만들면 다른 화면을 쓰게 한다', () => {
  const two = plan({ chapters: [ch(), ch({ use: 'm1', moves: [{ say: "'주문 목록'을 엽니다.", see: [{ point: 0, say: '주문을 봅니다.' }] }] })] });
  assert.match(planIssues(scenes, two, [{ page: '홈' }, { page: '반품' }]).join(), /둘 이상[^]*반품/);
  assert.deepEqual(planIssues(scenes, two, [{ page: '홈' }]), []);   // 쓸 화면이 하나뿐이면 괜찮다
});

test('어긋나면 이유를 붙여 다시 묻고, 끝내 안 되면 멈춘다', async () => {
  const asked = [], ask = async (r) => { asked.push(r.prompt); return asked.length; };
  assert.equal(await until(ask, { prompt: 'P' }, (x) => (x < 2 ? ['짧다'] : [])), 2);
  assert.ok(asked[0] === 'P' && /고칠 것[^]*짧다/.test(asked[1]));
  await assert.rejects(until(ask, { prompt: 'P' }, () => ['늘 틀림']), /3번 써도/);
});

test('구성안: 답을 plan.json 꼴로 적고 어느 장면 찾기 것인지 남긴다', async () => {
  const dir = make(); await writePlan(dir, async () => plan());
  const p = json(dir, 'plan.json'), c = p.flows[0].chapters[0];
  assert.equal(p.scenesAt, 'A'); assert.equal(c.story, 's1'); assert.deepEqual(c.steps.map((s) => s.look ?? `m${s.move}`), [0, 'm0']);
});

test('빈 챕터만 다시 쓴다', async () => {
  const dir = make(); await writePlan(dir, async () => plan());
  const p = json(dir, 'plan.json'); p.flows[0].chapters.push({ scene: 'm1', name: '홈', why: '', start: '보기', closing: '', steps: [{ move: 0, say: '', see: [{ point: 0, say: '' }] }] }); writeFileSync(join(dir, 'plan.json'), JSON.stringify(p));
  let n = 0; await fillPlan(dir, async () => { n++; return ch({ title: '늦는 배송을 먼저 압니다', subtitle: '주문 목록을 눌러 보세요.', use: 'm1', look: [], moves: [{ say: "'주문 목록'을 엽니다.", see: [{ point: 0, say: '주문을 봅니다.' }] }] }); });
  const q = json(dir, 'plan.json').flows[0].chapters;
  assert.equal(json(dir, 'plan.json').flows[0].subtitle, '주문 목록을 눌러 보세요.');   // 챕터가 바뀌면 부제도 맞춘다
  assert.equal(n, 1); assert.equal(q[0].why, p.flows[0].chapters[0].why); assert.equal(q[1].steps[0].say, "'주문 목록'을 엽니다.");
});

test('사진 검토: 단계 사진 이름을 맞춰 주고 고친 챕터만 바꾼다', async () => {
  const dir = make({ '.work/shots/main/c0-1.png': 1, '.work/shots/main/c0-2.png': 1, '.work/shots/main/c0-4.png': 1 }); await writePlan(dir, async () => plan());
  let prompt; const same = await lookPlan(dir, async (r) => { prompt = r.prompt; return { fixes: [{ chapter: 0, problem: 'x', chapterNow: ch() }], cannot: ['c0-1.png 이름이 보인다'] }; });
  for (const p of ['c0-1.png', 'c0-2.png', 'c0-4.png']) assert.ok(prompt.includes(p));
  assert.equal(same.fixes.length, 0); assert.equal(same.cannot.length, 1);   // 달라진 것이 없으면 고친 것으로 세지 않는다
  const r = await lookPlan(dir, async () => ({ fixes: [{ chapter: 0, problem: '어긋남', chapterNow: ch({ why: '늦는 이유를 압니다.' }) }], cannot: [] }));
  assert.equal(r.fixes[0].set, 'main-1'); assert.equal(json(dir, 'plan.json').flows[0].chapters[0].why, '늦는 이유를 압니다.');
});

test('중심 화면: 목록에 없는 이름은 다시 고르게 한다', async () => {
  const dir = make({ '.work/explore/pages.json': { pages: ['가', '나', '다', '라', '마', '바'].map((name) => ({ name, shot: `${name}.jpg` })) } });
  let n = 0; assert.deepEqual(await pickFocus(dir, async () => ({ product: 'p', focus: n++ ? ['가', '나', '다'] : ['가', '나', '하'] })), ['가', '나', '다']);
});

// 도구를 흉내 내 순서만 본다
const play = async (reviews, look = { fixes: [], cannot: [] }, opt = {}) => {
  const dir = make({ '.work/review/review.json': {}, 'plan.json': opt.plan || { flows: [] } }), calls = [], waits = [], ok = { fixed: [], todo: [], questions: [], recapture: [], chapters: [] };
  const run = async (t, ...a) => { calls.push([t, ...a].join(' ')); if (t === 'review') writeFileSync(join(dir, '.work/review/review.json'), JSON.stringify({ ...ok, ...(reviews.shift() || {}) })); return { code: opt.fail === t ? 1 : 0, text: '✘ 문제 1' }; };
  const ai = { pickFocus: async () => ['가'], writePlan: async () => ({ chapters: ['a'] }), fillPlan: async () => { calls.push('FILL'); }, lookPlan: async () => { calls.push('LOOK'); if (opt.lookFail) throw new Error('3번 써도'); return Array.isArray(look) ? look.shift() : look; }, sweepNames: async () => { const s = opt.sweep?.shift(); if (s === 'fail') throw new Error('3번 써도'); return { names: [], nameSets: [], left: [], ...s }; } };
  return { r: await auto(dir, { run, ai, log: () => {}, wait: async (s) => { waits.push(s); } }), calls, dir, waits };
};

test('한 번에: 문제가 없으면 한 바퀴로 끝난다', async () => {
  const { r, calls } = await play([]);
  assert.deepEqual(calls, ['explore', 'scenes --focus=가', 'draft', 'theme --apply', 'capture', 'review --apply', 'draft --place', 'build', 'shots main', 'LOOK', 'check']); assert.ok(r.ok);
});
test('한 번에: 바뀐 챕터만 문구를 쓰고 그 세트만 다시 찍는다', async () => {
  const { r, calls } = await play([{ recapture: ['main-2'], chapters: [{ refill: true }] }]);
  assert.ok(r.ok && calls.includes('FILL') && calls.includes('capture main-2'));
});
test('한 번에: 사진에서 고친 챕터를 다시 찍고, 못 고친 것은 남은 것으로 알린다', async () => {
  const { r, calls } = await play([], { fixes: [{ set: 'main-1', problem: 'x' }], cannot: ['이름이 보인다'] });
  assert.ok(calls.includes('capture main-1') && calls.filter((c) => c === 'LOOK').length === 3);   // 고친 것이 있으면 다시 보되 세 번까지
  assert.ok(!r.ok && /이름이 보인다/.test(r.left[0]));
});
test('한 번에: 끝내 안 되면 성공이라고 하지 않는다', async () => {
  const again = { recapture: ['main-1'], todo: ['로딩'], chapters: [] }, { r, calls, waits } = await play([again, again, again, again]);
  assert.ok(!r.ok && r.left.length && !calls.includes('check')); assert.deepEqual(waits, [30, 120, 240]);   // 연달아 찍지 않는다
  assert.ok(!(await play([], undefined, { fail: 'check' })).r.ok);
  await assert.rejects(play([], undefined, { fail: 'capture' }), /capture 에서 멈췄다/);
});
test('한 번에: 끝내 안 되는 챕터는 빼고 나머지로 완성한다', async () => {
  const bad = { recapture: ['main-2'], todo: ['자리'], chapters: [{ flow: 'main', index: 1, set: 'main-2', name: '둘째' }] };
  const { r, calls, dir } = await play([bad, bad, bad, bad], undefined, { plan: { flows: [{ id: 'main', chapters: [{ name: '첫째' }, { name: '둘째' }] }] } });
  assert.ok(r.ok && calls.at(-1) === 'check' && r.history.some((x) => /뺐다: 둘째/.test(x)));
  assert.deepEqual(json(dir, 'plan.json').flows[0].chapters.map((c) => c.name), ['첫째']);
});
test('한 번에: 두 번 고쳐도 안 된 챕터도 빼고 다시 찍는다', async () => {
  const stop = { todo: ['비었다'], chapters: [{ flow: 'main', index: 0, set: 'main-1', name: '첫째', stop: true }] };
  const { r, calls, dir } = await play([stop], undefined, { plan: { flows: [{ id: 'main', chapters: [{ name: '첫째' }, { name: '둘째' }] }] } });
  assert.ok(r.ok && calls.filter((c) => c === 'capture').length === 2);
  assert.deepEqual(json(dir, 'plan.json').flows[0].chapters.map((c) => c.name), ['둘째']);
  assert.deepEqual(json(dir, '.work/review/state.json'), {});   // 실패 횟수를 물려주지 않는다
  // 하나뿐인 챕터는 빼지 않고 알린다
  assert.ok(!(await play([stop], undefined, { plan: { flows: [{ id: 'main', chapters: [{ name: '첫째' }] }] } })).r.ok);
});

test('시험용 이름: 표시가 붙은 것만 후보로 보고, 그 글자만 바꾼다', () => {
  assert.deepEqual(testNames('issue2705-staging-20261020 demo-pypi-qa-20261126 GHSA-2qrg-x229-3v8q CVE-2026-12345 commons-collections log4j-core 2026-12-17 npm-release 홍길동'), ['issue2705-staging-20261020', 'demo-pypi-qa-20261126']);
  const [re, g, to] = nameRule('so0-maven', 'maven-main');
  assert.equal('so0-maven so0-maven-proxy so0-maven'.replace(new RegExp(re, g), to), 'maven-main so0-maven-proxy maven-main');
  const pool = ['a1-x', 'b2-y'], bad = (names) => nameIssues(names, pool, '본문 npm-main').join();
  assert.equal(bad([{ from: 'a1-x', to: 'npm-release' }, { from: 'b2-y', to: 'npm-proxy' }]), '');
  assert.match(bad([{ from: '홍길동', to: 'npm-release' }]), /후보에도 화면에도 없/);
  assert.match(bad([{ from: 'a1-x', to: 'npm-qa-20261126' }]), /시험 표시/);
  assert.match(bad([{ from: 'a1-x', to: 'npm-release' }, { from: 'b2-y', to: 'npm-release' }]), /겹친다/);
  assert.match(bad([{ from: 'a1-x', to: 'npm-main' }]), /겹친다/);
});
test('사진 검토: 시험용 이름을 가림 규칙에 더하고, 누를 곳에 쓰는 이름은 두며, 있던 규칙을 지킨다', async () => {
  const dir = make({ '.work/shots/main/c0-1.png': 1 }); await writePlan(dir, async () => plan());
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify({ product: { name: 'Acme', url: 'https://example.org' }, mask: [['A', 'g', 'B']], sets: { 'main-1': { steps: [{ do: 'click', at: 'issue\\d+-used' }] } }, flows: [] }));
  mkdirSync(join(dir, '.work/text/main-1'), { recursive: true }); writeFileSync(join(dir, '.work/text/main-1/01-start.txt'), 'qc3483-release-target\nissue77-used');
  let prompt; const r = await lookPlan(dir, async (q) => { prompt = q.prompt; return { fixes: [], cannot: [], names: [{ from: 'qc3483-release-target', to: 'release-target' }] }; });
  assert.ok(prompt.includes('qc3483-release-target') && !prompt.includes('issue77-used'));
  assert.deepEqual(r.nameSets, ['main-1']); assert.deepEqual(json(dir, 'showcase.json').mask.map((m) => m[2]), ['B', 'release-target']);
});
test('한 번에: 시험용 이름을 바꾸면 다시 찍어 한 번 더 보고, 처음 본 문제는 남기지 않는다', async () => {
  const { r, calls } = await play([], [{ fixes: [], cannot: ['시험용 이름이 보인다'], names: [{ from: 'qa-1-x', to: 'npm-main' }], nameSets: ['main-2'] }, { fixes: [], cannot: [], names: [] }]);
  assert.ok(r.ok && calls.includes('capture main-2') && calls.filter((c) => c === 'LOOK').length === 2);
  assert.deepEqual(r.renamed, [{ from: 'qa-1-x', to: 'npm-main' }]);
});

test('사람·계정 이름: 화면에 있는 글자만, 데모 꼴로만 바꾼다', () => {
  const bad = (from, to) => personIssues([{ from, to }], '프로필 Hong-Admin\n@hong-id\n요청자 admin\nAcme\n홍길동님', '누를 곳 hong-press', 'Acme').join();
  assert.equal(bad('Hong-Admin', 'Demo Admin') + bad('hong-id', 'demo-user') + bad('홍길동', '데모 사용자'), '');
  assert.ok(!new RegExp(nameRule('이수', '')[0]).test('과정 이수하기'));   // 다른 낱말 속 글자는 바꾸지 않는다
  assert.match(bad('없는이름', '데모 사용자'), /화면 글자에 없다/); assert.match(bad('admin', 'demo'), /이름이 아니다/); assert.match(bad('Acme', 'Demo'), /이름이 아니다/);
  assert.match(bad('hong-id', '김철수'), /demo 나 데모로/); assert.match(bad('hong-press', 'demo-user'), /바꿀 수 없다/);
});
test('사진 검토: AI 가 놓친 로그인 계정 아이디도 바꾼다', async (t) => {
  const dir = make({ '.work/shots/main/c0-1.png': 1 }); await writePlan(dir, async () => plan());
  process.env.WRITE_TEST_ID = 'hong-id'; t.after(() => { delete process.env.WRITE_TEST_ID; });
  writeFileSync(join(dir, 'showcase.json'), JSON.stringify({ product: { name: 'Acme', url: 'https://example.org' }, login: { userEnv: 'WRITE_TEST_ID', passEnv: 'X' }, sets: {}, flows: [] }));
  mkdirSync(join(dir, '.work/text/main-1'), { recursive: true }); writeFileSync(join(dir, '.work/text/main-1/01-start.txt'), '@hong-id');
  const r = await lookPlan(dir, async () => ({ fixes: [], cannot: [], names: [], people: [] }));
  assert.deepEqual(r.names, [{ from: 'hong-id', to: 'demo-user' }]); assert.equal('@hong-id'.replace(new RegExp(json(dir, 'showcase.json').mask[0][0], 'g'), 'demo-user'), '@demo-user');
});

test('시험용 이름: 짧은 날짜와 긴 난수가 붙은 것도 후보다', () => {
  assert.deepEqual(testNames('oci-fresh-1013-p ocp-images-0d15b4950bdaecbea698eb1b utf-8 server-8080 jackson-databind base-2024 feature-facade'), ['oci-fresh-1013-p', 'ocp-images-0d15b4950bdaecbea698eb1b']);
});
test('프로필 머리글자: 이름 바로 윗줄에 따로 선 것만 바꾼다', () => {
  assert.deepEqual(initialRule('K7k-Admin', 'Demo Admin', '로그\nKA\nK7k-Admin\n@id'), ['^\\s*KA\\s*$', 'g', 'DA']);
  assert.equal(initialRule('K7k-Admin', 'Demo Admin', '로그\n전체\nK7k-Admin'), null); assert.equal(initialRule('hong-id', 'demo-user', '@hong-id'), null);
});
test('한 번에: 늦게 생긴 첫 문제는 짧게 기다린다', async () => {
  const { r, waits } = await play([{ recapture: ['main-1'] }, { recapture: ['main-1'], todo: ['로딩'] }]);
  assert.ok(r.ok); assert.deepEqual(waits, [30]);
});
test('한 번에: 가릴 것 때문에 다시 찍은 것은 실패로 세지 않는다', async () => {
  const mask = { recapture: ['main-1'], chapters: [] }, bad = { ...mask, todo: ['자리'], chapters: [{ flow: 'main', index: 0, set: 'main-1', name: '첫째' }] };
  const { r, dir } = await play([mask, mask, bad, bad, bad], undefined, { plan: { flows: [{ id: 'main', chapters: [{ name: '첫째' }, { name: '둘째' }] }] } });
  assert.ok(r.ok); assert.equal(json(dir, 'plan.json').flows[0].chapters.length, 2);   // 핵심 챕터를 섣불리 빼지 않는다
});
test('시험용 이름: 난수가 붙은 패키지와 시험 표시가 든 한 줄', () => {
  assert.deepEqual(testPackages('pkg:npm/acme-qc-0272ee3e-1bf77df64bb1@1.0.0 test-exclude@6.0.0 @babel/preset-env@8.0.7 commons-collections@3.2.1'), ['acme-qc-0272ee3e-1bf77df64bb1', 'test-exclude']);
  assert.deepEqual(testLines('Acme QC 0272ee3e · npm test only\ndefault-block-critical\n정책 위반 413건\nsha256 a8560b36e8b8\nOSV 취약점 확인'), ['Acme QC 0272ee3e · npm test only']);
  assert.equal(nameIssues([{ from: 'Acme QC 1', to: '외부 패키지 차단' }], ['Acme QC 1'], '').join(), ''); assert.match(nameIssues([{ from: 'Acme QC 1', to: 'Acme QC' }], ['Acme QC 1'], '').join(), /시험 표시/);
});
test('한 번에: 점검에 걸린 말풍선은 다른 쪽에 놓고 다시 점검한다', async () => {
  const dir = make({ '.work/review/review.json': {}, 'plan.json': { flows: [] } }), calls = []; let n = 0;
  const sc = json(dir, 'showcase.json'); writeFileSync(join(dir, 'showcase.json'), JSON.stringify({ ...sc, flows: [{ id: 'main', chapters: [{ set: 'main-1', steps: [{ shot: 'a', dir: 'right' }, { shot: 'a', dir: 'bottom' }] }] }] }));
  const run = async (t, ...a) => { calls.push([t, ...a].join(' ')); if (t === 'review') writeFileSync(join(dir, '.work/review/review.json'), JSON.stringify({ fixed: [], todo: [], questions: [], recapture: [], chapters: [] })); return t === 'check' && !n++ ? { code: 1, text: '✘ 크롬\n    · main/c0-2 핀이 그 요소의 글자를 가림\n' } : { code: 0, text: '' }; };
  const r = await auto(dir, { run, log: () => {}, wait: async () => {}, ai: { pickFocus: async () => ['가'], writePlan: async () => ({ chapters: [] }), fillPlan: async () => {}, lookPlan: async () => ({ fixes: [], cannot: [] }), sweepNames: async () => ({ names: [], nameSets: [], left: [] }) } });
  assert.ok(r.ok); assert.deepEqual(calls.slice(-5), ['check', 'draft --place --avoid=main-1:2:bottom', 'build', 'check', 'shots main']);
});
test('한 번에: 제품이 잠시 작업 중이면 세 번까지 기다렸다 다시 찍고, 그래도 그대로면 알린다', async () => {
  const busy = { fixes: [], cannot: [], retake: [{ set: 'main-1', problem: '동기화 대기 띠' }] }, good = { fixes: [], cannot: [] };
  const a = await play([], [busy, good]); assert.ok(a.r.ok && a.calls.includes('capture main-1')); assert.deepEqual(a.waits, [120]);
  const b = await play([], [busy, busy, busy, busy]); assert.ok(!b.r.ok && /동기화 대기 띠/.test(b.r.left[0])); assert.deepEqual(b.waits, [120, 300, 600]);
});
test('시험용 이름: 후보에 없어도 화면에 그대로 있으면 받고, 누를 곳에 쓰이면 받지 않는다', () => {
  const ask = (from, used = '') => nameIssues([{ from, to: 'web-image' }], [], 'library/native-2590 gs-eicar-rust@1.0.0', used).join();
  assert.equal(ask('native-2590') + ask('gs-eicar-rust'), ''); assert.match(ask('eicar-rust'), /화면에도 없/); assert.match(ask('native-2590', 'text native-#'), /바꿀 수 없다/);
});
test('시험 삼아 적은 한 줄은 그 줄 전체일 때만 단정한 말로 바꾼다', () => {
  const ask = (from, to, used = '') => nameIssues([{ from, to }], [], '보완 대기 중\n요청사유가 성의없음.\n정책 위반 413건', used).join();
  assert.equal(ask('요청사유가 성의없음.', '요청 사유 보완 필요'), ''); assert.match(ask('사유가 성의없음', '사유 보완'), /화면에도 없/); assert.match(ask('요청사유가 성의없음.', '보완 3건'), /짧은 이름/);
  assert.equal('요청사유가 성의없음.'.replace(new RegExp(nameRule('요청사유가 성의없음.', '')[0], 'g'), '요청 사유 보완 필요'), '요청 사유 보완 필요');
});
test('뒤가 잘린 이름은 화면 글자에서 온전한 이름을 찾아 바꾼다', () => {
  const text = 'library/alpine-2590-20261019-a1@sha256:ab\nlibrary/alpine-2590-20261019-b2\nlibrary/native-2590', cut = (from) => fullNames([{ from, to: 'web-image' }], text);
  assert.deepEqual(cut('library/alpine-2590-20261019…'), [{ from: 'alpine-2590-20261019-a1', to: 'web-image' }, { from: 'alpine-2590-20261019-b2', to: 'web-image-b' }]);
  assert.deepEqual(cut('native-2...'), [{ from: 'native-2590', to: 'web-image' }]); assert.equal(cut('없는-이름-1…')[0].from, '없는-이름-1…'); assert.equal(cut('native-2590')[0].from, 'native-2590');
});
test('묶음/이름 꼴의 시험용 이미지 이름도 후보다', () => {
  assert.deepEqual(testImages('library/alpine-2590-20261019-multi · 현재 태그 3.20\nlibrary/alpine-staging · 다이제스트\nlibrary/node-exporter\nhttps://a.test/x/qa-page'), ['alpine-2590-20261019-multi', 'alpine-staging']);
});
test('한 번에: 사진 검토가 실패해도 만든 것을 내놓고, 검토하지 못했다고 알린다', async () => {
  const { r, calls } = await play([], undefined, { lookFail: true }); assert.ok(calls.includes('check')); assert.ok(!r.ok && /검토를 마치지 못했다/.test(r.left[0]));
});
test('한 번에: 다시 찍은 화면에 새 시험용 이름이 들어와도, 더 나오지 않을 때까지 정리한다', async () => {
  const name = (n) => ({ names: [{ from: n, to: 'x' }], nameSets: ['main-1'] });
  const a = await play([], undefined, { sweep: [name('qa-1-a'), name('qa-2-b')] }); assert.ok(a.r.ok); assert.equal(a.calls.filter((c) => c === 'capture main-1').length, 2); assert.equal(a.r.renamed.length, 2);
  const b = await play([], undefined, { sweep: Array(9).fill(0).map((_, i) => name(`qa-${i}-a`)) }); assert.ok(!b.r.ok && /끝까지 확인하지 못했다/.test(b.r.left[0]));
  assert.match((await play([], undefined, { sweep: [{ left: ['qa-1-a'] }] })).r.left[0], /남았다: qa-1-a/); assert.match((await play([], undefined, { sweep: ['fail'] })).r.left[0], /정리를 마치지 못했다/);
});
test('시험용 이름 정리: 후보를 빠짐없이 정하게 하고, 정한 것은 다시 묻지 않는다', async () => {
  const dir = make({ '.work/scenes/scenes.json': scenes, 'plan.json': { flows: [{ id: 'main', chapters: [{ name: 'a', steps: [] }] }] } });
  mkdirSync(join(dir, '.work/text/main-1'), { recursive: true }); writeFileSync(join(dir, '.work/text/main-1/01-start.txt'), 'qa-maven-1\ntest-exclude@6.0.0\nlibrary/alpine-staging · 태그');
  let n = 0; const r = await sweepNames(dir, async () => (n++ ? { names: [{ from: 'qa-maven-1', to: 'maven-main' }, { from: 'alpine-staging', to: 'alpine-base' }], keep: ['test-exclude'] } : { names: [], keep: ['test-exclude'] }));
  assert.equal(n, 2); assert.equal(r.names.length, 2); assert.deepEqual(r.left, []); assert.deepEqual(r.nameSets, ['main-1']);
  writeFileSync(join(dir, '.work/text/main-1/01-start.txt'), 'maven-main\ntest-exclude@6.0.0'); assert.deepEqual((await sweepNames(dir, async () => { throw new Error('묻지 않아야 한다'); })).names, []);
});
test('시험용 이름: 숫자 없이 qc, fixture 만 붙은 것도 후보다', () => { assert.deepEqual(testPackages('pkg:npm/acme-qc-fixture@1.0.1 web-fixture@2.0.0 lodash-es@4.0.0'), ['acme-qc-fixture', 'web-fixture']); });
test('한 번에: 제품 서버가 잠깐 응답하지 않으면 기다렸다 다시 한다', async () => {
  const dir = make({ '.work/review/review.json': {}, 'plan.json': { flows: [] } }), waits = []; let n = 0;
  const run = async (tool) => { if (tool === 'review') writeFileSync(join(dir, '.work/review/review.json'), JSON.stringify({ fixed: [], todo: [], questions: [], recapture: [], chapters: [] })); return tool === 'capture' && !n++ ? { code: 1, text: 'page.goto: Timeout 30000ms exceeded.' } : { code: 0, text: '' }; };
  const ai = { pickFocus: async () => ['가'], writePlan: async () => ({ chapters: [] }), fillPlan: async () => {}, lookPlan: async () => ({ fixes: [], cannot: [] }), sweepNames: async () => ({ names: [], nameSets: [], left: [] }) };
  assert.ok((await auto(dir, { run, ai, log: () => {}, wait: async (s) => { waits.push(s); } })).ok); assert.deepEqual(waits, [60]);
});
test('시험용 이름: 대문자 머리글 + 숫자(주문·기록 번호)는 날짜가 붙은 이름으로 보지 않는다', () => {
  assert.deepEqual(testNames('PD-1031 INV-2024 build-1031 oci-fresh-1013-p'), ['build-1031', 'oci-fresh-1013-p']);
});
test('시험용 이름 정리: 누를 곳에 쓰인 이름도 묻고, 시험용이라고 한 것만 바꿀 수 없어 남긴다', async () => {
  const plan = { flows: [{ id: 'main', chapters: [{ name: 'a', steps: [] }] }] };
  const run = async (reply) => {
    const dir = make({ '.work/scenes/scenes.json': scenes, 'plan.json': plan });
    const raw = JSON.parse(readFileSync(join(dir, 'showcase.json'), 'utf8')); raw.sets = [{ name: 'main-1', steps: [{ press: 'text=qa-order-7-a' }] }]; writeFileSync(join(dir, 'showcase.json'), JSON.stringify(raw));
    mkdirSync(join(dir, '.work/text/main-1'), { recursive: true }); writeFileSync(join(dir, '.work/text/main-1/01-start.txt'), 'qa-order-7-a\t대구');
    let asked = []; const r = await sweepNames(dir, async (q) => { asked.push(q.prompt); return reply; });
    return { r, asked, mask: JSON.parse(readFileSync(join(dir, 'showcase.json'), 'utf8')).mask || [] };
  };
  const kept = await run({ names: [], keep: ['qa-order-7-a'] });
  assert.ok(kept.asked.some((p) => p.includes('qa-order-7-a'))); assert.deepEqual(kept.r.left, []);
  const named = await run({ names: [{ from: 'qa-order-7-a', to: 'order-7' }], keep: [] });
  assert.deepEqual(named.r.left, ['qa-order-7-a']); assert.deepEqual(named.r.names, []); assert.equal(named.mask.length, 0);
});
