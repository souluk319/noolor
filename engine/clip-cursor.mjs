// 영상용 누름 표시: 화면 녹화에는 마우스 커서가 찍히지 않아 무엇을 눌렀는지 보이지 않는다.
// 페이지 안에 작은 점(커서)과 누를 때 퍼지는 원을 그려 녹화에 남긴다. 영상을 찍는 동안에만 켠다(정지 화면에는 나오지 않는다).
// 쓰는 법: page.addInitScript(cursorInit) 를 한 번 하고, 영상 시작에 cursorOn(page), 끝에 cursorOff(page).
// 같은 사이트 안에서 페이지가 바뀌어도 이어지도록 켬 상태와 마지막 위치를 sessionStorage 에 둔다.

// 브라우저에서 도는 부분(addInitScript 로 모든 페이지에 들어간다). 켜기 전에는 아무것도 그리지 않는다
export const cursorInit = () => {
  const KEY = '__psCursor', POS = '__psCursorPos', ID = '__ps_cursor';
  const on = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
  const save = (x, y) => { try { sessionStorage.setItem(POS, JSON.stringify([x, y])); } catch {} };
  const saved = () => { try { return JSON.parse(sessionStorage.getItem(POS) || 'null'); } catch { return null; } };
  let dot = null;
  // 위치를 모르는 동안(켠 뒤 마우스가 아직 안 움직임)은 숨겨 둔다. 화면 왼쪽 위에 점이 떠 있으면 안 된다
  const place = (x, y) => { if (dot) { dot.style.transform = `translate(${x}px, ${y}px)`; dot.style.opacity = '1'; } };
  const ensure = () => {
    if (!document.documentElement) return null;
    if (dot && dot.isConnected) return dot;
    dot = document.getElementById(ID) || document.createElement('div');
    dot.id = ID;
    dot.setAttribute('aria-hidden', 'true');
    Object.assign(dot.style, {
      position: 'fixed', left: '0', top: '0', width: '18px', height: '18px', margin: '-9px 0 0 -9px', boxSizing: 'border-box',
      borderRadius: '50%', background: 'rgba(20, 20, 28, .62)', border: '2px solid #fff', boxShadow: '0 1px 5px rgba(0, 0, 0, .35)',
      pointerEvents: 'none', zIndex: '2147483647', opacity: '0',
    });
    document.documentElement.append(dot);
    const p = saved(); if (p) place(p[0], p[1]);
    return dot;
  };
  const ripple = (x, y) => {
    if (!document.documentElement) return;
    const r = document.createElement('div');
    r.className = '__ps_ripple';
    r.setAttribute('aria-hidden', 'true');
    Object.assign(r.style, {
      position: 'fixed', left: `${x}px`, top: `${y}px`, width: '44px', height: '44px', margin: '-22px 0 0 -22px', boxSizing: 'border-box',
      borderRadius: '50%', border: '3px solid rgba(91, 85, 232, .9)', background: 'rgba(91, 85, 232, .18)', pointerEvents: 'none', zIndex: '2147483646',
    });
    document.documentElement.append(r);
    const done = () => r.remove();
    if (r.animate) r.animate([{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(1.25)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = done;
    else setTimeout(done, 520);
  };
  addEventListener('mousemove', (e) => { if (!on()) return; ensure(); place(e.clientX, e.clientY); save(e.clientX, e.clientY); }, true);
  addEventListener('mousedown', (e) => { if (!on()) return; ensure(); place(e.clientX, e.clientY); ripple(e.clientX, e.clientY); }, true);
  const start = () => { if (on()) ensure(); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
  window.__psCursorOn = () => { try { sessionStorage.setItem(KEY, '1'); } catch {} ensure(); };
  window.__psCursorOff = () => {
    try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(POS); } catch {}
    document.querySelectorAll(`#${ID}, .__ps_ripple`).forEach((n) => n.remove());
    dot = null;
  };
};

// 노드에서 부르는 부분
export const cursorOn = (page) => page.evaluate(() => window.__psCursorOn?.()).catch(() => {});
export const cursorOff = (page) => page.evaluate(() => window.__psCursorOff?.()).catch(() => {});
