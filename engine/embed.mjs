// 페이지에 넣기: 쇼케이스에서 쓰는 파일만 골라 사용자의 사이트 폴더에 복사하고, 그 페이지에 섹션을 넣는다.
// 실행: node engine/embed.mjs <쇼케이스 폴더> --site=<사이트의 공개 폴더> [--page=<그 안의 html 파일>] [--flow=주제 | --all] [--marker="자리 표시 글자"] [--mode=inline|iframe] [--to=noolor/이름]
//   --page 가 없으면 파일만 복사하고 넣을 코드를 알려 준다(리액트·뷰 페이지는 에이전트가 그 코드를 알맞은 자리에 넣는다)
//   --marker 는 페이지 안에 미리 넣어 둔 자리 표시다(예: <!-- noolor -->). 이미 넣은 적이 있으면 그 자리를 새 것으로 바꾼다
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { loadShowcase, say } from './lib.mjs';
import { build } from './build.mjs';
import { startServer } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
build(sc.dir);
const site = opt('site') && resolve(opt('site'));
if (!site || !existsSync(site)) { console.error('--site=<사이트의 공개 폴더> 가 필요합니다(있는 폴더여야 합니다)'); process.exit(1); }
const all = args.includes('--all');
const ids = all ? sc.cfg.flows.map((f) => f.id) : [opt('flow') || sc.cfg.flows[0]?.id];
for (const id of ids) if (!sc.cfg.flows.some((f) => f.id === id)) { console.error(`없는 주제: ${id} (있는 것: ${sc.cfg.flows.map((f) => f.id).join(', ')})`); process.exit(1); }
const slug = (sc.cfg.product.name || 'showcase').toLowerCase().replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-|-$/g, '') || 'showcase';
const to = join(site, opt('to') || join('noolor', slug));
const mode = opt('mode') || 'inline';
const W = sc.cfg.browser.viewport.width, H = sc.cfg.browser.viewport.height;

// 쓰는 파일만 고른다: 재생기 두 파일, 고른 주제의 재생 파일, 그 안에서 가리키는 화면·영상
const files = new Set(['player/player.js', 'player/player.css']);
if (mode === 'iframe') files.add('embed.html');
for (const id of ids) {
  files.add(`flows/${id}.json`);
  const flow = JSON.parse(readFileSync(join(sc.dir, 'flows', `${id}.json`), 'utf8'));
  for (const s of flow.steps) for (const p of [s.src, s.background]) if (p) files.add(p);
  if (flow.film?.src) files.add(flow.film.src);
}
let bytes = 0;
for (const f of files) {
  const from = join(sc.dir, f);
  if (!existsSync(from)) { console.error('없는 파일: ' + f); process.exit(1); }
  mkdirSync(dirname(join(to, f)), { recursive: true });
  copyFileSync(from, join(to, f)); bytes += statSync(from).size;
}
say(`복사: ${files.size}개 파일 · ${(bytes / 1048576).toFixed(1)}MB → ${to}`);
say('  (계정 파일·찍기 설정·작업 기록은 넣지 않았다)');

const page = opt('page') && resolve(site, opt('page'));
const rel = (relative(page ? dirname(page) : site, to).replace(/\\/g, '/') || '.');
const tag = ids.join('+');
const title = `${sc.cfg.product.name || ''} 살펴보기`.trim();
const flowed = !!sc.cfg.design; // 배치를 고른 쇼케이스는 폭에 따라 높이가 달라진다
const inner = mode === 'iframe'
  ? ids.map((id) => `<iframe src="${rel}/embed.html?flow=${id}" title="${title}" loading="lazy" allowfullscreen style="display:block;width:100%;aspect-ratio:${W}/${H};${H > W && !flowed ? `max-width:min(${W}px,calc((100vh - 24px)*${W}/${H}));margin-inline:auto;` : ''}border:0"></iframe>`).join('\n') + (flowed ? `\n<script>\n  // 쇼케이스가 알려 주는 높이에 액자를 맞춘다\n  addEventListener('message', function (e) {\n    var h = e.data && e.data.noolorHeight;\n    if (h > 0) document.querySelectorAll('iframe[src*="${rel}/embed.html"]').forEach(function (f) {\n      if (f.contentWindow === e.source) { f.style.aspectRatio = 'auto'; f.style.height = h + 'px'; }\n    });\n  });\n</script>` : '')
  : [`<link rel="stylesheet" href="${rel}/player/player.css">`,
    ids.length > 1
      ? `<section class="ipd-shell">\n  <ul class="ipd-tabs" role="tablist">\n${ids.map((id) => { const f = sc.cfg.flows.find((x) => x.id === id); return `    <li><button class="ipd-tab" role="tab"><span class="txt"><strong>${f.tab || f.title}</strong><span>${f.tabNote || f.subtitle || ''}</span></span></button></li>`; }).join('\n')}\n  </ul>\n  <div class="ipd-panels"${flowed ? '' : ` style="aspect-ratio:${W}/${H}"`}>\n${ids.map((id) => `    <div class="ipd-panel"><div class="ipd-player" data-flow="${rel}/flows/${id}.json"></div></div>`).join('\n')}\n  </div>\n</section>`
      : `<div class="ipd-player" data-flow="${rel}/flows/${ids[0]}.json"></div>`,
    `<script src="${rel}/player/player.js"></script>`].join('\n');
const block = `<!-- noolor:start ${tag} -->\n${inner}\n<!-- noolor:end ${tag} -->`;

// 공개 전에 사람이 알아야 하는 것
const warn = [];
if (!/^(demo|production)$/.test(sc.cfg.product.environment || '')) warn.push(`찍은 환경이 '${sc.cfg.product.environment || '확인 필요'}' 입니다. 화면에 연습용 표시(STAGING 배지 등)나 테스트용 이름이 남아 있으면 공개 전에 사람이 확인해야 합니다`);
const rep = join(sc.work, 'check', 'report.json');
if (!existsSync(rep)) warn.push('점검(check)을 돌린 기록이 없습니다');
else { const r = JSON.parse(readFileSync(rep, 'utf8')); if (r.problems) warn.push(`마지막 점검에 문제 ${r.problems}건이 남아 있습니다`); }

let done = '파일만 복사했습니다';
if (page) {
  if (!existsSync(page)) { console.error('없는 페이지: ' + page); process.exit(1); }
  if (!/\.html?$/i.test(page)) { say('이 페이지는 html 이 아니어서 직접 넣지 않았습니다. 아래 코드를 그 페이지의 알맞은 자리에 넣으세요(스타일이 부딪히면 --mode=iframe)'); }
  else {
    const src = readFileSync(page, 'utf8');
    // 이름을 바꾸기 전(productshow)에 넣은 블록도 알아보고 새 블록으로 바꿔 끼운다. 겹쳐 들어가지 않게
    const old = /<!-- (?:noolor|productshow):start [^>]*-->[\s\S]*?<!-- (?:noolor|productshow):end [^>]*-->/;
    const marker = opt('marker');
    let next = null;
    if (old.test(src)) { next = src.replace(old, () => block); done = '전에 넣은 자리를 새 것으로 바꿨습니다'; }
    else if (marker && src.includes(marker)) { next = src.replace(marker, () => block); done = '자리 표시를 섹션으로 바꿨습니다'; }
    else say(marker ? `페이지에 자리 표시 '${marker}' 가 없어 넣지 않았습니다` : '어느 자리인지 몰라 넣지 않았습니다. 페이지의 그 자리에 <!-- noolor --> 를 적고 --marker="<!-- noolor -->" 로 다시 실행하거나, 아래 코드를 직접 넣으세요');
    if (next) {
      const bk = join(sc.work, 'backup'); mkdirSync(bk, { recursive: true });
      copyFileSync(page, join(bk, `page-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.html`));
      writeFileSync(page, next);
      // 넣은 뒤 그 페이지를 실제로 열어 쇼케이스가 뜨는지 본다
      const srv = await startServer(site, 0);
      try {
        const { chromium } = await import('playwright');
        const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
        const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
        await pg.goto(`${srv.url}/${relative(site, page).replace(/\\/g, '/')}`, { waitUntil: 'networkidle' });
        const frame = mode === 'iframe' ? pg.frameLocator('iframe[src*="embed.html"]').first() : pg;
        const ok = await (mode === 'iframe' ? frame.locator('.ipd-chapter button').first() : pg.locator('.ipd-player .ipd-chapter button').first()).waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
        const size = mode === 'iframe' ? null : await pg.locator('.ipd-player').first().boundingBox();
        mkdirSync(join(sc.work, 'embed'), { recursive: true });
        await pg.locator(mode === 'iframe' ? 'iframe[src*="embed.html"]' : '.ipd-player').first().scrollIntoViewIfNeeded().catch(() => {});
        await pg.screenshot({ path: join(sc.work, 'embed', 'page.png') });
        await b.close();
        say(ok && !errs.length ? `확인: 페이지에서 쇼케이스가 떴습니다${size ? ` (${Math.round(size.width)}×${Math.round(size.height)})` : ''}. 사진: ${join(sc.work, 'embed', 'page.png')}` : `확인 실패: 페이지에서 쇼케이스가 뜨지 않았습니다 ${errs.slice(0, 2).join(' | ')}`);
        if (!ok || errs.length) process.exitCode = 2;
      } finally { srv.server.close(); }
    }
  }
}
say(`결과: ${done}`);
say('넣는 코드:\n' + block);
if (warn.length) { say('공개 전에 확인할 것:'); warn.forEach((w) => say('  ·', w)); }
