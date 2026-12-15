// 준비 상태 확인: 이 컴퓨터에서 찍기·점검이 돌 수 있는지 본다.
import { hasFfmpeg, say } from './lib.mjs';
let bad = 0;
const major = Number(process.versions.node.split('.')[0]);
say(`${major >= 18 ? '✔' : '✘'} Node ${process.versions.node}${major >= 18 ? '' : ' (18 이상 필요)'}`); if (major < 18) bad++;
let pw;
try { pw = await import('playwright'); say('✔ playwright'); } catch { say('✘ playwright 없음 → 도구 폴더에서 npm install'); bad++; }
if (pw) for (const [n, must] of [['chromium', true], ['firefox', false], ['webkit', false]]) {
  try { const b = await pw[n].launch(); await b.close(); say(`✔ ${n}`); }
  catch { say(`${must ? '✘' : '-'} ${n} 없음 → npx playwright install ${n}${must ? '' : ' (점검을 6가지 환경에서 하려면 필요. 없으면 그 환경은 건너뛴다)'}`); if (must) bad++; }
}
say(hasFfmpeg() ? '✔ ffmpeg' : '✘ ffmpeg 없음 → 화면이 넘어가는 영상을 만들 수 없다(정지 화면만 찍힌다). ffmpeg 를 설치한다'); if (!hasFfmpeg()) bad++;
process.exit(bad ? 1 : 0);
