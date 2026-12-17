// 준비 상태 확인: 이 컴퓨터에서 찍기·점검이 돌 수 있는지 본다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, hasFfmpeg, say } from './lib.mjs';
let bad = 0;
// 최소 버전은 package.json 의 engines 에서 읽는다(고정한 Playwright 가 요구하는 버전). 올릴 때는 codex/runtime.mjs 의 숫자도 같이 올린다
const min = Number(/\d+/.exec(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).engines.node)[0]);
const major = Number(process.versions.node.split('.')[0]);
say(`${major >= min ? '✔' : '✘'} Node ${process.versions.node}${major >= min ? '' : ` (${min} 이상 필요 → nodejs.org 에서 LTS 설치)`}`); if (major < min) bad++;
let pw;
try { pw = await import('playwright'); say('✔ playwright'); } catch { say('✘ playwright 없음 → 도구 폴더에서 npm install'); bad++; }
if (pw) for (const [n, must] of [['chromium', true], ['firefox', false], ['webkit', false]]) {
  try { const b = await pw[n].launch(); await b.close(); say(`✔ ${n}`); }
  catch { say(`${must ? '✘' : '-'} ${n} 없음 → npx playwright install ${n}${must ? '' : ' (점검을 6가지 환경에서 하려면 필요. 없으면 그 환경은 건너뛴다)'}`); if (must) bad++; }
}
say(hasFfmpeg() ? '✔ ffmpeg' : '✘ ffmpeg 없음 → 화면이 넘어가는 영상을 만들 수 없다(정지 화면만 찍힌다). ffmpeg 를 설치한다'); if (!hasFfmpeg()) bad++;
process.exit(bad ? 1 : 0);
