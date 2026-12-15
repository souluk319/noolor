// 로그인 이어받기: 사람이 직접 로그인한 상태를 받아 둔다. 도구와 에이전트는 비밀번호를 보지도 넣지도 않는다.
// 쓰는 때: SSO·2단계 인증처럼 스크립트가 로그인할 수 없는 제품, 운영 주소처럼 에이전트가 계정을 넣으면 안 되는 제품.
// 실행: node engine/session.mjs <쇼케이스 폴더> [--wait=600]   → 창이 뜨면 사람이 로그인한다. 제품 화면이 뜨면 저장하고 닫는다
// 결과: <작업 폴더>/session.json (로그인 상태가 든 파일이다. 남에게 주지 않는다). 지우면 원래 방식(.env 계정)으로 돌아간다
import { join } from 'node:path';
import { loadShowcase, say } from './lib.mjs';
const args = process.argv.slice(2);
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
const wait = (Number(args.find((a) => a.startsWith('--wait='))?.slice(7)) || 600) * 1000;
const { chromium } = await import('playwright');
const b = sc.cfg.browser, L = sc.cfg.login, A = sc.cfg.app;
// 시험용: --debug-port 를 주면 다른 프로그램이 이 창에 붙어 사람 대신 로그인해 볼 수 있다(자체 시험이 견본 제품에서만 쓴다)
const dbg = args.find((a) => a.startsWith('--debug-port='))?.slice(13);
const browser = await chromium.launch({ headless: args.includes('--headless'), args: dbg ? [`--remote-debugging-port=${dbg}`] : [] });
const ctx = await browser.newContext({ viewport: b.viewport, locale: b.locale, timezoneId: b.timezone, colorScheme: b.colorScheme });
const page = await ctx.newPage();
await page.goto(sc.base + (L?.path || '/'));
say(`창이 떴습니다. ${sc.base} 에 직접 로그인하세요. 제품 화면이 뜨면 알아서 저장하고 닫습니다 (기다리는 시간 ${wait / 1000}초)`);
const passSel = L?.pass || 'input[type="password"]';
const done = L?.done || A.ready;
try {
  // 제품 화면 표시가 보이고 비밀번호 칸이 사라질 때까지 기다린다(주소가 제품 것인지도 본다)
  await page.waitForFunction(({ done, passSel, origin }) => location.origin === origin && !document.querySelector(passSel) && !!document.querySelector(done), { done, passSel, origin: new URL(sc.base).origin }, { timeout: wait, polling: 500 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await ctx.storageState({ path: join(sc.work, 'session.json') });
  say('로그인 상태를 받았습니다 → ' + join(sc.work, 'session.json'));
  say('이제 둘러보기·찍기가 이 상태로 열립니다. 이 파일은 남에게 주지 않습니다');
} catch { say('시간 안에 제품 화면이 뜨지 않았습니다. 저장하지 않았습니다'); process.exitCode = 2; }
await browser.close();
