#!/usr/bin/env node
// productshow MCP 서버 (stdio). 절차서를 따르는 에이전트가 쓰는 손발이다: 둘러보기·찍기·엮기·색·점검·에디터·페이지에 넣기.
// 따로 설치할 라이브러리 없이 MCP 의 줄 단위 JSON-RPC 를 직접 말한다. 로그는 stderr 로만 낸다(stdout 은 통신용).
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = join(ROOT, 'engine');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const log = (...a) => process.stderr.write('[productshow] ' + a.join(' ') + '\n');

const dirProp = { type: 'string', description: '쇼케이스 폴더의 절대 경로(showcase.json 이 있는 곳)' };
const TOOLS = [
  { name: 'productshow_auto', description: '자동으로 만들기. 주소와 계정(.env)만 있는 쇼케이스 폴더에서 둘러보기 → 장면 찾기 → 이야기 고르기·문구 쓰기 → 초안 → 색 → 찍기 → 스스로 검토하고 다시 찍기 → 시험용 이름 정리 → 엮기 → 방문자 눈으로 사진 보기 → 6가지 환경 점검까지 한 번에 돈다. 15~25분 걸리므로 start 는 바로 돌아오고, status 로 진행 기록과 결과를 본다. 결과가 "남은 것 없음"이면 사람에게 미리보기를 보여 주고, 남은 것이 있으면 그 목록을 사람에게 그대로 전한다. 읽기 전용 잠금은 찍기와 같다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, action: { type: 'string', enum: ['start', 'status', 'stop'], description: '기본 start. 이미 돌고 있으면 start 도 진행 상황을 돌려준다' }, from: { type: 'string', enum: ['explore', 'scenes', 'write', 'capture'], description: '이 단계부터 다시 돈다(기본 explore)' }, focus: { type: 'array', items: { type: 'string' }, description: '중심 화면(메뉴 이름). 없으면 스스로 고른다' }, rounds: { type: 'number', description: '찍고 검토하는 최대 횟수(기본 4)' } } }, run: null },
  { name: 'productshow_playbook', description: '절차서를 돌려준다. 쇼케이스를 만들기 전에 반드시 먼저 읽는다. section 에 번호(0~10)나 "A"·"B"·"C"(부록)를 주면 그 부분만, 없으면 전체.',
    inputSchema: { type: 'object', properties: { section: { type: 'string' } } }, run: null },
  { name: 'productshow_reference', description: 'showcase.json 을 쓰는 법을 돌려준다: 찍을 순서(sets)와 단계(flows)를 적는 형식, 요소를 가리키는 법, 읽기 전용 잠금. capture·build 전에 읽는다.',
    inputSchema: { type: 'object', properties: {} }, run: null },
  { name: 'productshow_doctor', description: '이 컴퓨터에서 찍기·점검이 돌 수 있는지 확인한다(Node, 브라우저, ffmpeg).', inputSchema: { type: 'object', properties: {} },
    run: () => ['doctor.mjs'] },
  { name: 'productshow_init', description: '쇼케이스 폴더를 새로 만든다(showcase.json 뼈대와 재생기). 이미 있으면 덮어쓰지 않는다. 계정 값은 받지 않는다: .env 에 둘 변수 이름만 받는다.',
    inputSchema: { type: 'object', required: ['dir', 'url'], properties: { dir: { type: 'string', description: '만들 폴더의 절대 경로' }, name: { type: 'string', description: '제품 이름' }, url: { type: 'string', description: '제품 주소' }, environment: { type: 'string', enum: ['staging', 'demo', 'production'], description: '연습용 환경인지' }, userEnv: { type: 'string', description: '.env 안의 아이디 변수 이름' }, passEnv: { type: 'string', description: '.env 안의 비밀번호 변수 이름' }, audience: { type: 'string', description: '누가 보는가' }, device: { type: 'string', description: '제품의 모바일 화면을 찍을 때만: 휴대폰 이름(예: Pixel 7, iPhone 14). 주면 둘러보기·로그인·찍기를 그 휴대폰처럼(390×844, 터치) 한다. PC 화면이면 비운다' } } },
    run: (a) => ['init.mjs', a.dir, `--url=${a.url}`, a.name && `--name=${a.name}`, a.environment && `--env=${a.environment}`, a.userEnv && `--user-env=${a.userEnv}`, a.passEnv && `--pass-env=${a.passEnv}`, a.audience && `--audience=${a.audience}`, a.device && `--device=${a.device}`] },
  { name: 'productshow_explore', description: '둘러보기. 로그인해서 메뉴를 전부 읽고 메뉴마다 들어가 제목·설명 글·버튼·표·민감 정보를 적고 사진을 남긴다. 이동만 하고 아무것도 누르지 않는다. 결과 summary.md 와 사진을 에이전트가 읽고 기능마다 "무엇을 막거나 해결하는가"를 채운다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, max: { type: 'number', description: '볼 화면 수(기본 40)' }, paths: { type: 'array', items: { type: 'string' }, description: '이 주소들만 볼 때' } } },
    run: (a) => ['explore.mjs', a.dir, a.max && `--max=${a.max}`, a.paths?.length && `--paths=${a.paths.join(',')}`] },
  { name: 'productshow_scenes', description: '장면 찾기. explore 뒤에 부른다. 화면마다 탭·거르기·목록의 링크처럼 보기만 바꾸는 것을 실제로 눌러 보고 앞뒤를 비교해, 데모에 넣을 장면을 점수와 까닭을 붙여 고르고 이어지는 이야기로 묶는다. 바꾸는 이름의 버튼은 누르지 않고 GET 요청만 나간다. 5~10분 걸린다. 결과 summary.md 와 사진을 에이전트가 열어 보고 이야기를 고른다. focus 에는 둘러본 뒤 제품의 중심이라고 판단한 화면 이름을 준다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, focus: { type: 'array', items: { type: 'string' }, description: '이 화면들만 본다(메뉴 이름). 없으면 점수가 높은 화면부터' }, pages: { type: 'number', description: '볼 화면 수(기본 10)' }, clicks: { type: 'number', description: '화면마다 눌러 볼 수(기본 8)' }, minutes: { type: 'number', description: '시간 한도(분, 기본 12)' } } },
    run: (a) => ['scenes.mjs', a.dir, a.focus?.length && `--focus=${a.focus.join(',')}`, a.pages && `--pages=${a.pages}`, a.clicks && `--clicks=${a.clicks}`, a.minutes && `--minutes=${a.minutes}`] },
  { name: 'productshow_draft', description: '초안 만들기. scenes 뒤에 부른다. 처음 부르면 점수가 높은 이야기로 plan.json 뼈대를 만든다. 에이전트가 이야기를 고르고 문구를 채운 뒤 다시 부르면 찍을 순서(sets)와 단계(flows)를 showcase.json 에 적는다. 선택자, 가리킬 자리, 말풍선 방향, 확대, 줄 나누기는 도구가 정하므로 손으로 적지 않는다. 사람이 에디터에서 고친 주제는 덮어쓰지 않는다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, fresh: { type: 'boolean', description: 'plan.json 뼈대를 새로 만든다(있던 것은 작업 폴더에 남긴다)' }, replace: { type: 'boolean', description: '초안 뒤에 고친 주제도 새로 만든다. 사람이 그러라고 할 때만' } } },
    run: (a) => ['draft.mjs', a.dir, a.fresh && '--new', a.replace && '--replace'] },
  { name: 'productshow_capture', description: '찍기. showcase.json 의 sets 에 적힌 순서대로 제품을 조작하며 정지 화면·화면이 넘어가는 영상·요소 위치를 남긴다. 읽기 전용 잠금이 걸려 있다(GET 요청만, 바꾸는 이름의 버튼은 누르지 않음). 기존 결과는 지우지 않고 날짜 폴더로 복사해 둔다. 몇 분 걸린다. 사람이 구성안을 확인한 뒤에만 부른다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, sets: { type: 'array', items: { type: 'string' }, description: '찍을 세트 이름들. 없으면 전부' } } },
    run: (a) => ['capture.mjs', a.dir, ...(a.sets || [])] },
  { name: 'productshow_theme', description: '색 뽑기. 제품 화면이 실제로 쓰는 색(선택된 메뉴·주요 버튼)에서 강조색 후보를 뽑고, 화면 밝기에 맞춰 판 색을 정한다. apply 가 참이면 showcase.json 에 적는다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, apply: { type: 'boolean' }, path: { type: 'string', description: '색을 볼 화면 주소(기본: 로그인 직후 화면)' } } },
    run: (a) => ['theme.mjs', a.dir, a.apply && '--apply', a.path && `--path=${a.path}`] },
  { name: 'productshow_session', description: '로그인 이어받기. 창을 띄워 사람이 직접 로그인하게 하고 그 상태만 받아 둔다(비밀번호는 도구도 에이전트도 보지 않는다). SSO·2단계 인증 제품, 운영 주소처럼 에이전트가 계정을 넣으면 안 되는 제품에 쓴다. 부르기 전에 사람에게 "창이 뜨면 로그인해 달라"고 말한다. 받은 뒤에는 explore·capture 가 그 상태로 열린다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, wait: { type: 'number', description: '기다릴 시간(초). 기본 600' } } }, run: (a) => ['session.mjs', a.dir, a.wait && `--wait=${a.wait}`] },
  { name: 'productshow_build', description: '엮기. showcase.json 의 flows 와 찍을 때 읽은 요소 위치로 재생 파일을 만든다. 문구·구성 규칙에 어긋난 곳(긴 줄, 느낌표, 뭉뚱그린 말, 설명만 이어지는 곳)을 알려 준다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp } }, run: (a) => ['build.mjs', a.dir] },
  { name: 'productshow_check', description: '점검. 6가지 환경(크롬 큰 화면·태블릿·휴대폰, 파이어폭스, 사파리 큰 화면·아이폰)에서 모든 단계를 실제로 열어 본다: 없는 단계, 깨진 그림, 말풍선·핀이 화면 밖, 핀이 글자를 가림, 말풍선이 설명 대상을 덮음, 영상 끝 장면과 다음 화면이 다름, 민감 정보. 문제가 0이 될 때까지 고치고 다시 부른다. "확인하지 않은 것"은 보고에 그대로 옮긴다.',
    inputSchema: { type: 'object', required: ['dir'], properties: { dir: dirProp, quick: { type: 'boolean', description: '크롬 큰 화면 하나만(고치는 중에)' }, timeline: { type: 'boolean', description: '진행 표시의 칸을 전부 눌러 본다(오래 걸림. 마지막에 한 번)' }, pins: { type: 'boolean', description: '핀 밑 살피기만 한다: 모든 단계에서 핀이 놓인 자리의 그림을 읽어 글자·아이콘 위에 얹힌 핀을 찾는다(가리키는 요소 옆의 다른 글자까지 잡는다). 걸린 단계는 productshow_shots 로 찍어 본다' },
      ocr: { type: 'boolean', description: '정지 화면의 사진·로고 속 글자만 로컬 OCR로 읽고 민감 정보를 점검한다. 일반 점검과 별도로 호출한다. 영상 제외.' } } },
    run: (a) => a.ocr ? ['ocr.mjs', a.dir] : a.pins ? ['pinscan.mjs', a.dir] : ['check.mjs', a.dir, a.quick && '--quick', a.timeline && '--timeline'] },
  { name: 'productshow_shots', description: '눈으로 확인할 사진을 찍는다. 단계마다 재생기 화면을 png 로 남기므로, 에이전트가 그 파일을 직접 열어 말풍선 자리·가림·어색함을 본다. bare 는 말풍선을 가리고 화면만 찍는다.',
    inputSchema: { type: 'object', required: ['dir', 'flow'], properties: { dir: dirProp, flow: { type: 'string', description: '주제 id' }, steps: { type: 'array', items: { type: 'string' }, description: '단계 id 들(예: c0-3). 없으면 chapter 전체' }, chapter: { type: 'number', description: '챕터 번호(0부터)' }, mobile: { type: 'boolean' }, bare: { type: 'boolean' } } },
    run: (a) => ['shots.mjs', a.dir, a.flow, ...(a.steps || []), a.chapter != null && `--chapter=${a.chapter}`, a.mobile && '--mobile', a.bare && '--bare'] },
  { name: 'productshow_editor', description: '미리보기와 에디터를 띄우거나 내린다. start 하면 주소 두 개를 돌려준다(포트는 4310 부터 비어 있는 것을 알아서 고른다. port 를 주면 그 포트로만 뜬다): 사람이 눌러 볼 미리보기, 문구·핀·색을 손으로 고치는 에디터. 사람이 에디터에서 고친 것은 showcase.json 에 저장되므로 에이전트는 다시 읽고 이어서 작업한다(덮어쓰지 않는다).',
    inputSchema: { type: 'object', required: ['dir', 'action'], properties: { dir: dirProp, action: { type: 'string', enum: ['start', 'stop'] }, port: { type: 'number' } } }, run: null },
  { name: 'productshow_embed', description: '페이지에 넣기. 쓰는 파일만 사이트의 공개 폴더에 복사하고, page 를 주면 그 html 의 자리 표시(marker)를 섹션으로 바꾼 뒤 실제로 열어 뜨는지 확인한다. page 가 html 이 아니거나 없으면 넣을 코드를 돌려준다. 공개 전에 확인할 것(연습용 표시, 점검 문제)을 알려 주므로 그대로 사람에게 전한다.',
    inputSchema: { type: 'object', required: ['dir', 'site'], properties: { dir: dirProp, site: { type: 'string', description: '사이트의 공개 폴더 절대 경로' }, page: { type: 'string', description: '공개 폴더 안의 html 경로' }, flow: { type: 'string' }, all: { type: 'boolean', description: '주제 전부를 탭으로' }, marker: { type: 'string', description: '페이지에 적어 둔 자리 표시 글자' }, mode: { type: 'string', enum: ['inline', 'iframe'], description: '그 페이지의 스타일과 부딪히면 iframe' }, to: { type: 'string', description: '복사할 하위 폴더(기본 productshow/제품이름)' } } },
    run: (a) => ['embed.mjs', a.dir, `--site=${a.site}`, a.page && `--page=${a.page}`, a.flow && `--flow=${a.flow}`, a.all && '--all', a.marker && `--marker=${a.marker}`, a.mode && `--mode=${a.mode}`, a.to && `--to=${a.to}`] },
];

const READ_ONLY = new Set(['productshow_playbook', 'productshow_reference', 'productshow_doctor']);
const codexPlugin = process.argv[2] === '--codex-plugin';
const browserTools = new Set(['productshow_doctor', 'productshow_explore', 'productshow_scenes', 'productshow_capture', 'productshow_theme',
  'productshow_session', 'productshow_check', 'productshow_shots', 'productshow_embed', 'productshow_auto']);
if (codexPlugin) {
  READ_ONLY.delete('productshow_doctor');
  TOOLS.find((t) => t.name === 'productshow_doctor').description += ' 처음 실행할 때 Playwright와 브라우저를 설치한다.';
}
const runNode = (argv) => new Promise((done) => {
  const args = argv.filter(Boolean).map(String);
  const child = spawn(process.execPath, [join(ENGINE, args[0]), ...args.slice(1)], { cwd: ROOT, env: process.env, windowsHide: true });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('error', (e) => done({ code: 1, out: String(e) }));
  child.on('close', (code) => done({ code, out }));
});
const clip = (t, n = 12000) => (t.length > n ? t.slice(0, 3000) + `\n… (가운데 ${t.length - n}자 생략) …\n` + t.slice(-(n - 3000)) : t);

const servers = new Map();   // 폴더 → { child, url }
const editor = (a) => new Promise((done) => {
  const dir = resolve(a.dir);
  const cur = servers.get(dir);
  if (a.action === 'stop') { if (cur) { cur.child.kill(); servers.delete(dir); } return done({ code: 0, out: cur ? '내렸습니다' : '떠 있는 것이 없습니다' }); }
  if (cur) return done({ code: 0, out: `이미 떠 있습니다\n미리보기 ${cur.url}/\n에디터 ${cur.url}/__editor` });
  if (!existsSync(join(dir, 'showcase.json'))) return done({ code: 1, out: 'showcase.json 이 없는 폴더입니다: ' + dir });
  // port 를 안 주면 serve.mjs 가 4310 부터 비어 있는 포트를 찾는다
  const child = spawn(process.execPath, [join(ENGINE, 'serve.mjs'), dir, ...(a.port ? [String(a.port)] : [])], { cwd: ROOT, windowsHide: true });
  let out = '', settled = false;
  const finish = (r) => { if (!settled) { settled = true; done(r); } };
  child.stdout.on('data', (d) => { out += d; const m = /미리보기 (http:\/\/localhost:\d+)/.exec(out); if (m) { servers.set(dir, { child, url: m[1] }); finish({ code: 0, out: `미리보기 ${m[1]}/\n에디터 ${m[1]}/__editor\n사람에게 두 주소를 알려 준다. 다 쓰면 action: "stop" 으로 내린다(이 대화가 끝나면 자동으로 내려간다).` }); } });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => { servers.delete(dir); finish({ code: code || 1, out: out || '서버가 뜨지 않았습니다(포트가 쓰이고 있으면 port 를 바꿔 다시)' }); });
  setTimeout(() => finish({ code: 1, out: '서버가 10초 안에 뜨지 않았습니다\n' + out }), 10000);
});
// 자동으로 만들기는 오래 걸려 도구 호출 하나로 기다리지 않는다. 서버가 돌려 두고, 진행은 <작업 폴더>/auto.log 와 auto.json 으로 본다
const jobs = new Map();   // 폴더 → { child, t0, code }
const tail = (file, n) => existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').slice(-n).join('\n') : '';
const autoTool = (a) => {
  const dir = resolve(a.dir), work = join(dir, '.work'), logFile = join(work, 'auto.log'), resFile = join(work, 'auto.json');
  const job = jobs.get(dir), action = a.action || 'start';
  const report = () => {
    const j = jobs.get(dir);
    if (j && j.code == null) return { code: 0, out: `돌고 있다 (${Math.round((Date.now() - j.t0) / 1000)}초). 몇 분 뒤 status 로 다시 본다\n\n최근 기록:\n${tail(logFile, 12)}` };
    if (!existsSync(resFile)) return j ? { code: 1, out: `멈췄다(종료 코드 ${j.code})\n${tail(logFile, 20)}` } : { code: 1, out: '돌린 기록이 없다. action 없이(start) 부른다' };
    const r = JSON.parse(readFileSync(resFile, 'utf8'));
    const head = r.ok ? `끝: 남은 것 없음 (${r.seconds}초). productshow_editor 로 미리보기를 띄워 사람에게 보여 준다` : `끝: 사람이 볼 것 ${r.left.length}건 (${r.seconds}초)\n${r.left.map((x) => '- ' + x).join('\n')}`;
    return { code: r.ok ? 0 : 2, out: `${head}\n\n진행 기록:\n${r.history.join('\n')}${j?.code === 1 ? '\n\n[이번 실행은 실패로 끝났다. 위 결과는 전에 끝난 실행의 것이다]\n' + tail(logFile, 8) : ''}` };
  };
  if (action === 'status') return report();
  if (action === 'stop') {
    if (!job || job.code != null) return { code: 0, out: '돌고 있는 것이 없다' };
    // 브라우저까지 함께 내린다
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(job.child.pid), '/T', '/F'], { windowsHide: true }); else job.child.kill();
    return { code: 0, out: '멈췄다. 찍은 것은 남아 있다' };
  }
  if (job && job.code == null) return report();
  if (!existsSync(join(dir, 'showcase.json'))) return { code: 1, out: 'showcase.json 이 없는 폴더다. productshow_init 을 먼저 부른다: ' + dir };
  mkdirSync(work, { recursive: true });
  writeFileSync(logFile, `[시작] ${new Date().toISOString()}\n`);
  const args = [join(ENGINE, 'auto.mjs'), dir, a.from && `--from=${a.from}`, a.focus?.length && `--focus=${a.focus.join(',')}`, a.rounds && `--rounds=${a.rounds}`].filter(Boolean).map(String);
  const child = spawn(process.execPath, args, { cwd: ROOT, env: process.env, windowsHide: true });
  const j = { child, t0: Date.now(), code: null };
  jobs.set(dir, j);
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => appendFileSync(logFile, d));
  child.on('error', (e) => { appendFileSync(logFile, String(e) + '\n'); j.code = 1; });
  child.on('close', (code) => { j.code = code ?? 1; appendFileSync(logFile, `[끝] 종료 코드 ${j.code}\n`); });
  return { code: 0, out: `시작했다. 15~25분 걸린다. productshow_auto 를 action: "status" 로 몇 분마다 불러 진행을 본다\n기록: ${logFile}` };
};

const doc = (file, section) => {
  const text = readFileSync(join(ROOT, 'skills', 'productshow', file), 'utf8');
  if (!section) return text;
  const key = String(section).trim().toUpperCase();
  const parts = text.split(/\n(?=## )/);
  const hit = parts.find((p) => new RegExp(`^## (부록 )?${key}[.\\s]`).test(p));
  return hit || `그런 부분이 없습니다: ${section}\n있는 부분: ${parts.map((p) => p.split('\n')[0]).filter((l) => l.startsWith('## ')).join(' | ')}`;
};

const call = async (name, a = {}) => {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { isError: true, content: [{ type: 'text', text: '없는 도구: ' + name }] };
  for (const k of tool.inputSchema.required || []) if (a[k] == null || a[k] === '') return { isError: true, content: [{ type: 'text', text: `${k} 가 필요합니다` }] };
  let r;
  if (name === 'productshow_check' && a.ocr && (a.pins || a.quick || a.timeline)) {
    return { isError: true, content: [{ type: 'text', text: '그림 글자 점검(ocr)은 일반 점검·핀 점검과 따로 부르세요.' }] };
  }
  if (name === 'productshow_playbook') r = { code: 0, out: doc('playbook.md', a.section) };
  else if (name === 'productshow_reference') r = { code: 0, out: doc('reference.md') };
  else if (name === 'productshow_editor') r = await editor(a);
  else {
    if (codexPlugin && browserTools.has(name) && !(name === 'productshow_check' && a.ocr) && !(name === 'productshow_auto' && a.action && a.action !== 'start')) {
      try {
        const { prepareRuntime } = await import('../codex/runtime.mjs');
        await prepareRuntime();
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: err.message }] };
      }
    }
    r = name === 'productshow_auto' ? autoTool(a) : await runNode(tool.run(a));
  }
  // 점검·찍기는 문제가 있으면 종료 코드 2 로 끝난다. 그것은 도구 고장이 아니라 "고칠 것이 있다"는 결과다
  const text = clip(r.out.trim() || '(출력 없음)') + (r.code === 2 ? '\n\n[고칠 것이 남아 있습니다]' : r.code ? `\n\n[실패: 종료 코드 ${r.code}]` : '');
  return { isError: r.code !== 0 && r.code !== 2, content: [{ type: 'text', text }] };
};

const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const rl = createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  const { id, method, params } = msg;
  if (id === undefined) return;   // 알림에는 답하지 않는다
  try {
    if (method === 'initialize') {
      return send({ jsonrpc: '2.0', id, result: {
        protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'productshow', version: VERSION },
        instructions: '제품 주소를 받아 눌러 보는 쇼케이스 섹션을 만든다. 먼저 productshow_playbook 으로 절차서를 읽고 그 순서를 따른다. 찍기 전에 구성안을 사람에게 확인받는다. 제품의 계정 값은 대화에 적지 않고 쇼케이스 폴더의 .env 에만 둔다.',
      } });
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    // 읽기만 하는 도구와 파일을 쓰는 도구를 구분해 알려 준다(에이전트 쪽에서 승인 여부를 정할 때 쓴다). 제품에는 어느 도구도 쓰지 않는다
    if (method === 'tools/list') {
      const tools = TOOLS.map(({ name, description, inputSchema }) => ({
        name, description, inputSchema,
        annotations: {
          readOnlyHint: READ_ONLY.has(name), destructiveHint: false,
          openWorldHint: /explore|capture|theme/.test(name) || (codexPlugin && browserTools.has(name)),
        },
      }));
      return send({ jsonrpc: '2.0', id, result: { tools } });
    }
    if (method === 'tools/call') { log('call', params?.name); return send({ jsonrpc: '2.0', id, result: await call(params?.name, params?.arguments) }); }
    if (method === 'resources/list') return send({ jsonrpc: '2.0', id, result: { resources: [] } });
    if (method === 'prompts/list') return send({ jsonrpc: '2.0', id, result: { prompts: [] } });
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(e?.message || e) } });
  }
});
const bye = () => { for (const s of servers.values()) s.child.kill(); process.exit(0); };
rl.on('close', bye); process.on('SIGINT', bye); process.on('SIGTERM', bye);
log(`v${VERSION} 준비됨`);
