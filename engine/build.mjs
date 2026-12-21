// 엮기: showcase.json 의 flows(주제 → 챕터 → 단계)와 찍을 때 읽어 둔 요소 위치로 재생 파일(flows/*.json)을 만든다.
// 실행: node engine/build.mjs <쇼케이스 폴더>
// 핀 좌표는 손으로 적지 않는다. 단계에 "어느 화면의 어느 요소"만 적으면 위치는 meta.json 에서 가져온다.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keepBlocked, loadShowcase, resolveTheme, ROOT, say, syncPlayer } from './lib.mjs';
import { pinXBeside } from './pin-place.mjs';

export const build = (dirArg) => {
  const sc = loadShowcase(dirArg);
  const { cfg, dir } = sc;
  // 예전에 찍은 meta.json 에는 막은 요청(제품 서버 주소)이 들어 있다. 작업 폴더로 옮긴다
  for (const set of existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')) : []) {
    const p = join(dir, 'assets', set, 'meta.json'); if (!existsSync(p)) continue;
    const { blocked, ...meta } = JSON.parse(readFileSync(p, 'utf8')); if (!blocked) continue;
    if (blocked.length) keepBlocked(sc, { [set]: blocked });
    writeFileSync(p, JSON.stringify(meta, null, 2));
  }
  const W = cfg.browser.viewport.width, H = cfg.browser.viewport.height;
  const r = (n) => Math.round(n * 10000) / 10000;
  const size = { width: W, height: H };
  const S = (set, shot) => `assets/${set}/${shot}.jpg`;
  const META = {};
  const metaOf = (set) => {
    if (META[set]) return META[set];
    const p = join(dir, 'assets', set, 'meta.json');
    if (!existsSync(p)) throw new Error(`'${set}' 세트를 아직 찍지 않았습니다 (${p} 없음)`);
    return (META[set] = JSON.parse(readFileSync(p, 'utf8')));
  };
  const elOf = (set, shot, key) => {
    // 이름 끝에 ~ 를 붙이면 요소 상자가 아니라 그 안의 글자 자리를 쓴다(줄 전체 폭인 제목·문장의 글자 끝을 가리킬 때)
    const text = key.endsWith('~');
    const [sh, k] = (text ? key.slice(0, -1) : key).includes(':') ? (text ? key.slice(0, -1) : key).split(':') : [shot, text ? key.slice(0, -1) : key];
    const b = metaOf(set).shots[sh]?.[k];
    if (!b) throw new Error(`위치 없음: ${set}/${sh}/${k} (그 화면을 찍을 때 targets 에 이 요소를 넣고 다시 찍으세요)`);
    if (text && b.tight) { const t = b.tight; return { ...b, left: t.x, right: t.x + t.w, top: t.y, bottom: t.y + t.h, x: t.x + t.w / 2, y: t.y + t.h / 2 }; }
    return b;
  };
  // at = "요소"  |  [요소, 기준(c 가운데 | l 왼쪽 | r 오른쪽 | t 위 | b 아래), x 보정, y 보정]  |  [x, y] 직접
  const anchorOf = (set, shot, at) => {
    const a = typeof at === 'string' ? [at] : at;
    if (typeof a[0] === 'number') return [a[0], a[1]];
    const [key, edge = 'c', dx = 0, dy = 0] = a;
    const b = elOf(set, shot, key);
    const x = edge === 'l' ? b.left : edge === 'r' ? b.right : b.x;
    const y = edge === 't' ? b.top : edge === 'b' ? b.bottom : b.y;
    const px = x + dx, py = y + dy;
    if (px < 0.01 || px > 0.99 || py < 0.03 || py > 0.97) throw new Error(`화면 밖 좌표: ${set}/${shot}/${key} → ${px.toFixed(3)}, ${py.toFixed(3)}`);
    return [px, py];
  };
  // 눌러야 할 요소 위에 까는 옅은 배경의 자리(요소 크기에 여백을 조금 더한다)
  const boxOf = (set, shot, key) => {
    const b = elOf(set, shot, key);
    const px = 0.004, py = 0.008;
    const x = Math.max(0.002, b.left - px), y = Math.max(0.004, b.top - py);
    return { x, y, w: Math.min(0.998, b.right + px) - x, h: Math.min(0.996, b.bottom + py) - y };
  };

  // 배치와 설명 방식(선택). 없으면 예전 모습 그대로다
  const design = cfg.design && { layout: cfg.design.layout ?? 'remote', guide: cfg.design.guide ?? 'bubble', controls: cfg.design.controls ?? 'overlay' };
  if (design && !['remote', 'stage', 'story'].includes(design.layout)) throw new Error(`design.layout 은 remote, stage, story 가운데 하나입니다: ${design.layout}`);
  if (design && !['bubble', 'line', 'mini'].includes(design.guide)) throw new Error(`design.guide 는 bubble, line, mini 가운데 하나입니다: ${design.guide}`);
  if (design && !['overlay', 'below'].includes(design.controls)) throw new Error(`design.controls 는 overlay, below 가운데 하나입니다: ${design.controls}`);

  const colors = resolveTheme(cfg.theme), warn = [...colors.warn];
  const lint = (where, text, kind = '말풍선') => {
    if (!text) return;
    const lines = text.split('\n');
    if (kind === '말풍선' && lines.length > 3) warn.push(`${where}: ${kind}이 ${lines.length}줄입니다(최대 3줄)`);
    const long = lines.find((l) => [...l].length > 21);
    if (kind === '말풍선' && long) warn.push(`${where}: 한 줄이 깁니다(${[...long].length}자, 16자 안팎): "${long}"`);
    if (/!/.test(text)) warn.push(`${where}: 느낌표를 쓰지 않습니다`);
    const vague = text.match(/빠르게|쉽게|손쉽게|간편하게|강력한|혁신적|효율적|최고의|완벽한|seamless/);
    if (vague) warn.push(`${where}: 뭉뚱그린 말 '${vague[0]}' 대신 그 말이 가리키는 사실을 씁니다`);
    if (/제공합니다|지원됩니다|지원합니다|가능합니다/.test(text)) warn.push(`${where}: 주어를 쓰는 사람으로 바꿉니다("~을 제공합니다" 대신 무엇을 하는지)`);
    if (kind === '말풍선' && /\d{1,3}(,\d{3})+|\d{3,}/.test(text.replace(/\d{4}년/g, ''))) warn.push(`${where}: 화면의 숫자를 옮겨 적은 것 같습니다(다시 찍으면 바뀝니다)`);
  };

  mkdirSync(join(dir, 'flows'), { recursive: true });
  const stepmap = {};
  let clips = 0, stills = 0;
  const home = cfg.home?.background ? `assets/${cfg.home.background}.jpg` : null;

  cfg.flows.forEach((f, fi) => {
    const map = (stepmap[f.id] = {});
    const firstCh = f.chapters[0];
    const steps = [{
      id: 'main', type: 'chapter', menu: cfg.labels.menuHome, background: home || S(firstCh.set, firstCh.intro), align: 'center',
      title: f.title, subtitle: f.subtitle,
      paths: f.chapters.map((c, i) => ({ label: c.name, target: `c${i}` })),
    }];
    lint(`${f.id} 첫 화면`, f.title, '제목'); lint(`${f.id} 첫 화면`, f.subtitle, '제목');

    f.chapters.forEach((c, i) => {
      const where = `${f.id}/${c.name}`;
      steps.push({
        id: `c${i}`, type: 'chapter', menu: c.name, align: 'left', background: S(c.set, c.intro),
        title: c.title || c.name, subtitle: c.why || c.desc, paths: [{ label: c.start || cfg.labels.start, target: `c${i}-1` }],
      });
      lint(`${where} 제목 화면`, c.why || c.desc, '제목');
      if (!c.steps?.length) throw new Error(`${where}: 단계가 없습니다`);
      let run = 0, presses = 0;
      c.steps.forEach((st, k) => {
        const id = `c${i}-${k + 1}`;
        const set = st.set || c.set;
        map[id] = [fi, i, k];
        if (st.clip) {
          const src = `assets/${set}/${st.clip}.mp4`;
          if (!existsSync(join(dir, src))) { warn.push(`${where}: 영상 없음(건너뜀) ${src}`); return; }
          const step = { id, type: 'video', src, size };
          // play 가 붙은 영상만 눌러서 보는 시연 영상이다. 앞 단계의 핀이 재생 버튼이 된다
          if (st.play) {
            step.play = true;
            const before = steps[steps.length - 1];
            if (before && before.type === 'image' && before.hotspots?.[0]) before.hotspots[0].icon = 'play';
          }
          steps.push(step); clips++;
          return;
        }
        if (!existsSync(join(dir, S(set, st.shot)))) throw new Error(`${where}: 화면 없음 ${S(set, st.shot)}`);
        const at = typeof st.at === 'string' ? [st.at] : st.at;
        const dir4 = st.dir || 'right';
        const [x, y] = anchorOf(set, st.shot, at);
        const named = typeof at[0] === 'string';
        const key = st.box === false ? null : (st.box ?? (st.press && named ? at[0] : null));
        const box = key ? boxOf(set, st.shot, key) : null;
        let px = x, py = y;
        if (st.pin) { [px, py] = st.pin; }
        else {
          // 요소 한가운데를 가리키면 핀이 글자를 가린다. 넓은 요소는 말풍선 쪽 가장자리로 핀을 옮긴다
          // 넓은 요소는 가장자리 안쪽에, 작은 버튼은 가장자리 바로 바깥에 둔다(작은 버튼 한가운데에 두면 아이콘이 가려진다)
          const centered = box && key === at[0] && (at[1] ?? 'c') === 'c' && !at[2];
          if (centered && (dir4 === 'right' || dir4 === 'left')) { const b0 = elOf(set, st.shot, at[0]); px = pinXBeside(box, dir4, b0.tight ? b0.tight.w : b0.right - b0.left); }
          if (centered && !at[3] && (dir4 === 'bottom' || dir4 === 'top')) { const inset = box.h > 0.05 ? 0.006 : -0.016; py = dir4 === 'bottom' ? box.y + box.h - inset : box.y + inset; }
        }
        const hs = { x: r(px), y: r(py), direction: dir4, label: st.say, target: null };
        if (design && st.pin) hs.pinned = true; // 손으로 옮긴 핀은 요소 테두리 대신 그 자리의 점으로 보여 준다
        if (st.press) hs.style = 'pulsating';
        if (box) hs.box = { x: r(box.x), y: r(box.y), w: r(box.w), h: r(box.h) };
        // 이 단계가 설명하는 요소의 자리. 점검이 쓰고, 배치를 고른 쇼케이스(design)는 여기에 테두리를 그린다
        if (named) { const b = elOf(set, st.shot, at[0]); hs.ref = b.tight ? { x: r(b.tight.x), y: r(b.tight.y), w: r(b.tight.w), h: r(b.tight.h) } : { x: r(b.left), y: r(b.top), w: r(b.right - b.left), h: r(b.bottom - b.top) }; }
        // 테두리 자리: 글자만 감싸면 작은 버튼·칩은 테두리가 글자에 걸친다. 글자보다 훨씬 넓은 요소(줄 전체 제목)만 글자에 맞춘다
        if (design && named && !box) {
          const b = elOf(set, st.shot, at[0]), t = b.tight;
          if (t && (b.right - b.left) * (b.bottom - b.top) <= t.w * t.h * 6) hs.mark = { x: r(b.left), y: r(b.top), w: r(b.right - b.left), h: r(b.bottom - b.top) };
        }
        const step = { id, type: 'image', src: S(set, st.shot), size, hotspots: [hs] };
        if (st.zoom) step.zoom = { level: typeof st.zoom === 'number' ? st.zoom : 1.5, x: r(px), y: r(py) };
        steps.push(step); stills++;
        lint(`${where} ${k + 1}번째`, st.say);
        if (st.press) { presses++; run = 0; } else if (++run === 6) warn.push(`${where}: 설명 단계가 ${k - 4}~${k + 1}번째에 여섯 개 이어집니다. 누를 곳을 사이에 넣거나 줄이세요`);
      });
      if (!presses) warn.push(`${where}: 누를 곳 단계가 없습니다. 화면 구경이 됩니다`);
      const next = f.chapters[i + 1];
      steps.push({
        id: `e${i}`, type: 'chapter', background: S(c.set, c.end), align: 'center',
        title: c.closing,
        subtitle: c.closingSub ?? (next ? cfg.labels.next.replace('{name}', next.name) : cfg.labels.outro),
        paths: next
          ? [{ label: c.nextLabel || next.name, target: `c${i + 1}` }, { label: cfg.labels.home, target: 'main' }]
          : [{ label: cfg.labels.home, target: 'main' }],
      });
      lint(`${where} 마무리`, c.closing, '제목');
    });

    const flow = { id: f.id, title: f.title, aspectRatio: r(H / W), startStepId: 'main', theme: colors.theme };
    if (design) flow.design = design;
    if (cfg.cta) flow.cta = cfg.cta;
    flow.steps = steps;
    writeFileSync(join(dir, 'flows', `${f.id}.json`), JSON.stringify(flow, null, 2));
  });

  syncPlayer(dir);
  writeFileSync(join(sc.work, 'stepmap.json'), JSON.stringify(stepmap));
  // 미리보기 페이지: 이 도구가 만든 그대로면 다시 만든다(주제가 늘면 탭도 는다). 사람이 고친 페이지는 덮지 않고 빠진 주제만 알린다.
  // 만든 내용의 지문을 .work/preview.json 에 남겨 "손대지 않았나"를 가린다. embed.html 은 액자 방식으로 넣을 때 쓰는 한 장짜리다
  const fill = (t) => t.replaceAll('{{NAME}}', cfg.product.name || '').replaceAll('{{RATIO}}', `${W} / ${H}`)
    .replaceAll('{{COUNT}}', String(cfg.flows.length))
    .replaceAll('{{TABS}}', cfg.flows.map((f) => `<li><button class="ipd-tab" role="tab"><span class="txt"><strong>${f.tab || f.title}</strong><span>${f.tabNote || f.subtitle || ''}</span></span></button></li>`).join('\n      '))
    .replaceAll('{{PANELS}}', cfg.flows.map((f) => `<div class="ipd-panel"><div class="ipd-player" data-flow="flows/${f.id}.json"></div></div>`).join('\n      '));
  const page = join(dir, 'index.html'), mark = join(sc.work, 'preview.json');
  const html = fill(readFileSync(join(ROOT, 'templates', 'index.html'), 'utf8'));
  const sum = (t) => createHash('sha256').update(t).digest('hex');
  const made = existsSync(mark) ? JSON.parse(readFileSync(mark, 'utf8')).sha256 : null;
  const cur = existsSync(page) ? readFileSync(page, 'utf8') : null;
  if (cur === null || cur === html || sum(cur) === made) {
    if (cur !== html) writeFileSync(page, html);
    mkdirSync(sc.work, { recursive: true });
    writeFileSync(mark, JSON.stringify({ sha256: sum(html) }));
  } else {
    const miss = cfg.flows.filter((f) => !cur.includes(`flows/${f.id}.json`)).map((f) => f.id);
    if (miss.length) warn.push(`미리보기 페이지(index.html)에 주제 ${miss.join(', ')} 가 없습니다. 사람이 고친 페이지라 덮지 않았습니다. 탭을 직접 넣거나, index.html 을 지우고 다시 엮으면 새로 만듭니다`);
  }
  writeFileSync(join(dir, 'embed.html'), fill(readFileSync(join(ROOT, 'templates', 'embed.html'), 'utf8')));
  return { flows: cfg.flows.map((f) => f.id), stills, clips, warn, dir };
};

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('engine/build.mjs')) {
  try {
    const o = build(process.argv[2]);
    say(`엮기 완료: 주제 ${o.flows.join(', ')} · 단계 ${o.stills} · 영상 ${o.clips}`);
    if (o.warn.length) { say(`문구·구성 확인 ${o.warn.length}건:`); o.warn.forEach((w) => say('  ·', w)); }
  } catch (e) { console.error('엮기 실패:', e.message); process.exit(1); }
}
