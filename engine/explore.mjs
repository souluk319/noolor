// 둘러보기: 로그인해서 메뉴를 전부 읽고, 메뉴마다 들어가 무엇이 있는지 적어 둔다. 아무것도 바꾸지 않는다(이동만 한다).
// 실행: node engine/explore.mjs <쇼케이스 폴더> [--max=40] [--paths=/a,/b]
// 결과: <작업 폴더>/explore/pages.json, summary.md, 화면 사진(NN-이름.jpg)
// 이 결과는 재료일 뿐이다. "무엇을 막거나 해결하는 기능인가"는 에이전트가 화면 사진과 글을 읽고 직접 적는다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findSensitive, forbidRe, loadShowcase, login, makeReady, openBrowser, say } from './lib.mjs';
import { collectSelectors } from './selectors.mjs';

const args = process.argv.slice(2);
const sc = loadShowcase(args.find((a) => !a.startsWith('--')));
const max = Number(args.find((a) => a.startsWith('--max='))?.slice(6)) || 40;
const only = args.find((a) => a.startsWith('--paths='))?.slice(8).split(',').filter(Boolean);
const out = join(sc.work, 'explore'); mkdirSync(out, { recursive: true });
const s = await openBrowser(sc, { dpr: 1 });
const { page } = s; const ready = makeReady(page, sc.cfg);
const FORBID = forbidRe(sc.cfg);
const pages = [];
const selectorsOf = () => collectSelectors(page, sc.cfg).catch(() => ({
  selectors: [], selectorNotes: ['화면에서 촬영용 선택자를 확인하지 못했다.'],
}));
try {
  await login(sc, s);
  await ready(20000);
  const origin = new URL(sc.base).origin;
  // 메뉴: nav·aside·header 안의 같은 사이트 링크. 묶음 이름은 그 링크 앞에 나온 가장 가까운 제목 글자
  let menu = await page.evaluate((origin) => {
    const seen = new Set(), list = [];
    const scope = document.querySelectorAll('nav a[href], aside a[href], header a[href], [role="navigation"] a[href]');
    for (const a of (scope.length ? scope : document.querySelectorAll('a[href]'))) {
      let u; try { u = new URL(a.getAttribute('href'), location.href); } catch { continue; }
      if (u.origin !== origin || /\.(pdf|zip|csv|xlsx?)$/i.test(u.pathname)) continue;
      const path = u.pathname + u.search;
      if (seen.has(path)) continue; seen.add(path);
      let group = '', n = a;
      for (let i = 0; i < 6 && n && !group; i++) { let p = n.previousElementSibling; while (p && !group) { const t = p.innerText?.trim(); if (t && t.length < 20 && !p.querySelector('a')) group = t; p = p.previousElementSibling; } n = n.parentElement; }
      list.push({ path, name: (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40), group });
    }
    return list;
  }, origin);
  // 메뉴는 이동일 뿐이므로 이름에 '승인'·'내보내기'가 있어도 본다. 로그아웃처럼 가기만 해도 일이 벌어지는 것만 뺀다
  menu = menu.filter((m) => m.name && !/로그아웃|탈퇴|삭제|log ?out|sign ?out|delete/i.test(m.name) && !/logout|signout|sign-out|log-out/i.test(m.path));
  if (only) menu = only.map((p) => menu.find((m) => m.path === p) || { path: p, name: p, group: '' });
  // 링크가 하나도 없으면 버튼으로 된 메뉴를 읽는다(주소가 바뀌지 않는 제품). 메뉴 자리(nav·aside·사이드바) 안의 글자 있는 버튼만, 바꾸는 이름은 뺀다
  if (!menu.length && !only) {
    const names = await page.evaluate(() => {
      const seen = new Set(), list = [];
      // nav 안에 버튼이 있으면 그것만 본다(aside 는 내용 옆 판일 수 있다)
      const inNav = document.querySelectorAll('nav button, [role="navigation"] button');
      for (const b of (inNav.length ? inNav : document.querySelectorAll('aside button, [class*="sidebar" i] button, [class*="sidenav" i] button, [role="menuitem"]'))) {
        const name = (b.innerText || '').replace(/\s+/g, ' ').trim();
        if (!name || name.length > 30 || seen.has(name) || (b.type === 'submit' && b.form) || !b.getClientRects().length) continue;
        seen.add(name);
        let group = '', n = b;
        for (let i = 0; i < 4 && n && !group; i++) { let q = n.previousElementSibling; while (q && !group) { const t = q.innerText?.trim(); if (t && t.length < 20 && !q.matches('button, a') && !q.querySelector('button, a')) group = t; q = q.previousElementSibling; } n = n.parentElement; }
        list.push({ name, group });
      }
      return list;
    });
    menu = names.filter((m) => !FORBID.test(m.name) && !/로그아웃|탈퇴|log ?out|sign ?out/i.test(m.name)).map((m) => ({ ...m, path: 'button:' + m.name, button: true }));
    if (menu.length) say('링크로 된 메뉴가 없어 버튼으로 된 메뉴를 읽었다. 찍을 때는 { "role": "button", "name": "메뉴 이름" } 으로 누른다');
  }
  say(`메뉴 ${menu.length}개 발견. ${Math.min(max, menu.length)}개를 본다`);
  if (!menu.length) {
    // 메뉴가 하나도 없으면 제품 화면이 아닐 수 있다(접속 차단 화면, 사람 확인 화면, 빈 화면). 무엇이 떴는지 남겨 사람이 판단하게 한다
    const seen = await page.evaluate(() => ({ title: document.title, text: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 300) }));
    await page.screenshot({ path: join(out, '00-landing.jpg'), type: 'jpeg', quality: 72 });
    say(`  메뉴를 찾지 못했다. 떠 있는 화면: "${seen.title}" · ${seen.text || '(글자 없음)'}`);
    say('  접속을 막는 화면이나 사람 확인 화면이면 이 도구로는 진행하지 않는다(우회하지 않는다). 메뉴가 nav 밖에 있는 제품이면 --paths 로 주소를 직접 준다');
    pages.push({ path: '/', name: '(첫 화면)', group: '', title: seen.title, text: seen.text, shot: '00-landing.jpg', noMenu: true, ...await selectorsOf() });
  }
  let i = 0;
  for (const m of menu.slice(0, max)) {
    i++;
    const rec = { ...m };
    try {
      if (m.button) {
        // 버튼 메뉴: 이름이 같은 메뉴 버튼을 누른다(이동일 뿐이다. 요청 잠금은 그대로 걸려 있다)
        await page.locator('nav button, aside button, [role="navigation"] button, [class*="sidebar" i] button, [class*="sidenav" i] button, [role="menuitem"]').filter({ hasText: new RegExp('^\\s*' + m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first().click({ timeout: 10000 });
        await page.waitForTimeout(1200);
      } else await page.goto(origin + m.path);
      await page.waitForSelector(sc.cfg.app.ready, { timeout: 30000 });
      rec.loaded = await ready(25000);
      Object.assign(rec, await page.evaluate((mainSel) => {
        const root = (mainSel && document.querySelector(mainSel)) || document.querySelector('main') || document.body;
        const t = (e) => (e.innerText || '').replace(/\s+/g, ' ').trim();
        const uniq = (a) => [...new Set(a.filter(Boolean))];
        const text = t(root);
        return {
          title: document.title, url: location.pathname + location.search,
          headings: uniq([...root.querySelectorAll('h1,h2,h3')].map(t)).slice(0, 25),
          lead: uniq([...root.querySelectorAll('h1 ~ p, h1 + *, header p, [class*="desc"], [class*="subtitle"], [class*="help"], [class*="hint"]')].map(t).filter((x) => x.length > 12 && x.length < 220)).slice(0, 8),
          buttons: uniq([...root.querySelectorAll('button, [role="button"]')].map((e) => t(e) || e.getAttribute('aria-label'))).filter((x) => x.length < 40).slice(0, 40),
          tabs: uniq([...root.querySelectorAll('[role="tab"]')].map(t)).slice(0, 15),
          inputs: uniq([...root.querySelectorAll('input, textarea, select')].map((e) => e.getAttribute('placeholder') || e.getAttribute('aria-label') || '')).slice(0, 15),
          tables: [...root.querySelectorAll('table')].slice(0, 4).map((tb) => ({ columns: [...tb.querySelectorAll('thead th')].map(t).filter(Boolean), rows: tb.querySelectorAll('tbody tr').length })),
          links: uniq([...root.querySelectorAll('a[href]')].map((a) => `${t(a).slice(0, 30)} → ${a.getAttribute('href').slice(0, 60)}`)).slice(0, 25),
          numbers: (text.match(/\d[\d,]{2,}/g) || []).length,
          empty: /없습니다|데이터가 없|No data|No results|0건/i.test(text) && text.length < 600,
          textLength: text.length, text: text.slice(0, 1500), all: document.body.innerText,
        };
      }, sc.cfg.app.main));
      rec.sensitive = findSensitive(rec.all || '', sc.cfg.sensitive, sc.cfg.sensitiveAllow || []); delete rec.all;
      rec.shot = `${String(i).padStart(2, '0')}-${(m.button ? m.name : m.path).replace(/[^\w가-힣]+/g, '-').replace(/^-|-$/g, '') || 'home'}.jpg`;
      await page.mouse.move(1, 1);
      await page.screenshot({ path: join(out, rec.shot), type: 'jpeg', quality: 72 });
      Object.assign(rec, await selectorsOf());
    } catch (e) { rec.error = e.message.split('\n')[0]; }
    pages.push(rec);
    say(`  ${i}. ${m.group ? m.group + ' / ' : ''}${m.name}  ${rec.error ? '실패: ' + rec.error : (rec.empty ? '(비어 있음) ' : '') + (rec.headings?.[0] || '')}`);
  }
} finally { await s.browser.close(); }
writeFileSync(join(out, 'pages.json'), JSON.stringify({ at: new Date().toISOString(), base: sc.base, blocked: [...new Set(s.guard.blocked)], pages }, null, 2));
const md = [`# 둘러보기: ${sc.cfg.product.name || sc.base}`, '', `${new Date().toISOString().slice(0, 10)} · 화면 ${pages.length}개 · 이동만 했고 아무것도 누르지 않았다`, '',
  '화면마다 아래 세 가지를 에이전트가 직접 채운다(절차서 2번). 사진을 열어 보고, 설명 문장·도움말·폼 아래 안내 글을 읽는다.', '',
  ...pages.flatMap((p, k) => [
    `## ${k + 1}. ${p.group ? p.group + ' / ' : ''}${p.name}  \`${p.path}\``, '',
    p.error ? `- 열지 못함: ${p.error}` : `- 사진: ${p.shot}${p.empty ? ' · **비어 있음**' : ''}${p.loaded === false ? ' · 로딩이 끝나지 않았을 수 있음' : ''}`,
    p.headings?.length ? `- 제목들: ${p.headings.slice(0, 10).join(' / ')}` : '', p.lead?.length ? `- 화면의 설명 글: ${p.lead.slice(0, 4).join(' | ')}` : '',
    p.tabs?.length ? `- 탭: ${p.tabs.join(', ')}` : '', p.tables?.length ? `- 표: ${p.tables.map((t) => `${t.columns.join(', ')} (${t.rows}줄)`).join(' // ')}` : '',
    p.buttons?.length ? `- 버튼: ${p.buttons.slice(0, 20).join(', ')}` : '', p.inputs?.filter(Boolean).length ? `- 입력 칸: ${p.inputs.filter(Boolean).join(', ')}` : '',
    p.sensitive?.length ? `- **민감 정보처럼 보이는 것**: ${p.sensitive.map((h) => `${h.kind} "${h.v}"`).join(', ')}` : '',
    p.selectors?.length ? `- 촬영용 선택자 ${p.selectors.length}개 (전체는 pages.json의 selectors, at을 그대로 사용)` : '',
    ...(p.selectors || []).slice(0, 12).map((s) => `  - ${s.section ? s.section + ' / ' : ''}${s.name || s.role} (${s.box.x}, ${s.box.y}) → \`${JSON.stringify(s.at)}\``),
    ...(p.selectorNotes || []).map((note) => '- ' + note),
    '- 무엇을 막거나 해결하는 기능인가: (채울 것)', '- 여기서 무엇을 판단하는가: (채울 것)', '- 판단 뒤에 무엇을 할 수 있는가: (채울 것)', '- 누르면 화면이 달라지는 순간: (채울 것)', '',
  ].filter((x) => x !== ''))].join('\n');
writeFileSync(join(out, 'summary.md'), md);
say(`기록: ${join(out, 'summary.md')} · ${join(out, 'pages.json')}`);
say('촬영용 선택자', pages.reduce((n, p) => n + (p.selectors?.length || 0), 0) + '개 · pages.json → pages[].selectors[].at을 targets 또는 조작의 at에 넣는다');
const sens = pages.filter((p) => p.sensitive?.length);
if (sens.length) say(`민감 정보처럼 보이는 것이 있는 화면 ${sens.length}개: ${sens.map((p) => p.name).join(', ')}`);
