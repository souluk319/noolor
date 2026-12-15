// 로컬 검수: PR을 올리기 전에 협업 규칙(CONTRIBUTING.md)과 시험을 한 번에 본다.
// 실행: node engine/precheck.mjs [--no-test]
// GitHub 의 필수 검사를 쓸 수 없어서 각자 컴퓨터에서 돌린다. 결과는 .work/precheck.json 에 남는다.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const noTest = process.argv.includes('--no-test');
const sh = (cmd, args, opt = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opt }).trim();
const tryIt = (f, fallback = null) => { try { return f(); } catch { return fallback; } };
const rows = [];   // { level: 'ok' | 'warn' | 'fail' | 'skip', name, detail }
const add = (level, name, detail = '') => { rows.push({ level, name, detail }); console.log(`${{ ok: '✔', warn: '⚠', fail: '✘', skip: '–' }[level]} ${name}${detail ? '  ' + detail : ''}`); };

// ── 1. 브랜치와 이슈
const branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
const head = sh('git', ['rev-parse', 'HEAD']);
const m = /^work\/(\d+)-[a-z0-9][a-z0-9-]*$/.exec(branch);
if (!m) add('fail', '브랜치 이름', `'${branch}' 는 work/<이슈 번호>-<주제> 꼴이 아니다`);
else add('ok', '브랜치 이름', branch);
const gh = (args) => tryIt(() => JSON.parse(sh('gh', args)));
let issue = null;
if (m) {
  issue = gh(['issue', 'view', m[1], '--json', 'state,title,body,comments']);
  if (!issue) add('warn', '이슈', `#${m[1]} 을 읽지 못했다(gh 로그인·네트워크 확인)`);
  else if (issue.state !== 'OPEN') add('fail', '이슈', `#${m[1]} 이 열려 있지 않다(${issue.state})`);
  else {
    add('ok', '이슈', `#${m[1]} ${issue.title}`);
    const claimed = issue.comments.some((c) => c.body.includes('맡음') && c.body.includes(branch));
    add(claimed ? 'ok' : 'warn', '맡음 표시', claimed ? '' : `이슈에 '맡음: ${branch}' 댓글이 없다`);
  }
}

// ── 2. dev 와의 거리
tryIt(() => sh('git', ['fetch', '-q', 'origin', 'dev']));
const behind = Number(tryIt(() => sh('git', ['rev-list', '--count', 'HEAD..origin/dev']), 0));
add(behind ? 'warn' : 'ok', 'dev 와 맞춤', behind ? `origin/dev 보다 ${behind}개 뒤처짐 → git merge origin/dev 뒤 다시 검수` : '');

// ── 3. 바뀐 파일 (커밋한 것 + 아직 안 올린 것)
const lines = (t) => t.split('\n').map((s) => s.trim()).filter(Boolean);
const committed = lines(tryIt(() => sh('git', ['diff', '--name-only', 'origin/dev...HEAD']), ''));
const dirty = lines(tryIt(() => sh('git', ['status', '--porcelain']), '')).map((l) => l.slice(3).replace(/^"|"$/g, ''));
const changed = [...new Set(committed)];
if (!changed.length) add('warn', '바뀐 파일', 'origin/dev 와 차이가 없다');
else add('ok', '바뀐 파일', `${changed.length}개`);
const selftestLeftovers = /^examples\/sample-(showcase|site)\//;   // 자체 시험이 다시 만드는 견본
const uncommitted = dirty.filter((f) => !selftestLeftovers.test(f));
if (uncommitted.length) add('warn', '커밋 안 된 변경', uncommitted.slice(0, 6).join(', ') + (uncommitted.length > 6 ? ' …' : ''));

const FORBIDDEN = [/(^|\/)\.env(\.|$)/, /(^|\/)session\.json$/, /(^|\/)\.work\//, /(^|\/)\.auth\//, /^examples\/internal-/, /^examples\/external-/];
const bad = changed.filter((f) => FORBIDDEN.some((r) => r.test(f)));
add(bad.length ? 'fail' : 'ok', '넣으면 안 되는 파일', bad.join(', '));

// ── 4. 이슈 범위: 이슈의 "건드릴 파일" 절에 적힌 이름과 맞춰 본다
if (issue?.body) {
  const sec = /##\s*건드릴 파일\s*\n([\s\S]*?)(\n##\s|$)/.exec(issue.body)?.[1] || '';
  const extra = issue.comments.filter((c) => /범위 (추가|변경)/.test(c.body)).map((c) => c.body).join('\n');
  const named = [...(sec + '\n' + extra).matchAll(/`([^`]+)`/g)].map((x) => x[1].replace(/\(.*$/, '').trim());
  const covers = (f) => named.some((n) => n === f || (n.endsWith('/*') && f.startsWith(n.slice(0, -1))) || (n.endsWith('/') && f.startsWith(n)) || (n.includes('*') && new RegExp('^' + n.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$').test(f)));
  if (!named.length) add('warn', '이슈 범위', '이슈에 "건드릴 파일" 이 적혀 있지 않다');
  else {
    const outside = changed.filter((f) => !covers(f));
    add(outside.length ? 'warn' : 'ok', '이슈 범위', outside.length ? `이슈에 없는 파일: ${outside.join(', ')} → 이슈를 먼저 고치거나 변경을 뺀다` : '');
  }
}

// ── 5. 열려 있는 다른 PR과 겹치는 파일
const prs = gh(['pr', 'list', '--base', 'dev', '--state', 'open', '--limit', '100', '--json', 'number,headRefName,files']);
if (!prs) add('warn', '다른 PR과 겹침', 'PR 목록을 읽지 못했다');
else {
  const hits = [];
  for (const pr of prs) {
    if (pr.headRefName === branch) continue;
    const same = pr.files.map((f) => f.path).filter((p) => changed.includes(p));
    if (same.length) hits.push(`#${pr.number}(${same.join(', ')})`);
  }
  add(hits.length ? 'warn' : 'ok', '다른 PR과 겹침', hits.length ? hits.join(' · ') + ' → 먼저 합쳐지는 쪽을 기다렸다 맞춘다' : '');
}

// ── 6. 시험
const touched = (re) => changed.some((f) => re.test(f));
const full = touched(/^(engine|player|editor|mcp)\//);
const plugin = touched(/^(\.claude-plugin\/|\.mcp\.json$|skills\/)/);
const ran = [];
const portFree = (port) => new Promise((r) => { const s = createServer().once('error', () => r(false)).once('listening', () => s.close(() => r(true))).listen(port, '127.0.0.1'); });
if (noTest) add('skip', '시험', '--no-test');
else {
  // 견본 제품 포트가 쓰이고 있으면 다른 에이전트가 시험 중이다. 빌 때까지 기다린다(최대 10분)
  let waited = 0;
  while (!(await portFree(4391)) && waited < 600) { if (!waited) console.log('  … 다른 시험이 끝나기를 기다린다(포트 4391)'); await new Promise((r) => setTimeout(r, 3000)); waited += 3; }
  const args = ['engine/selftest.mjs', ...(full ? ['--full'] : [])];
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  const sum = /(\d+)\/(\d+) 통과.*/.exec(r.stdout || '')?.[0] || (r.stderr || '').trim().split('\n').slice(-1)[0] || '결과를 읽지 못함';
  const pass = r.status === 0 && /(\d+)\/\1 통과/.test(sum);
  add(pass ? 'ok' : 'fail', `자체 시험${full ? ' (--full)' : ''}`, sum);
  ran.push(`\`npm run selftest${full ? ' -- --full' : ''}\` → ${sum}`);
  if (plugin) {
    const v = spawnSync('claude', ['plugin', 'validate', '.'], { cwd: ROOT, encoding: 'utf8', shell: true });
    const okV = v.status === 0;
    add(okV ? 'ok' : 'fail', '플러그인 검증', okV ? '' : (v.stdout + v.stderr).trim().split('\n').slice(-2).join(' '));
    ran.push(`\`claude plugin validate .\` → ${okV ? '통과' : '실패'}`);
  }
}

// ── 7. 결과
const fails = rows.filter((r) => r.level === 'fail'), warns = rows.filter((r) => r.level === 'warn');
const verdict = fails.length ? 'fail' : noTest ? 'rules-only' : 'pass';
mkdirSync(join(ROOT, '.work'), { recursive: true });
writeFileSync(join(ROOT, '.work', 'precheck.json'), JSON.stringify({ verdict, branch, head, at: new Date().toISOString(), rows }, null, 2));
console.log(`\n${fails.length ? '검수 실패' : '검수 통과'} · 실패 ${fails.length} · 경고 ${warns.length}  (${head.slice(0, 7)}, .work/precheck.json)`);
if (!fails.length && ran.length) {
  console.log('\nPR 본문 "어떻게 확인했나" 에 붙일 것:\n');
  console.log(`- 로컬 검수(\`node engine/precheck.mjs\`, ${head.slice(0, 7)}) 통과 · 경고 ${warns.length}`);
  for (const l of ran) console.log('- ' + l);
  for (const w of warns) console.log(`- 경고: ${w.name}${w.detail ? ' (' + w.detail + ')' : ''}`);
}
process.exit(fails.length ? 1 : 0);
