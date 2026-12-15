// 눈으로 확인: 단계마다 화면을 찍어 둔다. 숫자가 맞아도 어색할 수 있어서 사람(에이전트)이 직접 본다.
// 실행: node engine/shots.mjs <쇼케이스 폴더> <주제> [단계 id … | --chapter=번호(0부터)] [--mobile] [--bare]
//   --bare  말풍선과 핀을 가리고 화면만 찍는다(글 없이도 무슨 일이 일어나는지 보이는가)
// 결과: <작업 폴더>/shots/<주제>/<단계>.png
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadShowcase, say } from './lib.mjs';
import { startServer } from './serve.mjs';
const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), rest = args.filter((a) => !a.startsWith('--'));
const sc = loadShowcase(rest[0]);
const flow = rest[1] || sc.cfg.flows[0]?.id;
const ch = flags.find((f) => f.startsWith('--chapter='))?.slice(10);
const mobile = flags.includes('--mobile'), bare = flags.includes('--bare');
const { chromium, devices } = await import('playwright');
const srv = await startServer(sc.dir, 0);
const b = await chromium.launch();
const page = await (await b.newContext(mobile ? { ...devices['Pixel 7'] } : { viewport: { width: 1440, height: 760 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${srv.url}/embed.html?flow=${flow}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('#p').__ipd?.current);
if (bare) await page.addStyleTag({ content: '.ipd-hs,.ipd-box{visibility:hidden!important}' });
let ids = rest.slice(2);
if (!ids.length) ids = await page.evaluate((ch) => [...document.querySelector('#p').__ipd.steps.values()].filter((s) => s.type !== 'video' && (ch == null || new RegExp(`^[ce]${ch}(-|$)`).test(s.id))).map((s) => s.id), ch ?? null);
const out = join(sc.work, 'shots', flow + (mobile ? '-mobile' : '') + (bare ? '-bare' : ''));
mkdirSync(out, { recursive: true });
for (const id of ids) {
  await page.evaluate((id) => document.querySelector('#p').__ipd.go(id, false), id);
  await page.waitForTimeout(900);
  await page.locator('#p').screenshot({ path: join(out, `${id}.png`) });
}
await b.close(); srv.server.close();
say(`찍은 단계 ${ids.length}개 → ${out}`);
