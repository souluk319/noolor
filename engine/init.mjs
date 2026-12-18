// 시작: 쇼케이스 폴더를 만든다.
// 실행: node engine/init.mjs <만들 폴더> --name=제품이름 --url=https://… [--env=staging|demo|production] [--user-env=이름 --pass-env=이름] [--audience="누가 보는가"] [--device="Pixel 7"]
//   --device 를 주면 제품의 모바일 화면(390×844)을 찍는 쇼케이스가 된다
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { saveShowcase, say, syncPlayer } from './lib.mjs';
const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const dir = resolve(args.find((a) => !a.startsWith('--')) || '.');
if (existsSync(join(dir, 'showcase.json'))) { console.error('이미 쇼케이스 폴더입니다(덮어쓰지 않습니다): ' + dir); process.exit(1); }
const url = opt('url');
if (!url || !/^https?:\/\//.test(url)) { console.error('--url=https://… 이 필요합니다'); process.exit(1); }
mkdirSync(dir, { recursive: true });
const cfg = {
  version: 1,
  product: { name: opt('name') || new URL(url).hostname, url: url.replace(/\/+$/, ''), environment: opt('env') || '확인 필요', audience: opt('audience') || '확인 필요' },
  browser: { ...(opt('device') ? { device: opt('device'), viewport: { width: 390, height: 844 } } : { viewport: { width: 1568, height: 782 } }), dpr: 2, locale: 'ko-KR', timezone: 'Asia/Seoul', colorScheme: 'light' },
  ...(opt('user-env') ? { login: { path: '/', userEnv: opt('user-env'), passEnv: opt('pass-env') || 'PASS' } } : {}),
  app: { ready: 'body', main: null },
  theme: { accent: '#12a58c', surface: '#16181d', highlight: '#12a58c' },
  // 새로 만드는 쇼케이스는 리모컨 배치 + 말풍선으로 시작한다(에디터의 보여 주는 방식에서 바꾼다)
  design: { layout: 'remote', guide: 'bubble' },
  sets: {}, flows: [],
};
// 제품 주소는 밖에 나가지 않게 작업 폴더에 따로 적힌다
mkdirSync(join(dir, '.work'), { recursive: true });
saveShowcase({ file: join(dir, 'showcase.json'), work: join(dir, '.work') }, cfg);
syncPlayer(dir);
// 계정 파일과 작업 기록이 저장소·공개 폴더에 딸려 가지 않게 한다
const gi = join(dir, '.gitignore');
const lines = existsSync(gi) ? readFileSync(gi, 'utf8') : '';
writeFileSync(gi, lines + ['.env', '.work/'].filter((l) => !lines.includes(l)).map((l) => l + '\n').join(''));
say(`쇼케이스 폴더를 만들었습니다: ${dir}`);
say('다음: 로그인이 필요하면 이 폴더의 .env 에 테스트 계정을 두고, explore 로 제품을 둘러봅니다');
