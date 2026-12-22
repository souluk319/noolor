/* Interactive Product Demo player (의존성 없음)
 * 사용: <div class="ipd-player" data-flow="flows/x.json"></div>
 * 스키마: .claude/rules/flow-schema.md
 */
(function () {
  'use strict';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // 아이콘: 24×24 격자, 선 굵기 하나로 통일한 선 아이콘 (Lucide 아이콘 형태, ISC 라이선스)
  const ICONS = {
    prev: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    home: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
    shrink: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
    menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h10"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
    pause: '<path d="M8 5v14"/><path d="M16 5v14"/>',
  };
  const icon = (name) => {
    const s = el('span', 'ipd-ico');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
    return s;
  };

  class Player {
    constructor(root, flow, baseUrl) {
      this.root = root;
      this.flow = flow;
      this.base = baseUrl;
      this.steps = new Map(flow.steps.map((s, i) => [s.id, Object.assign({ index: i }, s)]));
      this.order = flow.steps.map((s) => s.id);
      this.history = [];
      this.current = null;
      // 배치(remote 리모컨 / stage 무대 / story 이야기)와 설명 방식(bubble 말풍선 / line 한 줄 / mini 미니).
      // design 이 없으면 예전 모습 그대로다
      const d = flow.design;
      this.design = d ? { layout: ['stage', 'story'].includes(d.layout) ? d.layout : 'remote', guide: ['line', 'mini'].includes(d.guide) ? d.guide : 'bubble', controls: d.controls } : null;
      // 제어기(controls): overlay 는 화면 위에 겹쳐 뜨는 원래 방식, below 는 화면 아래. 한 줄·미니는 설명이 아래에 있으므로 늘 아래다
      // 챕터 안에서 몇 번째 단계인지(예: 3 / 19). 챕터 화면을 경계로 구간을 나눈다.
      // 사람이 세는 단계만 센다: 정지 화면과 시연 영상. 화면이 넘어가는 전환 영상은 단계가 아니라 사이 움직임이므로 도착할 단계와 같은 번호를 쓴다
      this.pos = new Map();
      let run = [], pend = [];
      const lead = []; // [전환 영상 id, 도착할 단계 id]
      const flush = () => { const ids = run; ids.forEach((id, k) => this.pos.set(id, { n: k + 1, total: ids.length, run: ids })); run = []; pend = []; };
      for (const st of flow.steps) {
        if (st.type === 'chapter') flush();
        else if (st.type === 'video' && !st.play) pend.push(st.id);
        else { run.push(st.id); pend.forEach((v) => lead.push([v, st.id])); pend = []; }
      }
      flush();
      lead.forEach(([v, id]) => this.pos.set(v, this.pos.get(id)));
      // 영상 한 편 방식(flow.film): 정지 스텝마다 영상 속 멈춤 지점(at)이 있다.
      // 스텝 하나의 길이 = 앞 지점에서 이 지점까지 영상이 흐르는 시간(m) + 말풍선을 읽는 시간(d). 이것을 이어 붙인 것이 타임라인이다
      this.plan = new Map();
      this.filmIds = [];
      this.filmTotal = 0;
      this.auto = false;
      if (flow.film) {
        let prevAt = null, acc = 0;
        for (const st of flow.steps) {
          if (st.type !== 'image' || st.at == null) continue;
          const label = ((st.hotspots && st.hotspots[0] && st.hotspots[0].label) || '').replace(/\s/g, '');
          const m = prevAt == null ? 0 : Math.max(0, st.at - prevAt);
          const d = st.dwell || clamp(1.8 + label.length * 0.075, 3, 6);
          this.plan.set(st.id, { i: this.filmIds.length, m, d, s: acc, from: prevAt == null ? st.at : prevAt });
          this.filmIds.push(st.id);
          acc += m + d;
          prevAt = st.at;
        }
        this.filmTotal = acc;
      }
      this.build();
      this.go(flow.startStepId || this.order[0], false);
    }

    url(p) { return new URL(p, this.base).href; }

    // 찍은 화면의 폭(css px)
    deviceWidth() { const s = this.flow.steps.find((x) => x.size && x.size.width); return (s && s.size.width) || 390; }

    // 세로로 긴 제품 화면의 폭: 제목과 조작 줄까지 합쳐 화면 높이 안에 들어오게 한다. 너무 작아지면(높이 440 아래) 넘치더라도 읽히는 쪽을 고른다
    fitTall(a) {
      const s = this.screen; s.style.width = '100%';
      const rest = this.root.offsetHeight - s.offsetHeight, full = s.clientWidth;
      // 액자(iframe) 안에서는 창 높이가 곧 우리 높이라 기준이 되지 못한다. 기기 화면의 높이로 잡는다
      const room = window.parent === window ? window.innerHeight : window.screen.availHeight * 0.85;
      s.style.width = Math.floor(Math.min(full, this.deviceWidth(), Math.max(440, room - rest - 2) / a)) + 'px';
    }

    build() {
      const r = this.root;
      r.innerHTML = '';
      // 세로로 긴 제품 화면(모바일로 찍은 것)은 폭을 다 쓰면 몇 화면 높이가 된다. 화면 높이를 넘지 않게 기기 폭 정도로 가운데에 둔다
      const a = this.flow.aspectRatio || 0.5625;
      this.tall = a > 1.2;
      r.classList.toggle('is-tall', this.tall);
      if (!this.design) {
        r.style.aspectRatio = String(1 / a);
        if (this.tall) { r.style.maxWidth = `min(${this.deviceWidth()}px, calc((100vh - 24px) / ${a}))`; r.closest('.ipd-shell')?.classList.add('is-flow'); }
      }
      r.tabIndex = 0;
      r.setAttribute('role', 'region');
      r.setAttribute('aria-label', this.flow.title || 'Product demo');

      this.stage = el('div', 'ipd-stage');
      this.canvas = el('div', 'ipd-canvas');
      this.hotspots = el('div', 'ipd-hotspots');
      this.stage.append(this.canvas, this.hotspots);
      // 영상을 멈췄을 때 화면 가운데에 뜨는 큰 재생 버튼
      this.bigPlay = el('button', 'ipd-bigplay');
      this.bigPlay.type = 'button';
      this.bigPlay.setAttribute('aria-label', '영상 재생');
      const pill = el('span', 'ipd-bigplay-pill');
      pill.append(icon('play'), el('span', null, '이어서 재생'));
      this.bigPlay.append(pill);
      this.bigPlay.addEventListener('click', (e) => { e.stopPropagation(); this.togglePlay(); });
      this.userRate = 1; // 보는 사람이 고른 배속. 스텝이 바뀌어도 유지한다

      this.chapter = el('div', 'ipd-chapter');
      this.progress = el('div', 'ipd-progress');

      const mk = (label, name, fn) => {
        const b = el('button', 'ipd-btn');
        b.append(icon(name));
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        return b;
      };
      this.btnHome = mk('처음으로', 'home', () => this.go(this.flow.startStepId || this.order[0]));
      this.btnPrev = mk('이전', 'prev', () => this.back());
      this.btnNext = mk('다음', 'next', () => this.next());
      this.btnFull = mk('전체화면', 'expand', () => this.fullscreen());
      // 요소 전체화면을 지원하지 않는 브라우저(iPhone Safari 등)에서는 버튼을 숨긴다
      if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) this.btnFull.hidden = true;
      this.btnMenu = mk('챕터 목록', 'menu', () => this.menu.classList.toggle('is-on'));

      this.barTL = el('div', 'ipd-bar tl');
      // 이전 · 현재 위치 · 다음을 한 묶음으로 둔다
      this.count = el('span', 'ipd-count');
      const nav = el('div', 'ipd-nav');
      nav.append(this.btnPrev, this.count, this.btnNext);
      this.barTL.append(this.btnHome, nav);
      document.addEventListener('fullscreenchange', () => {
        this.btnFull.replaceChildren(icon(document.fullscreenElement === r ? 'shrink' : 'expand'));
      });
      const barTR = el('div', 'ipd-bar tr');
      barTR.append(this.btnFull);
      const barBL = el('div', 'ipd-bar bl');
      barBL.append(this.btnMenu);

      this.menu = el('div', 'ipd-menu');
      for (const s of this.flow.steps) {
        if (s.type !== 'chapter' || !s.menu) continue;
        const b = el('button', null, s.menu);
        b.type = 'button';
        b.addEventListener('click', () => { this.menu.classList.remove('is-on'); this.go(s.id); });
        this.menu.append(b);
      }
      if (this.flow.cta) {
        const a = el('a', 'ipd-menu-cta', this.flow.cta.label);
        a.href = this.flow.cta.href;
        if (/^https?:/.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener'; }
        else a.target = '_top';
        this.menu.append(a);
      }

      // 하단 타임라인: 아래쪽에 마우스를 올리면 나타나고, 구간을 누르면 그 스텝으로 간다
      this.timeline = el('div', 'ipd-timeline');
      this.bars = [this.barTL, barTR, barBL];
      if (this.design) this.buildDesign(nav);
      else r.append(this.stage, this.bigPlay, this.chapter, this.timeline, this.barTL, barTR, barBL, this.menu, this.progress);
      r.addEventListener('mousemove', (e) => {
        const b = (this.screen || r).getBoundingClientRect();
        r.classList.toggle('is-tl', (e.clientY - b.top) / b.height > 0.78);
      });
      r.addEventListener('mouseleave', () => r.classList.remove('is-tl'));

      r.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { this.next(); e.preventDefault(); }
        else if (e.key === 'ArrowLeft') { this.back(); e.preventDefault(); }
        else if (e.key === 'Escape') { this.menu.classList.toggle('is-on'); }
        else if (e.key === ' ' && (this.video || (this.current && this.plan.has(this.current.id))) && e.target === r) { this.togglePlay(); e.preventDefault(); }
      });

      // 색: 플로우의 theme → 태그의 data-accent / data-surface 순으로 덮어쓴다
      this.setTheme(Object.assign({}, this.flow.theme, r.dataset.accent && { accent: r.dataset.accent }, r.dataset.surface && { surface: r.dataset.surface }));

      const fit = () => {
        if (this.design) { this.fitDesign(); return; }
        r.style.fontSize = (this.tall ? 13 : clamp(r.clientWidth / 82, 7, 22)) + 'px';
        r.classList.toggle('is-small', r.clientWidth <= 640);
        this.placeCallouts();
      };
      new ResizeObserver(fit).observe(r);
      // 창 높이가 바뀌면 세로 화면의 크기를 다시 정한다. 모바일은 주소창이 들고 날 때마다 흔들리므로 폭이 바뀔 때만 한다
      if (this.tall && this.design && window.matchMedia('(hover: hover)').matches) window.addEventListener('resize', fit);
      fit();
    }

    // ── 배치를 고른 쇼케이스(flow.design) ───────────────────────────
    // 제품 화면 위에는 볼 곳 표시와 말풍선만 둔다. 제목은 위에 있고, 타임라인과 조작 버튼은 placeControls 가 화면 위나 아래에 둔다
    buildDesign(nav) {
      const r = this.root, { layout, guide } = this.design;
      r.classList.add('ipd-d');
      r.dataset.layout = layout; r.dataset.guide = guide;
      r.closest('.ipd-shell')?.classList.add('is-flow');
      const start = this.steps.get(this.flow.startStepId || this.order[0]);
      const head = el('div', 'ipd-head');
      head.append(el('h2', null, this.flow.title || start.title || ''));
      if (start.subtitle) head.append(el('p', null, start.subtitle));
      this.screen = el('div', 'ipd-screen');
      this.screen.append(this.stage, this.bigPlay, this.chapter);
      this.list = el('ol', 'ipd-list');
      const side = el('div', 'ipd-side');
      side.append(head, this.list);
      this.sayText = el('p', 'ipd-say');
      this.sayText.setAttribute('aria-live', 'polite');
      this.btnNext.classList.add('ipd-next');
      this.btnMenu.setAttribute('aria-haspopup', 'true');
      this.btnFull.classList.add('ipd-full');
      this.dock = el('div', 'ipd-dock');
      this.ctl = el('div', 'ipd-ctl');
      this.ctl.append(this.sayText);
      this.nav = nav;
      r.append(side, this.screen, this.dock);
      this.placeControls(false);
    }

    // 제어기를 화면 위에 겹쳐 두거나(원래 방식) 화면 아래 줄에 둔다
    placeControls(over) {
      if (this.over === over) return;
      this.over = over;
      this.root.classList.toggle('is-over', over);
      this.dock.hidden = over;
      if (over) {
        const [tl, tr, bl] = this.bars;
        tl.append(this.btnHome, this.nav); tr.append(this.btnFull); bl.append(this.btnMenu);
        this.screen.append(this.timeline, tl, tr, bl, this.menu);
      } else {
        this.bars.forEach((b) => b.remove());
        this.ctl.append(this.nav);
        this.dock.append(this.btnMenu, this.timeline, this.btnFull, this.ctl, this.menu);
      }
    }

    // 폭에 맞춘다. 좁으면(모바일) 제품 화면 칸을 세로로 키우고, 화면 그림은 빈 곳 없이 칸을 덮는 크기로 둔다
    fitDesign() {
      const r = this.root, a = this.flow.aspectRatio || 0.5625, W = r.clientWidth;
      if (!W) return;
      this.narrow = W <= 640;
      r.classList.toggle('is-narrow', this.narrow);
      r.style.fontSize = clamp(W / 76, 14, 17) + 'px';
      r.style.setProperty('--ipd-a', String(a));
      if (this.tall) this.placeControls(false);
      this.screen.style.aspectRatio = String(1 / (this.tall ? a : this.narrow ? Math.max(a, 1.12) : this.design.layout === 'story' ? Math.max(a, 0.62) : a));
      if (this.tall) this.fitTall(a);
      const w = this.stage.clientWidth, h = this.stage.clientHeight, cw = Math.max(w, h / a);
      // 제품 화면 칸이 좁으면(모바일, 태블릿의 이야기 배치) 제어기가 화면을 많이 가리므로 늘 아래에 둔다
      this.placeControls(this.design.guide === 'bubble' && this.design.controls !== 'below' && w > 640 && !this.tall);
      this.cover = [cw / w, (cw * a) / h];
      for (const n of [this.canvas, this.hotspots]) { n.style.width = cw + 'px'; n.style.height = cw * a + 'px'; }
      if (!this.current) return;
      const st = this.current;
      this.setTransform(st.type === 'image' && !this.motion ? this.focus(st) : st.type === 'chapter' ? null : this.glance(st));
      if (this.hotspots.childElementCount) this.renderHotspots(st, this.view.L);
    }

    // 이 단계에서 보여 줄 자리와 배율. 모바일에서는 만든 사람이 정한 확대보다 글자가 읽히는 크기를 먼저 지킨다
    focus(step) {
      const h = step.hotspots && step.hotspots[0];
      if (!h) return step.zoom;
      const w = this.stage.clientWidth, H = this.stage.clientHeight, cw = w * this.cover[0], ch = H * this.cover[1];
      const one = cw / ((step.size && step.size.width) || 1568); // 확대하지 않았을 때 제품 글자가 줄어드는 비율
      // 모바일로 찍은 화면은 모바일에서도 전체가 읽힌다. 화면이 짧아 작아졌을 때만 볼 곳을 확대한다
      if (!this.narrow || (this.tall && one >= 0.66)) return step.zoom || { level: 1, x: h.x, y: h.y };
      const b = (!h.pinned && (h.box || h.mark || h.ref)) || { x: h.x, y: h.y, w: 0, h: 0 };
      const whole = Math.min(b.w ? (w * 0.9) / (b.w * cw) : 9, b.h ? (H * 0.55) / (b.h * ch) : 9); // 요소 전체가 들어오는 배율
      const L = Math.max(1, 0.64 / one, Math.min(whole, Math.max((step.zoom && step.zoom.level) || 1, 0.82 / one)));
      // 다 들어오지 않는 넓은 요소는 글이 시작하는 왼쪽 위부터 보여 준다
      const x = b.w * cw * L > w * 0.94 ? b.x + (w / 2 - 14) / (cw * L) : b.x + b.w / 2;
      const y = b.h * ch * L > H * 0.6 ? b.y + (H / 2 - 14) / (ch * L) : b.y + b.h / 2 + (this.design.guide === 'bubble' ? (H * 0.14) / (ch * L) : 0);
      return { level: L, x, y };
    }

    // 영상이 흐르는 동안 볼 자리: 확대는 풀고, 도착할 단계의 볼 곳 쪽을 보여 준다
    glance(step) {
      let to = step;
      while (to && to.type !== 'image') to = this.steps.get(this.order[to.index + 1]);
      const f = to && this.focus(to);
      return f ? { level: 1, x: f.x, y: f.y } : null;
    }

    // 아래 줄과 단계 목록
    renderDock(step) {
      const pos = this.pos.get(step.id), r = this.root, one = (s) => (s || '').replace(/\s*\n\s*/g, ' ');
      const label = (s) => s && s.hotspots && s.hotspots[0] && s.hotspots[0].label;
      r.classList.toggle('is-chapter', !pos);
      r.classList.toggle('is-start', step.id === (this.flow.startStepId || this.order[0]));
      if (pos) {
        // 전환 영상이 흐르는 동안에는 도착할 단계의 설명을 미리 보여 준다
        this.sayText.textContent = one(label(step) || label(this.steps.get(pos.run[pos.n - 1])) || '시연 영상');
        const play = !!(step.hotspots && step.hotspots[0] && step.hotspots[0].icon === 'play');
        this.btnNext.replaceChildren(icon(play ? 'play' : 'next'));
        this.btnNext.setAttribute('aria-label', play ? '시연 영상 재생' : '다음');
        this.btnNext.title = play ? '시연 영상 재생' : '다음';
      }
      if (this.design.layout !== 'story') return;
      const items = pos ? pos.run.map((id) => [id, one(label(this.steps.get(id))) || '시연 영상', id === pos.run[pos.n - 1]])
        : this.flow.steps.filter((s) => s.type === 'chapter' && s.menu && s.id !== 'main').map((s) => [s.id, s.menu, s.id === step.id]);
      this.list.replaceChildren(...items.map(([id, text, now]) => {
        const li = el('li'), b = el('button', null, text);
        b.type = 'button';
        if (now) b.setAttribute('aria-current', 'step');
        b.addEventListener('click', () => this.go(id));
        li.append(b);
        return li;
      }));
      // 지금 단계가 목록 안에서 보이게 한다(페이지는 움직이지 않는다)
      const cur = this.list.querySelector('[aria-current]');
      if (cur) this.list.scrollTop = cur.offsetTop - this.list.clientHeight / 2 + cur.offsetHeight / 2;
    }

    // 볼 곳 테두리와 말풍선. 핀을 손으로 옮긴 단계와 요소를 고르지 않은 단계는 동그란 점으로 가리킨다
    renderMark(step, h, go) {
      const L = this.view.L, w = this.stage.clientWidth * this.cover[0], H = this.stage.clientHeight * this.cover[1];
      const b = !h.pinned && (h.box || h.mark || h.ref);
      const ring = el('button', 'ipd-ring' + (b ? '' : ' is-dot') + (h.style === 'pulsating' ? ' is-press' : ''));
      ring.type = 'button';
      ring.setAttribute('aria-label', h.icon === 'play' ? '시연 영상 재생' : '표시된 곳을 눌러 다음 단계로');
      ring.addEventListener('click', go);
      const px = (b ? (h.box ? 0 : 4) : 10) / (w * L), py = (b ? (h.box ? 0 : 3) : 10) / (H * L);
      const q = b || { x: h.x, y: h.y, w: 0, h: 0 };
      this.mark = { x: q.x - px, y: q.y - py, w: q.w + px * 2, h: q.h + py * 2 };
      for (const [k, v] of [['left', this.mark.x], ['top', this.mark.y], ['width', this.mark.w], ['height', this.mark.h]]) ring.style[k] = v * 100 + '%';
      ring.style.setProperty('--inv', String(1 / L));
      this.hotspots.append(ring);
    }

    // 말풍선 자리: 정한 쪽 → 반대쪽 → 아래·위·오른쪽·왼쪽 순서로, 칸 안에 들어오고 볼 곳을 덮지 않는 첫 자리
    placeBubble(h, call) {
      const { tx, ty, L } = this.view, W = this.stage.clientWidth, H = this.stage.clientHeight;
      const cw = W * this.cover[0] * L, ch = H * this.cover[1] * L, ox = (W * tx) / 100, oy = (H * ty) / 100, m = 10, g = 12;
      const w = call.offsetWidth, q = call.offsetHeight, k = this.mark;
      const l = clamp(ox + k.x * cw, 0, W), t = clamp(oy + k.y * ch, 0, H), R = clamp(ox + (k.x + k.w) * cw, 0, W), B = clamp(oy + (k.y + k.h) * ch, 0, H);
      const side = clamp((t + B) / 2 - 26, m, Math.max(m, H - q - m)), mid = clamp((l + R) / 2 - Math.min(w / 2, 90), m, Math.max(m, W - w - m));
      const at = { right: [R + g, side], left: [l - w - g, side], bottom: [mid, B + g], top: [mid, t - q - g] };
      // 화면 위에 뜨는 제어기 자리는 비워 둔다(타임라인은 숨어 있어도 마우스를 옮기면 나타난다)
      const bars = this.over ? [...this.bars.filter((b) => b.offsetWidth), ...(this.timeline.offsetHeight ? [this.timeline] : [])].map((b) => [b.offsetLeft - 6, b.offsetTop - 6, b.offsetLeft + b.offsetWidth + 6, b.offsetTop + b.offsetHeight + 6]) : [];
      const hit = ([x, y]) => bars.some(([a, b, c, d]) => x < c && x + w > a && y < d && y + q > b);
      const order = [h.direction, { right: 'left', left: 'right', top: 'bottom', bottom: 'top' }[h.direction], 'bottom', 'top', 'right', 'left'];
      const ok = order.find((d) => at[d] && at[d][0] >= m && at[d][0] + w <= W - m && at[d][1] >= m && at[d][1] + q <= H - m && !hit(at[d]));
      let spot = ok && at[ok];
      if (!spot) {
        // 볼 곳이 커서 어디에도 자리가 없으면 가장 적게 덮는 자리를 고른다
        const over = ([x, y]) => Math.max(0, Math.min(x + w, R) - Math.max(x, l)) * Math.max(0, Math.min(y + q, B) - Math.max(y, t));
        const inside = ([x, y]) => [clamp(x, m, Math.max(m, W - w - m)), clamp(y, m, Math.max(m, H - q - m))];
        spot = [[(W - w) / 2, H], ...Object.values(at), [W, H], [0, H], [W, 0]].map(inside).map(([x, y]) => [x, this.over ? clamp(y, m + 44, Math.max(m + 44, this.timeline.offsetTop - q - m)) : y]).sort((a, b) => hit(a) - hit(b) || over(a) - over(b))[0];
      }
      call.style.left = spot[0] - (ox + h.x * cw) + 'px';
      call.style.top = spot[1] - (oy + h.y * ch) + 'px';
    }

    // 색을 바꾼다. accent: 강조색, surface: 말풍선·조작 버튼의 판 색, highlight: 눌러야 할 요소에 까는 배경색, bg·title: 섹션 배경과 제목 글자, shadow: 그림자 색, ring: 볼 곳 테두리.
    // 그 위에 올라가는 글자색은 밝기를 보고 고른다(onAccent / onSurface 로 직접 줄 수도 있다)
    setTheme(t) {
      if (!t) return;
      const set = (k, v) => { if (v) this.root.style.setProperty(k, v); };
      const on = (c) => {
        let h = String(c).trim().replace('#', '');
        if (h.length === 3) h = h.replace(/./g, '$&$&');
        if (!/^[0-9a-f]{6}$/i.test(h)) return null;
        const [R, G, B] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * R + 0.7152 * G + 0.0722 * B > 0.42 ? '#0b1220' : '#fff';
      };
      set('--ipd-accent', t.accent); set('--ipd-surface', t.surface); set('--ipd-box', t.highlight);
      if (t.accent) set('--ipd-on-accent', t.onAccent || on(t.accent));
      if (t.surface) set('--ipd-on-surface', t.onSurface || on(t.surface));
      // 연결선: 어두운 판이면 판과 같은 색, 밝은 판이면 화면 위에서 보이도록 어두운 색
      if (t.surface) set('--ipd-line', on(t.surface) === '#fff' ? t.surface : '#16181d');
      // 색 배합(엮을 때 엔진이 풀어 둔다): 섹션 배경·제목 글자·그림자·볼 곳 테두리
      set('--ipd-bg', t.bg); set('--ipd-title', t.title); set('--ipd-shadow', t.shadow); set('--ipd-ring', t.ring);
    }

    fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (this.root.requestFullscreen) this.root.requestFullscreen();
    }

    nextId(step) {
      const i = this.order.indexOf(step.id);
      return this.order[i + 1] || this.flow.startStepId || this.order[0];
    }

    next() {
      const s = this.current;
      if (!s) return;
      if (s.type === 'chapter') { if (s.paths && s.paths[0]) this.go(s.paths[0].target); return; }
      const hs = s.hotspots && s.hotspots[0];
      this.go((hs && hs.target) || s.next || this.nextId(s));
    }

    back() {
      const prev = this.history.pop();
      if (prev) this.go(prev, false);
    }

    go(id, push = true) {
      const step = this.steps.get(id);
      if (!step) { console.error('[ipd] 없는 스텝:', id); return; }
      // 눌린 버튼이 다시 그려지며 사라져도 키보드 조작이 끊기지 않게 포커스를 플레이어로 되돌린다
      const hadFocus = this.root.contains(document.activeElement);
      queueMicrotask(() => {
        if (hadFocus && !this.root.contains(document.activeElement)) this.root.focus({ preventScroll: true });
      });
      if (push && this.current) this.history.push(this.current.id);
      const prev = this.current;
      const pl = this.plan.get(id);
      // 영상 한 편 방식에서 바로 다음 지점으로 넘어갈 때만 그 사이 영상을 재생한다. 뒤로 가거나 건너뛸 때는 바로 그 지점을 보여 준다
      const flows = !!(pl && prev && pl.m > 0 && this.filmIds[pl.i - 1] === prev.id);
      this.current = step;
      this.video = null;
      this.motion = null;
      this.dwell = 0;
      if (this.film) this.film.pause();
      if (!pl) this.auto = false;
      this.root.classList.remove('is-paused');
      this.root.classList.toggle('is-film', !!pl);
      this.root.classList.toggle('is-auto', !!pl && this.auto);
      this.menu.classList.remove('is-on');
      this.renderTimeline(step);
      if (step.type === 'chapter') this.showChapter(step);
      else if (step.type === 'video') this.showVideo(step);
      else if (flows) this.showFilm(step, pl);
      else this.showImage(step);
      if (pl) this.filmLoop();
      this.btnPrev.disabled = this.history.length === 0;
      this.barTL.style.display = step.id === (this.flow.startStepId || this.order[0]) ? 'none' : '';
      this.progress.style.width = ((step.index + 1) / this.order.length) * 100 + '%';
      const pos = this.pos.get(step.id);
      this.count.textContent = pos ? `${pos.n} / ${pos.total}` : '';
      this.count.hidden = !pos;
      if (this.design) this.renderDock(step);
      this.preload(step);
      this.root.dispatchEvent(new CustomEvent('ipd:step', { detail: { id: step.id } }));
    }

    // 타임라인 왼쪽에 적는 이름: 지금 단계가 들어 있는 챕터
    chapterName(step) {
      const steps = this.flow.steps;
      for (let i = steps.findIndex((s) => s.id === step.id); i >= 0; i--) if (steps[i].type === 'chapter' && steps[i].menu && steps[i].id !== 'main') return el('span', 'ipd-tl-name', steps[i].menu);
      return '';
    }

    // 하단 타임라인. 챕터 이름과, 단계마다 같은 폭의 칸을 둔다.
    // 영상 스텝에서는 칸 크기는 그대로 두고 지금 칸 안이 차오르며, 왼쪽에 재생/일시정지와 시간, 오른쪽에 배속이 붙는다.
    renderTimeline(step) {
      const t = this.timeline;
      t.innerHTML = '';
      const start = this.flow.startStepId || this.order[0];
      t.style.display = step.id === start ? 'none' : '';
      this.root.classList.toggle('has-tl', this.plan.has(step.id) || this.pos.has(step.id));
      t.classList.toggle('is-film', this.plan.has(step.id));
      if (this.plan.has(step.id)) { t.classList.remove('is-video'); this.renderFilmTimeline(step); return; }
      const isVideo = step.type === 'video' && !!step.play; // 시연 영상만 재생 막대를 쓴다. 짧은 전환 영상은 평소 막대 그대로
      const track = el('div', 'ipd-tl-track');
      // 칸 = 이 챕터에서 사람이 세는 단계 전부. k번째 칸을 누르면 k번째 단계로 간다(말풍선의 'k / 전체'와 같은 번호)
      const pos = this.pos.get(step.id);
      if (!pos) { t.style.display = 'none'; return; }
      const nowAt = pos.n - 1;
      this.tl = null;
      for (let i = 0; i < pos.run.length; i++) {
        const now = i === nowAt;
        const b = el('button', 'ipd-tl-seg' + (i < nowAt ? ' is-past' : now ? ' is-now' : ''));
        b.type = 'button';
        if (now && isVideo) {
          b.setAttribute('aria-label', '영상 재생 위치');
          this.tl = { seg: b };
          // 누르거나 끌어서 재생 위치를 옮긴다
          const seek = (e) => {
            const v = this.video, r = b.getBoundingClientRect();
            if (!v || !r.width) return;
            const [a, z] = this.range(step, v);
            const to = a + clamp((e.clientX - r.left) / r.width, 0, 1) * (z - a);
            // 구간 요청(Range)을 지원하지 않는 서버에서는 위치를 옮길 수 없다. 그때만 영상을 통째로 받아 메모리에서 재생한다
            const can = v.seekable && v.seekable.length && v.seekable.end(v.seekable.length - 1) > 0.05;
            if (can || v.dataset.blob) { v.currentTime = to; this.tick(); return; }
            v.dataset.blob = '1';
            const paused = v.paused;
            fetch(this.url(step.src)).then((res) => (res.ok ? res.blob() : null)).then((blob) => {
              if (!blob || this.video !== v) return;
              v.addEventListener('loadeddata', () => { v.currentTime = to; this.tick(); if (!paused) v.play().catch(() => {}); }, { once: true });
              v.src = URL.createObjectURL(blob); v.load();
            }).catch(() => {});
          };
          b.addEventListener('pointerdown', (e) => { e.stopPropagation(); b.setPointerCapture(e.pointerId); b.dataset.drag = '1'; seek(e); });
          b.addEventListener('pointermove', (e) => { if (b.dataset.drag) seek(e); });
          const up = () => { delete b.dataset.drag; };
          b.addEventListener('pointerup', up);
          b.addEventListener('pointercancel', up);
          b.addEventListener('click', (e) => e.stopPropagation());
          b.addEventListener('keydown', (e) => {
            const v = this.video;
            if (!v || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
            const [a, z] = this.range(step, v);
            v.currentTime = clamp(v.currentTime + (e.key === 'ArrowRight' ? 1 : -1), a, z);
            e.preventDefault(); e.stopPropagation(); this.tick();
          });
        } else {
          const said = String(this.flow.steps.find((s) => s.id === pos.run[i])?.hotspots?.[0]?.label || '').replace(/\s+/g, ' ').trim();
          b.setAttribute('aria-label', `${i + 1}번째 단계로 이동${said ? `: ${said}` : ''}`);
          if (said) { const at = (i + 0.5) / pos.run.length, tip = el('span', 'ipd-tl-tip' + (at < 0.25 ? ' is-start' : at > 0.75 ? ' is-end' : ''), said); tip.setAttribute('aria-hidden', 'true'); b.append(tip); }
          b.addEventListener('click', (e) => { e.stopPropagation(); this.go(pos.run[i]); });
        }
        track.append(b);
      }
      if (isVideo) {
        const play = el('button', 'ipd-tl-btn ipd-tl-play');
        play.type = 'button';
        play.addEventListener('click', (e) => { e.stopPropagation(); this.togglePlay(); });
        const time = el('span', 'ipd-tl-time');
        const cur = el('b', null, '00:00');
        const tot = el('span', null, '00:00');
        time.append(cur, el('span', null, '/'), tot);
        const rate = el('button', 'ipd-tl-btn ipd-tl-rate');
        rate.type = 'button';
        rate.addEventListener('click', (e) => { e.stopPropagation(); this.cycleRate(); });
        t.append(this.chapterName(step), play, time, track, rate);
        Object.assign(this.tl, { play, cur, tot, rate });
        this.paintControls();
      } else t.append(this.chapterName(step), track);
      t.classList.toggle('is-video', isVideo);
    }

    // ── 영상 한 편 방식 ─────────────────────────────────────────────
    // 타임라인: 시간에 비례한 한 줄 막대. 스텝마다 구간이 나뉘고, 재생 위치 점 하나가 처음부터 끝까지 흐른다
    renderFilmTimeline(step) {
      const t = this.timeline;
      const play = el('button', 'ipd-tl-btn ipd-tl-play');
      play.type = 'button';
      play.addEventListener('click', (e) => { e.stopPropagation(); this.togglePlay(); });
      const time = el('span', 'ipd-tl-time');
      const cur = el('b', null, '00:00');
      const tot = el('span', null, '00:00');
      time.append(cur, el('span', null, '/'), tot);
      const track = el('div', 'ipd-tl-track');
      const now = this.plan.get(step.id).i;
      const fills = [];
      this.filmIds.forEach((id, i) => {
        const p = this.plan.get(id);
        const b = el('button', 'ipd-tl-seg' + (i < now ? ' is-past' : i === now ? ' is-now' : ''));
        b.type = 'button';
        b.style.flexGrow = String(Math.round((p.m + p.d) * 100));
        b.setAttribute('aria-label', `${i + 1}번째 구간으로 이동`);
        b.addEventListener('click', (e) => { e.stopPropagation(); this.go(id); });
        const fill = el('span', 'ipd-tl-fill');
        b.append(fill);
        fills.push(fill);
        track.append(b);
      });
      const rate = el('button', 'ipd-tl-btn ipd-tl-rate');
      rate.type = 'button';
      rate.addEventListener('click', (e) => { e.stopPropagation(); this.cycleRate(); });
      t.append(this.chapterName(step), play, time, track, rate);
      this.tl = { film: true, play, cur, tot, rate, track, fill: fills[now], span: this.plan.get(step.id) };
      this.paintControls();
      this.filmTick();
    }

    // 영상 파일은 챕터에 들어설 때 한 번만 준비한다
    ensureFilm() {
      if (this.film || !this.flow.film) return this.film;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.className = 'is-on ipd-film';
      v.src = this.url(this.flow.film.src);
      // 구간 요청(Range)을 지원하지 않는 서버에서는 위치를 옮길 수 없다. 그때만 통째로 받아 메모리에서 재생한다
      v.addEventListener('loadedmetadata', () => {
        const can = v.seekable && v.seekable.length && v.seekable.end(v.seekable.length - 1) > 0.05;
        if (can || v.dataset.blob) return;
        v.dataset.blob = '1';
        fetch(this.url(this.flow.film.src)).then((res) => (res.ok ? res.blob() : null)).then((blob) => {
          if (!blob) return;
          const at = v.currentTime, moving = !v.paused;
          v.addEventListener('loadeddata', () => { v.currentTime = at; if (moving) v.play().catch(() => {}); }, { once: true });
          v.src = URL.createObjectURL(blob); v.load();
        }).catch(() => {});
      });
      v.addEventListener('click', (e) => { e.stopPropagation(); this.togglePlay(); });
      v.load();
      this.film = v;
      return v;
    }

    // 앞 지점에서 이 스텝의 지점까지 영상을 재생하고, 도착하면 멈춰서 선명한 정지 화면과 말풍선으로 바꾼다
    showFilm(step, pl) {
      this.chapter.classList.remove('is-on');
      this.hotspots.innerHTML = '';
      const hold = this.unzoomWait(step), t00 = performance.now();
      const v = this.ensureFilm();
      const token = this.motion = { step, from: pl.from, to: step.at, held: false };
      const alive = () => this.motion === token;
      const finish = () => {
        if (!alive()) return;
        v.pause();
        this.motion = null;
        this.root.classList.remove('is-paused');
        this.showImage(step);
        this.paintControls();
      };
      const watch = () => {
        if (!alive()) return;
        if (v.currentTime >= token.to - 0.017 || v.ended) return finish();
        if (v.requestVideoFrameCallback && !v.paused) v.requestVideoFrameCallback(watch); else requestAnimationFrame(watch);
      };
      const begin = () => {
        if (!alive()) return;
        const old = [...this.canvas.children].filter((o) => o !== v);
        this.canvas.append(v);
        setTimeout(() => old.forEach((o) => { if (o !== this.canvas.lastElementChild) o.remove(); }), 320);
        // 세워 둔 동안 사용자가 멈춤을 눌렀으면 재생하지 않는다(다시 누르면 togglePlay 가 재생한다). 도착 감시는 바로 시작한다
        const play = () => { if (!alive() || token.held) return; v.playbackRate = this.userRate; v.play().catch(finish); };
        const wait = hold - (performance.now() - t00);
        if (wait > 0) setTimeout(play, wait); else play();
        watch();
      };
      const ready = () => {
        if (!alive()) return;
        // 이미 앞 지점 근처(또는 그리로 흘러가는 중)면 그대로 이어서 재생한다. 아니면 앞 지점으로 옮긴 뒤 재생한다
        if (v.currentTime <= token.from + 0.12 && v.currentTime >= token.from - 4) return begin();
        v.addEventListener('seeked', begin, { once: true });
        v.currentTime = token.from;
      };
      // 영상이 재생할 수 있는 상태가 될 때까지 기다린다. 위치를 옮기는 중(건너뛴 직후)에도 기다려야 하므로 이벤트 하나에 기대지 않고 상태를 본다
      const t0 = performance.now();
      const wait = () => {
        if (!alive()) return;
        if (v.readyState >= 2 && !v.seeking) return ready();
        if (performance.now() - t0 > 8000) return finish(); // 끝내 준비되지 않으면 정지 화면으로 넘어간다
        requestAnimationFrame(wait);
      };
      wait();
      v.addEventListener('error', finish, { once: true });
    }

    // 지금 타임라인의 어디인지(초): 스텝 시작 + 영상이 흐른 만큼 + 말풍선을 읽은 만큼
    filmTime() {
      const pl = this.current && this.plan.get(this.current.id);
      if (!pl) return 0;
      const mo = this.motion;
      const moved = mo && this.film ? clamp(this.film.currentTime - mo.from, 0, pl.m) : pl.m;
      return pl.s + moved + (mo ? 0 : Math.min(this.dwell || 0, pl.d));
    }

    filmTick() {
      const tl = this.tl;
      if (!tl || !tl.film || !tl.fill.isConnected) return;
      const vt = this.filmTime(), T = this.filmTotal || 1, sp = tl.span;
      const part = clamp((vt - sp.s) / (sp.m + sp.d), 0, 1) * 100 + '%';
      tl.fill.style.width = part;
      const mmss = (sec) => { const n = Math.max(0, Math.floor(sec)); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
      tl.cur.textContent = mmss(vt);
      tl.tot.textContent = mmss(Math.ceil(T - 0.05));
    }

    // 화면이 그려질 때마다 재생 위치를 옮기고, 자동 재생 중이면 읽는 시간이 지난 뒤 다음 지점으로 넘긴다
    filmLoop() {
      if (this.looping) return;
      this.looping = true;
      let last = performance.now();
      const f = (now) => {
        const step = this.current, pl = step && this.plan.get(step.id);
        if (!pl) { this.looping = false; return; }
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (this.auto && !this.motion && !document.hidden) {
          this.dwell = (this.dwell || 0) + dt * this.userRate;
          if (this.dwell >= pl.d) {
            const last1 = pl.i === this.filmIds.length - 1;
            this.next();
            if (last1) this.auto = false;
          }
        }
        this.filmTick();
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }

    // 영상에서 실제로 쓰는 구간 [시작, 끝] (초)
    range(step, v) {
      const a = step.start || 0;
      const z = step.end || (isFinite(v.duration) ? v.duration : a);
      return [a, Math.max(a, z)];
    }

    // 지금 칸이 찬 정도와 시간 표시를 영상 위치에 맞춘다
    tick() {
      const v = this.video, tl = this.tl, step = this.current;
      if (!v || !tl || !tl.seg.isConnected) return;
      const [a, z] = this.range(step, v);
      const len = z - a, base = step.rate || 1;
      const p = len > 0 ? clamp((v.currentTime - a) / len, 0, 1) : 0;
      tl.seg.style.setProperty('--p', String(p));
      const mmss = (sec) => { const n = Math.max(0, Math.floor(sec)); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
      // 시간은 만든 사람이 정한 배속 기준으로 보여 준다(2배속 20초 영상은 00:10)
      tl.cur.textContent = mmss((p * len) / base);
      tl.tot.textContent = mmss(Math.ceil(len / base - 0.05));
    }

    paintControls() {
      const tl = this.tl, v = this.video;
      if (!tl || !tl.play) return;
      if (tl.film) {
        tl.play.replaceChildren(icon(this.auto ? 'pause' : 'play'));
        tl.play.setAttribute('aria-label', this.auto ? '일시정지' : '이어서 자동 재생');
        tl.rate.replaceChildren(el('span', null, String(this.userRate)), el('span', 'ipd-tl-x', '×'));
        tl.rate.setAttribute('aria-label', `재생 속도 ${this.userRate}배`);
        this.root.classList.toggle('is-auto', this.auto);
        // 영상이 흐르는 도중에 멈췄을 때만 가운데 큰 재생 버튼을 띄운다(말풍선이 떠 있을 때는 가리지 않는다)
        this.root.classList.toggle('is-paused', !!(this.motion && this.motion.held));
        return;
      }
      const paused = !!(v && v.paused && !v.ended);
      tl.play.replaceChildren(icon(paused ? 'play' : 'pause'));
      tl.play.setAttribute('aria-label', paused ? '재생' : '일시정지');
      tl.rate.replaceChildren(el('span', null, String(this.userRate)), el('span', 'ipd-tl-x', '×'));
      tl.rate.setAttribute('aria-label', `재생 속도 ${this.userRate}배`);
      this.root.classList.toggle('is-paused', paused);
    }

    togglePlay() {
      if (this.current && this.plan.has(this.current.id)) {
        // 영상 한 편 방식: 자동 재생을 켜고 끈다. 영상이 흐르는 중이면 그 자리에서 멈추고 이어서 재생한다
        this.auto = !this.auto;
        const mo = this.motion;
        if (mo && this.film) {
          mo.held = !this.auto;
          if (this.auto) this.film.play().catch(() => {}); else this.film.pause();
        }
        this.paintControls();
        return;
      }
      const v = this.video;
      if (!v) return;
      if (v.paused) v.play().catch(() => {}); else v.pause();
    }

    cycleRate() {
      const R = [1, 1.5, 2, 0.5];
      this.userRate = R[(R.indexOf(this.userRate) + 1) % R.length];
      if (this.video) this.video.playbackRate = ((this.current && this.current.rate) || 1) * this.userRate;
      if (this.film) this.film.playbackRate = this.userRate;
      this.paintControls();
    }

    preload(step) {
      const ids = [];
      if (step.watch) ids.push(step.watch.target);
      if (step.type === 'chapter') (step.paths || []).forEach((p) => ids.push(p.target));
      else ids.push((step.hotspots && step.hotspots[0] && step.hotspots[0].target) || step.next || this.nextId(step));
      if (this.plan.has(step.id) || ids.some((id) => this.plan.has(id))) this.ensureFilm();
      ids.forEach((id) => {
        const s = this.steps.get(id);
        const src = s && (s.src || s.background);
        if (!src) return;
        if (s.type === 'video') {
          // 영상은 미리 받아 두었다가 그 요소를 그대로 재생한다(시작할 때 끊김 방지)
          this.vcache = this.vcache || new Map();
          if (!this.vcache.has(src)) {
            const pv = document.createElement('video');
            pv.muted = true; pv.playsInline = true; pv.preload = 'auto';
            pv.src = this.url(src); pv.load();
            this.vcache.set(src, pv);
          }
        } else { const im = new Image(); im.src = this.url(src); if (im.decode) im.decode().catch(() => {}); }
      });
    }

    // 확대된 화면에서 영상으로 넘어갈 때, 확대가 풀리는 움직임과 영상 속 움직임이 겹치면 덜컥거려 보인다.
    // 확대가 거의 풀릴 때까지(0.7초 곡선의 대부분이 끝나는 0.48초) 영상을 첫 장면에 세워 둘 시간(ms)을 돌려준다
    unzoomWait(step) {
      const zoomed = !!(this.view && this.view.L > 1.01);
      const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.setTransform(this.design ? this.glance(step) : null);
      return zoomed && !still ? 480 : 0;
    }

    setTransform(zoom) {
      const L = (zoom && zoom.level) || 1;
      const x = zoom ? zoom.x : 0.5;
      const y = zoom ? zoom.y : 0.5;
      // 초점(x,y)을 화면 중앙에 두되 가장자리 밖으로 밀리지 않게 제한
      // 화면 그림이 칸보다 크면(kw·kh > 1, 배치를 고른 쇼케이스의 모바일·이야기) 그만큼 더 움직일 수 있다. tx·ty 는 칸 크기에 대한 %
      const [kw, kh] = this.cover || [1, 1];
      const tx = clamp(50 - x * 100 * kw * L, 100 - 100 * kw * L, 0);
      const ty = clamp(50 - y * 100 * kh * L, 100 - 100 * kh * L, 0);
      const t = `translate(${tx / kw}%, ${ty / kh}%) scale(${L})`;
      this.canvas.style.transform = t;
      this.hotspots.style.transform = t;
      this.view = { tx, ty, L };
      return L;
    }

    // 영상 스텝: 소리 없이 자동 재생하고, 끝나면 핫스팟을 띄우거나(있을 때) 다음 스텝으로 넘어간다
    showVideo(step) {
      this.chapter.classList.remove('is-on');
      const hold = this.unzoomWait(step), t0 = performance.now();
      this.hotspots.innerHTML = '';
      const old = [...this.canvas.children];
      let v = this.vcache && this.vcache.get(step.src);
      if (v) this.vcache.delete(step.src);
      else {
        v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        v.src = this.url(step.src);
      }
      // 시연 영상(play)만 멈춤·배속·위치 이동을 받는다. 전환 영상은 그냥 한 번 흘러간다
      const rate = () => (step.rate || 1) * (step.play ? this.userRate : 1);
      v.playbackRate = rate();
      this.canvas.append(v);
      this.video = step.play ? v : null;
      const alive = () => this.current === step && v.isConnected;
      // 재생 막대: 화면이 그려질 때마다 점을 옮겨 끊기지 않게 한다
      const loop = () => { if (!alive()) return; this.tick(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      const paint = () => { if (alive()) this.paintControls(); };
      v.addEventListener('play', paint); v.addEventListener('pause', paint);
      v.addEventListener('loadedmetadata', () => { if (alive()) this.tick(); });
      // 영상 화면을 누르면 멈추고, 다시 누르면 이어서 재생한다
      if (step.play) { v.classList.add('is-play'); v.addEventListener('click', (e) => { e.stopPropagation(); this.togglePlay(); }); }
      // 핫스팟이 있으면 재생 중에도 떠 있고 사람이 눌러야 넘어간다. 없으면 끝나고 자동으로 넘어간다
      const hasSpots = !!(step.hotspots && step.hotspots.length);
      if (hasSpots) this.renderHotspots(step, this.design ? this.view.L : 1);
      const done = () => {
        if (!alive() || hasSpots) return;
        this.go(step.next || this.nextId(step), false);
      };
      const start = () => {
        if (!alive()) return;
        if (step.start) v.currentTime = step.start;
        v.classList.add('is-on');
        setTimeout(() => old.forEach((o) => o.remove()), 320);
        const play = () => { if (!alive()) return; v.playbackRate = rate(); v.play().catch(done); };
        const wait = hold - (performance.now() - t0);
        if (wait > 0) setTimeout(play, wait); else play();
      };
      if (v.readyState >= 2) requestAnimationFrame(start);
      else v.addEventListener('loadeddata', start, { once: true });
      if (step.end) v.addEventListener('timeupdate', () => { if (v.currentTime >= step.end) { v.pause(); done(); } });
      v.addEventListener('ended', done, { once: true });
      v.addEventListener('error', () => { console.error('[ipd] 영상 로드 실패:', step.src); done(); }, { once: true });
    }

    swapImage(src) {
      const old = [...this.canvas.children];
      const img = new Image();
      img.alt = '';
      img.draggable = false;
      img.src = this.url(src);
      this.canvas.append(img);
      const on = () => {
        requestAnimationFrame(() => img.classList.add('is-on'));
        // 그 사이에 다시 맨 위로 올라온 요소(이어서 재생되는 영상)는 지우지 않는다
        setTimeout(() => old.forEach((o) => { if (o !== this.canvas.lastElementChild) o.remove(); }), 320);
      };
      if (img.complete) on(); else { img.onload = on; img.onerror = () => { console.error('[ipd] 이미지 로드 실패:', src); on(); }; }
    }

    showImage(step) {
      this.chapter.classList.remove('is-on');
      this.swapImage(step.src);
      // 영상 한 편 방식: 영상을 이 스텝의 지점에 미리 맞춰 둔다(다음으로 넘길 때 바로 재생되게)
      const f = this.film;
      if (f && step.at != null && f.readyState >= 1 && Math.abs(f.currentTime - step.at) > 0.05) { try { f.currentTime = step.at; } catch (e) {} }
      const L = this.setTransform(this.design ? this.focus(step) : step.zoom);
      this.renderHotspots(step, L);
    }

    renderHotspots(step, L) {
      this.hotspots.innerHTML = '';
      (step.hotspots || []).forEach((h) => {
        // 눌러야 할 요소 위에 까는 옅은 배경. 그 자리를 직접 눌러도 다음 스텝(보통 화면 전환 영상)으로 넘어간다.
        // 이미지와 같이 확대되므로 모서리 둥글기만 역스케일로 보정한다
        if (this.design) this.renderMark(step, h, (e) => { e.stopPropagation(); this.go(h.target || step.next || this.nextId(step)); });
        else if (h.box) {
          const box = el('button', 'ipd-box');
          box.type = 'button';
          box.setAttribute('aria-label', '여기를 눌러 다음 단계로');
          box.addEventListener('click', (e) => { e.stopPropagation(); this.go(h.target || step.next || this.nextId(step)); });
          box.style.left = h.box.x * 100 + '%';
          box.style.top = h.box.y * 100 + '%';
          box.style.width = h.box.w * 100 + '%';
          box.style.height = h.box.h * 100 + '%';
          box.style.setProperty('--inv', String(1 / L));
          this.hotspots.append(box);
        }
        if (this.design && this.design.guide !== 'bubble') return; // 한 줄·미니: 설명은 아래 줄에 나온다
        const wrap = el('div', 'ipd-hs');
        wrap.dataset.dir = this.design ? 'free' : h.direction || 'right';
        wrap.dataset.style = h.style || 'callout';
        wrap.style.left = h.x * 100 + '%';
        wrap.style.top = h.y * 100 + '%';
        wrap.style.transform = `scale(${1 / L})`;
        const go = (e) => { e.stopPropagation(); this.go(h.target || step.next || this.nextId(step)); };
        const dot = el('button', 'ipd-hs-dot');
        dot.type = 'button';
        dot.setAttribute('aria-label', '다음 단계');
        dot.addEventListener('click', go);
        // 핀: 강조색 점 + 숨 쉬는 번짐 + 올리면 나타나는 테
        dot.append(el('span', 'ipd-hs-in'), el('span', 'ipd-hs-out'), el('span', 'ipd-hs-fill'));
        // 누르면 시연 영상이 재생되는 자리: 점 대신 재생 아이콘을 보여 준다
        if (h.icon === 'play') { wrap.dataset.icon = 'play'; dot.setAttribute('aria-label', '시연 영상 재생'); dot.append(icon('play')); }
        const call = el('div', 'ipd-callout');
        // 말풍선 어디를 눌러도 넘어간다
        call.addEventListener('click', go);
        call.append(el('div', 'ipd-callout-text', h.label));
        const foot = el('div', 'ipd-callout-foot');
        const pos = this.pos.get(step.id);
        foot.append(el('span', 'ipd-callout-count', pos ? `${pos.n} / ${pos.total}` : ''));
        const nx = el('button', 'ipd-callout-next');
        const isPlay = h.icon === 'play';
        nx.append(el('span', null, isPlay ? '재생' : '다음'), icon(isPlay ? 'play' : 'arrow'));
        nx.type = 'button';
        nx.setAttribute('aria-label', isPlay ? '시연 영상 재생' : '다음');
        nx.addEventListener('click', go);
        foot.append(nx);
        call.append(foot);
        if (this.design) wrap.append(call); else wrap.append(dot, call);
        this.hotspots.append(wrap);
      });
      this.placeCallouts();
    }

    // 첫 단계에서는 진행 막대가 방금 나타났을 수 있다. 크기와 위치를 그린 다음 재고,
    // 숨김 애니메이션 중에도 마우스를 옮기면 나타날 높이는 남겨 둔다.
    placeCallouts() {
      if (this.design) { this.hotspots.querySelectorAll('.ipd-callout').forEach((call, i) => this.placeBubble(this.current.hotspots[i], call)); return; }
      const bottom = this.timeline.offsetHeight ? this.timeline.offsetTop : this.stage.clientHeight;
      this.hotspots.querySelectorAll('.ipd-callout').forEach((call, i) => {
        this.keepInside(this.current.hotspots[i], call, bottom);
      });
    }

    // 말풍선이 플레이어 밖으로 나가면 안쪽으로 밀어 넣는다(작은 화면 대비).
    // 확대 이동이 끝난 뒤의 위치를 계산으로 구한다: 화면상 위치 = 플레이어 크기 × (이동% + 좌표 × 배율)
    keepInside(h, call, bottom) {
      const { tx, ty, L } = this.view || { tx: 0, ty: 0, L: 1 };
      const W = this.stage.clientWidth, H = this.stage.clientHeight;
      if (!W || !H) return;
      const left = W * (tx / 100 + h.x * L) + call.offsetLeft;
      const top = H * (ty / 100 + h.y * L) + call.offsetTop;
      const m = 6;
      let dx = 0;
      if (left < m) dx = m - left;
      else if (left + call.offsetWidth > W - m) dx = W - m - left - call.offsetWidth;
      const dy = clamp(top, m, Math.max(m, bottom - m - call.offsetHeight)) - top;
      call.style.translate = dx || dy ? `${dx}px ${dy}px` : '';
      call.toggleAttribute('data-shifted', !!(dx || dy));
    }

    showChapter(step) {
      this.setTransform(null);
      this.hotspots.innerHTML = '';
      const c = this.chapter;
      c.classList.remove('is-on');
      c.innerHTML = '';
      c.dataset.align = step.align || 'center';
      const bg = el('div', 'ipd-chapter-bg');
      if (step.background) bg.style.backgroundImage = `url("${this.url(step.background)}")`;
      c.append(bg);
      const h = el('h2', 'ipd-rise', step.title);
      c.append(h);
      if (step.subtitle) c.append(el('p', 'ipd-rise', step.subtitle));
      const paths = el('div', 'ipd-paths ipd-rise');
      (step.paths || []).forEach((p, i) => {
        const b = el('button', 'ipd-path' + ((step.paths.length === 1 && i === 0) ? ' is-lead' : ''));
        b.append(el('span', null, p.label), icon('arrow'));
        b.type = 'button';
        b.addEventListener('click', () => { this.auto = false; this.go(p.target); });
        paths.append(b);
      });
      // 영상 한 편 방식: 같은 내용을 손대지 않고 처음부터 끝까지 이어서 보는 버튼
      if (step.watch) {
        const b = el('button', 'ipd-path is-watch');
        b.append(icon('play'), el('span', null, step.watch.label));
        b.type = 'button';
        b.addEventListener('click', () => { this.auto = true; this.go(step.watch.target); });
        paths.append(b);
      }
      c.append(paths);
      void c.offsetWidth; // 애니메이션 재시작
      c.classList.add('is-on');
    }
  }

  async function mount(root) {
    const src = root.dataset.flow;
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(res.status + ' ' + src);
      const flow = await res.json();
      root.__ipd = new Player(root, flow, new URL('.', new URL(src, location.href)).href.replace(/flows\/$/, ''));
    } catch (err) {
      root.textContent = '데모를 불러오지 못했습니다: ' + err.message;
      console.error('[ipd]', err);
    }
  }

  function tabs(shell) {
    const items = [...shell.querySelectorAll('.ipd-tabs li')];
    const panels = [...shell.querySelectorAll('.ipd-panel')];
    shell.querySelector('.ipd-tabs').style.setProperty('--ipd-tab-count', items.length);
    const pick = (i) => {
      items.forEach((li, k) => {
        li.classList.toggle('is-on', k === i);
        li.querySelector('.ipd-tab').setAttribute('aria-selected', k === i);
      });
      panels.forEach((p, k) => { p.classList.toggle('is-on', k === i); p.inert = k !== i; });
    };
    items.forEach((li, i) => li.querySelector('.ipd-tab').addEventListener('click', () => pick(i)));
    pick(0);
  }

  function init() {
    document.querySelectorAll('.ipd-player[data-flow]').forEach(mount);
    document.querySelectorAll('.ipd-shell').forEach(tabs);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.IPD = { Player, mount };
})();
