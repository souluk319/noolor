import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { candidates, envMarks, hostRule, maskRule, outside, review, sayIssues } from './review.mjs';

const see = (t) => [{ text: t }];
const scenes = () => ({
  pages: { 방화벽: { look: see('정책 위반 10건') }, 스캔: { look: see('검사 결과') } },
  stories: [{ id: 's1', page: '방화벽', look: see('정책 위반 10건'), moves: [{ name: '영향 취약점 26', see: see('권고 26') }] }],
  scenes: [
    { id: 'm1', page: '방화벽', name: '영향 취약점 2', score: 8, shot: 'a.jpg', see: see('권고 2') },
    { id: 'm2', page: '스캔', name: '사유와 해결 방법', score: 9, shot: 'b.jpg', see: see('사유') },
    { id: 'm3', page: '방화벽', name: '최근 정책 위반 4', score: 7, shot: 'c.jpg', see: see('차단') },
    { id: 'm4', page: '방화벽', name: '도움말', score: 2, shot: 'd.jpg', see: see('설명') },
  ],
});
const plan = () => ({ flows: [{ id: 'main', chapters: [{ story: 's1', name: '취약점', steps: [{ look: 0, say: '먼저 봅니다.' }, { move: 0, say: "'영향 취약점'을 누릅니다.", see: [{ point: 0, say: '남은 것을 봅니다.' }] }] }] }] });

// 찍은 결과까지 있는 작은 쇼케이스 폴더
const make = ({ failed = [], text = 'Acme\nSTAGING\n정책 위반 10건' } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'review-')), put = (p, v) => { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), typeof v === 'string' ? v : JSON.stringify(v)); };
  put('showcase.json', { product: { url: 'https://example.org' }, sets: {}, flows: [{ id: 'main', title: 't', chapters: [{ name: '취약점', set: 'main-1', steps: [{ shot: '01-start', at: ['p0~', 'b', 0, 0], say: '먼저 봅니다.' }, { shot: '01-start', at: 'press', press: true, say: "'영향 취약점'을 누릅니다." }] }] }] });
  put('plan.json', plan()); put('.work/scenes/scenes.json', scenes());
  put('assets/main-1/meta.json', { shots: { '01-start': { p0: { text: '정책 위반 9건' }, press: { text: '영향 취약점 2' } } }, failed });
  put('.work/text/main-1/01-start.txt', text);
  return dir;
};
const json = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));

test('시험 환경 표시: 모든 화면에 한 번씩 있는 것만 가린다', () => {
  assert.deepEqual(envMarks(['a\nSTAGING\nb', 'c\nSTAGING']).sure, ['STAGING']);
  assert.deepEqual(envMarks(['a\nSTAGING', 'c']).sure, []);
  assert.deepEqual(envMarks(['STAGING\nSTAGING\nPROD']).sure, []);   // 배포 목록의 칸
  assert.deepEqual(envMarks(['QA']), { sure: [], maybe: ['QA'] });
  const [re, f, to] = maskRule('STAGING');
  assert.equal('Staging'.replace(new RegExp(re, f), to), 'DEMO');
  assert.equal('staging-db 배포'.replace(new RegExp(re, f), to), 'staging-db 배포');
});

test('문구: 누르는 것의 이름과 화면의 숫자가 맞는지 본다', () => {
  assert.equal(sayIssues({ say: "'최근 정책\n위반'을 누릅니다.", press: true, text: '최근 정책 위반 4 최근 7일' }).length, 0);
  assert.equal(sayIssues({ say: "'저장소'를 누릅니다.", press: true, text: '최근 정책 위반' }).length, 1);
  assert.equal(sayIssues({ say: '취약점 26건이 남습니다.', screen: '권고 2' }).length, 1);
  assert.equal(sayIssues({ say: '취약점 26건이 남습니다.', screen: '권고 26' }).length, 0);
  assert.equal(sayIssues({ say: '취약점 26건이 남습니다.', screen: '권고 1,260' }).length, 1);
});

test('대신 쓸 장면: 같은 화면을 먼저, 이미 쓴 누르기와 낮은 점수는 뺀다', () => {
  const p = plan();
  assert.deepEqual(candidates(scenes(), p, p.flows[0].chapters[0]).map((m) => m.id), ['m3', 'm2']);   // m1 은 건수만 다른 같은 버튼
  assert.deepEqual(candidates(scenes(), p, p.flows[0].chapters[0], ['방화벽|예전것']).map((m) => m.id), ['m2', 'm3']);   // 이 화면에서 한 번 바꿔 봤으면 다른 화면을 먼저
});

test('대신 쓸 장면: 다른 챕터가 이미 보여 주는 화면으로 가는 것은 뒤로 미룬다', () => {
  const s = scenes(), p = plan();
  s.stories.push({ id: 's2', page: '스캔', look: [], moves: [{ name: '내부 영향만', to: '/vulnerabilities?a=1', see: see('권고') }] });
  p.flows[0].chapters.push({ story: 's2' });
  s.scenes.find((m) => m.id === 'm3').to = '/vulnerabilities?b=2'; s.scenes.find((m) => m.id === 'm2').to = '/scans/1';
  assert.deepEqual(candidates(s, p, p.flows[0].chapters[0]).map((m) => m.id), ['m2', 'm3']);
});

test('빈 화면: 장면을 바꾸고 문구를 비운 뒤 그 세트만 다시 찍게 한다', () => {
  const dir = make({ failed: ["5:check: 확인 실패: '취약점' 의 02-after 화면이 비었다"], text: '정책 위반 10건' });
  const look = review(dir);
  assert.equal(json(dir, 'plan.json').flows[0].chapters[0].story, 's1');   // 알리기만 할 때는 고치지 않는다
  assert.equal(look.chapters[0].options[0].scene, 'm3');
  const r = review(dir, { apply: true }), c = json(dir, 'plan.json').flows[0].chapters[0];
  assert.equal(c.scene, 'm3'); assert.ok(!c.story && c.steps.every((s) => s.say === ''));
  assert.deepEqual(r.recapture, ['main-1']);
});

test('두 번 고쳐도 남으면 멈추고 사람에게 알린다', () => {
  const dir = make({ failed: ['5:check: 확인 실패: 비었다'], text: '정책 위반 10건' });
  review(dir, { apply: true }); const second = review(dir, { apply: true });
  assert.equal(json(dir, 'plan.json').flows[0].chapters[0].scene, 'm2'); assert.equal(second.fixed.length, 1);
  const third = review(dir, { apply: true });
  assert.ok(third.chapters[0].stop && third.fixed.length === 0 && /사람이 정한다/.test(third.questions.at(-1).ask));
});

test('이름 후보는 스스로 정하지 않고 묻고, 시험 환경 표시는 가린다', () => {
  const dir = make({ failed: ['01-start: 이름 후보 1곳 · 고객사 (10, 20) · 왼쪽 위 기준 CSS px. mask 또는 maskCss로 가린 뒤 다시 찍으세요'] });
  const r = review(dir, { apply: true });
  assert.equal(r.questions.length, 1); assert.equal(r.todo.length, 0);   // 건수만 바뀐 글자는 문제가 아니다
  review(dir, { apply: true });
  assert.deepEqual(json(dir, '.work/private.json').mask, [maskRule('STAGING')]);   // 두 번 불러도 한 번만 적는다
});

test('가리킨 글자가 달라졌으면 사진으로 확인하게 알린다', () => {
  const dir = make({ text: '정책 위반 10건' }), f = join(dir, 'assets/main-1/meta.json'), meta = json(dir, 'assets/main-1/meta.json');
  assert.equal(review(dir).notes.length, 0);
  meta.shots['01-start'].p0.text = '완화 검토'; writeFileSync(f, JSON.stringify(meta));
  const r = review(dir);
  assert.equal(r.notes.length, 1); assert.equal(r.todo.length, 0);
});

test('그때뿐일 수 있는 문제는 장면을 바꾸지 않고 다시 찍게만 한다', () => {
  const dir = make({ failed: ['01-start: 로딩이 끝나지 않은 채로 찍혔을 수 있음'], text: '정책 위반 10건' }), r = review(dir, { apply: true });
  assert.equal(json(dir, 'plan.json').flows[0].chapters[0].story, 's1');
  assert.deepEqual(r.recapture, ['main-1']); assert.equal(r.fixed.length, 0);
  // 그대로 다시 찍어도 또 막히면 장면을 바꾼다
  assert.equal(review(dir, { apply: true }).fixed.length, 1); assert.equal(json(dir, 'plan.json').flows[0].chapters[0].scene, 'm3');
});

test('시험 서버 주소가 화면에 보이면 예시 주소로 바꾸고, 알려진 주소는 둔다', () => {
  const [re, f, to] = hostRule('https://acme.staging.corp-x.co.kr/app', ['URL https://acme.staging.corp-x.co.kr:8443/a']);
  assert.equal('https://acme.staging.corp-x.co.kr:8443/a'.replace(new RegExp(re, f), to), 'https://app.example.com/a');
  assert.equal(hostRule('https://app.acme.com', ['https://app.acme.com']), null);
  assert.equal(hostRule('https://acme.staging.co.kr', ['주소 없음']), null);
  assert.equal(hostRule('https://contest.acme.com', ['contest.acme.com']), null);
});

test('누를 곳이 사진 밖으로 밀리면 다시 찍고, 또 그러면 장면을 바꾼다', () => {
  const el = (y) => ({ x: 0.5, y, left: 0.4, right: 0.6, top: y - 0.01, bottom: y + 0.01, text: '영향 취약점 2' });
  assert.ok(outside('press', el(1.3)) && !outside('press', el(0.5)) && outside(['p0~', 'b', 0, 0.03], el(0.95)) && !outside('press', undefined) && !outside('press', { text: 'x' }));
  const dir = make(); writeFileSync(join(dir, 'assets/main-1/meta.json'), JSON.stringify({ shots: { '01-start': { p0: { text: '정책 위반 9건' }, press: el(1.3) } }, failed: [] }));
  review(dir, { apply: true });   // 처음에는 시험 환경 표시도 함께 가린다
  const r = json(dir, '.work/review/review.json'); assert.deepEqual(r.recapture, ['main-1']); assert.match(r.todo.join(), /누를 곳이 사진 밖/);
  review(dir, { apply: true }); assert.equal(json(dir, 'plan.json').flows[0].chapters[0].scene, 'm3');
});
