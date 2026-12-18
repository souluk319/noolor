// node engine/check-next.mjs <쇼케이스 폴더>
// 각 단계로 바로 간 뒤, 다음 버튼의 실제 중심을 눌러 첫 이동을 확인한다.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices, webkit } from 'playwright';
import { startServer } from './serve.mjs';

const settled = async (button, ms = 2500) => {
  let last = null;
  for (const end = Date.now() + ms; Date.now() < end;) {
    const box = await button.boundingBox();
    if (box && last && ['x', 'y', 'width', 'height'].every((k) => Math.abs(box[k] - last[k]) < 0.5)) return box;
    last = box; await new Promise((r) => setTimeout(r, 80));
  }
  return null;
};

export async function checkNext(page) {
  const bad = [];
  let clicks = 0;
  const players = page.locator('.ipd-player');
  await page.waitForFunction(() => {
    const roots = [...document.querySelectorAll('.ipd-player')];
    return roots.length && roots.every(el => el.__ipd?.current);
  });
  // 화면 확대·말풍선 등장 중의 좌표는 쓰지 않는다. 진행 막대의 위치와 입력은 그대로 둔다.
  const style = await page.addStyleTag({ content: '.ipd-hotspots{transition:none!important}.ipd-callout{animation:none!important}' });
  try {
    for (const root of await players.all()) {
      const data = await root.evaluate(el => {
        const p = el.__ipd;
        const shell = el.closest('.ipd-shell');
        if (shell) {
          const i = [...shell.querySelectorAll('.ipd-panel')].indexOf(el.closest('.ipd-panel'));
          shell.querySelectorAll('.ipd-tab')[i]?.click();
        }
        return {
          flow: p.flow.id,
          guide: el.dataset.guide,
          steps: [...p.steps.values()].filter(s => s.type === 'image')
            .map(s => ({ id: s.id, next: s.hotspots?.[0]?.target || s.next || p.nextId(s) })),
        };
      });
      await root.scrollIntoViewIfNeeded();
      for (const { id, next } of data.steps) {
        const label = data.flow + '/' + id;
        await root.evaluate((el, id) => el.__ipd.go(id, false), id);
        // 한 줄·미니는 말풍선이 없고 화면 아래의 다음 버튼을 누른다
        const button = root.locator(/^(line|mini)$/.test(data.guide || '') ? '.ipd-next' : '.ipd-callout-next').first();
        if (!(await button.isVisible())) { bad.push(label + ' 다음 버튼 없음'); continue; }
        // 제품 화면 칸이 화면보다 길 수 있는 새 배치에서는 버튼이 보이는 곳까지 내린다
        if (await root.evaluate(el => el.classList.contains('ipd-d'))) await button.scrollIntoViewIfNeeded();
        // 쇼케이스 섹션이 미끄러져 들어오는 페이지에서는 버튼이 움직이는 중에 재면 빈 곳을 누른다.
        // 이어서 두 번 잰 자리가 같을 때까지 기다리고, 2.5초 안에 멈추지 않으면 따로 적는다
        const box = await settled(button);
        if (!box) { bad.push(label + ' 다음 버튼 움직임이 멈추지 않음'); continue; }
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        const hit = await button.evaluate((b, { x, y }) => {
          const top = document.elementFromPoint(x, y);
          if (b.contains(top)) return '';
          return top?.closest('.ipd-timeline') ? '진행 막대' : '다른 요소 또는 화면 밖';
        }, { x, y });
        // 가려진 버튼을 강제로 누르지 않는다. 영상이 바로 끝나도 첫 목적지로 비교한다.
        if (hit) { bad.push(label + ' 다음 버튼 가림 · ' + hit); continue; }
        await root.evaluate(el => {
          el.dataset.nextStep = '';
          el.addEventListener('ipd:step', e => { el.dataset.nextStep = e.detail.id; }, { once: true });
        });
        if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        clicks++;
        const got = await root.evaluate(async el => {
          for (let i = 0; !el.dataset.nextStep && i < 30; i++) await new Promise(resolve => setTimeout(resolve, 20));
          const id = el.dataset.nextStep;
          delete el.dataset.nextStep;
          return id;
        });
        if (got !== next) bad.push(label + ' 다음 → ' + (got || '이동 없음') + ' (기대 ' + next + ')');
      }
    }
  } finally { await style.evaluate(el => el.remove()); }
  return { clicks, bad };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('쇼케이스 폴더를 지정하세요');
  const { server, url } = await startServer(process.argv[2]);
  try {
    for (const [type, device] of [[chromium, 'Pixel 7'], [webkit, 'iPhone 14']]) {
      const browser = await type.launch();
      try {
        const page = await browser.newPage(devices[device]);
        await page.goto(url, { waitUntil: 'networkidle' });
        const { clicks, bad } = await checkNext(page);
        console.log(device, '다음 버튼', clicks, '회 · 문제', bad.length, '건');
        for (const message of bad) console.log(message);
        if (bad.length) process.exitCode = 1;
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
}
