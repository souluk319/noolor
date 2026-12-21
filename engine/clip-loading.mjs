// 영상에서 로딩 화면 빼기: 화면이 넘어가는 영상을 찍는 동안 페이지가 "불러오는 중" 인 구간을 시각으로 남기고,
// 그 구간의 프레임을 빼서 영상이 기다림 대신 바뀐 결과를 보여 주게 한다. 첫 장면(누르기 전)과 마지막 장면(다 뜬 뒤)은 항상 남긴다.
// 쓰는 법: const log = await installLoadingLog(page, cfg) 를 한 번 하고, 영상 시작에 log.start(), 끝에 const spans = await log.stop().
//          프레임 [{ ts(초) }] 와 spans 로 keepFrames(frames, spans) 를 부르면 남길 프레임 번호가 나온다.

// 로딩으로 보는 글자의 기본값. showcase.json 의 app.loadingText 가 있으면 그것도 본다
export const LOADING_TEXT = '불러오는 중|불러오고 있|로딩 ?중|읽어오는 중|가져오는 중|잠시만 기다려|Loading\\b|Fetching\\b';
const LOADING_SEL = ['[class*="skeleton"]', '[class*="animate-pulse"]', '[class*="spinner"]', '[aria-busy="true"]', '[role="progressbar"]'];

// 브라우저에서 도는 부분: 켜져 있으면 짧은 간격으로 로딩 여부를 재고, 바뀔 때마다 알린다
export const loadingProbe = ({ sel, loading, text }) => {
  const KEY = '__psLoad';
  const on = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
  const re = new RegExp(text, 'i');
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const busy = () => {
    const m = (sel && document.querySelector(sel)) || document.body;
    if (!m) return true;
    if ([...m.querySelectorAll(loading.join(','))].some(visible)) return true;
    // 글자는 보이는 것만 본다(숨겨 둔 안내 문구는 세지 않는다)
    const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (re.test(n.nodeValue) && n.parentElement && visible(n.parentElement)) return true;
    return false;
  };
  let last = null;
  const tick = () => {
    if (!on()) { last = null; return; }
    const b = busy();
    if (b !== last) { last = b; window.__psLoadMark?.(b, Date.now()); }
  };
  // 화면이 바뀌면 그리기 전에 바로 본다(마이크로태스크는 다음 그리기보다 먼저 돈다). 40ms 확인은 놓친 변화(글자 색·숨김 등)를 위한 것
  let pending = false;
  const kick = () => { if (pending || !on()) return; pending = true; queueMicrotask(() => { pending = false; tick(); }); };
  new MutationObserver(kick).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  setInterval(tick, 40);
  if (document.readyState !== 'loading') tick(); else addEventListener('DOMContentLoaded', tick);
};

// 노드 부분: 페이지에 한 번 설치한다. 페이지가 바뀌어도(같은 사이트) 이어서 잰다
export const installLoadingLog = async (page, cfg = {}) => {
  const app = cfg.app || {};
  const text = [LOADING_TEXT, app.loadingText].filter(Boolean).join('|');
  const marks = [];
  await page.exposeBinding('__psLoadMark', (_src, busy, at) => { marks.push({ busy, at: at / 1000 }); });
  await page.addInitScript(loadingProbe, { sel: app.main || null, loading: [...LOADING_SEL, ...(app.loading || [])], text });
  // 이미 열려 있는 페이지에도 넣는다(설치 전에 열린 페이지)
  await page.evaluate(loadingProbe, { sel: app.main || null, loading: [...LOADING_SEL, ...(app.loading || [])], text }).catch(() => {});
  return {
    start: async () => { marks.length = 0; await page.evaluate(() => { try { sessionStorage.setItem('__psLoad', '1'); } catch {} }).catch(() => {}); },
    // 로딩이던 구간 [시작, 끝](초, 화면 녹화 프레임 시각과 같은 시계). 끝나지 않은 구간은 멈춘 시각까지로 본다
    stop: async () => {
      await page.waitForTimeout(60);
      await page.evaluate(() => { try { sessionStorage.removeItem('__psLoad'); } catch {} }).catch(() => {});
      const end = Date.now() / 1000, spans = [];
      // 구간 앞뒤에 여유를 둔다. 시작: 화면 녹화의 프레임 시각과 페이지 시계 사이의 작은 어긋남.
      // 끝: 페이지에서 로딩이 사라진 뒤 화면에 다시 그려지기까지 몇십 ms 동안의 프레임은 아직 로딩 화면이다
      const PAD = 0.05, END_PAD = 0.12;
      let open = null;
      for (const m of marks) {
        if (m.busy && open == null) open = m.at - PAD;
        else if (!m.busy && open != null) { spans.push([open, m.at + END_PAD]); open = null; }
      }
      if (open != null) spans.push([open, end]);
      return spans;
    },
  };
};

// 화면 프레임은 도착하는 순서가 찍힌 순서와 다를 때가 있다(페이지가 바뀌는 순간 옛 화면 프레임이 늦게 온다).
// 도착한 순서대로 이으면 옛 화면이 영상 끝에 붙으므로, 찍힌 시각(ts) 순으로 늘어놓는다. 늦게 온 프레임 수를 돌려준다
export const inOrder = (frames) => {
  const late = frames.filter((f, i) => i && f.ts < Math.max(...frames.slice(0, i).map((g) => g.ts))).length;
  frames.sort((a, b) => a.ts - b.ts);
  return late;
};

// 남길 프레임 번호: 로딩 구간 안에 찍힌 프레임을 뺀다. 첫·마지막 프레임은 항상 남긴다
export const keepFrames = (frames, spans) => {
  const keep = [];
  frames.forEach((f, i) => {
    if (i === 0 || i === frames.length - 1) return keep.push(i);
    if (!spans.some(([a, b]) => f.ts >= a && f.ts < b)) keep.push(i);
  });
  return keep;
};
