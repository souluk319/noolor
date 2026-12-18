// 둘러보는 화면을 바꾸지 않고 촬영용 위치 지정을 만든다. loc() 으로 검증한 것만 반환한다.
import { findSensitive, loc } from './lib.mjs';

const targets = [
  'button', 'a[href]', 'input:not([type=hidden]):not([type=password])', 'textarea', 'select',
  'h1', 'h2', 'h3', 'table', 'summary', '[role]', '[tabindex]', '[onclick]', '[data-action]',
  '[data-testid]', '[data-test]', '[data-qa]', '[data-cy]', '[contenteditable=true]',
  '[aria-label]', '[aria-controls]', '[aria-expanded]', 'img[alt]', '[style*="pointer"]',
].join(',');

// 페이지 안에서 실행한다. 입력한 값이나 링크 주소는 선택자에 넣지 않는다.
function describe(el) {
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
      el.matches('input[type=hidden],input[type=password],[role=presentation],[role=none]') ||
      el.closest('[hidden],[inert],[aria-hidden=true]')) return null;
  const short = (v) => (v || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const tag = el.localName;
  const roles = { button: 'button', a: 'link', h1: 'heading', h2: 'heading', h3: 'heading', textarea: 'textbox', select: 'combobox', img: 'img' };
  const role = el.getAttribute('role') || roles[tag] || (tag === 'input' && el.type === 'search' ? 'searchbox' : tag);
  const label = (el.getAttribute('aria-labelledby') || '').split(/\s+/)
    .map((id) => id && el.getRootNode().getElementById(id)?.textContent).filter(Boolean).join(' ');
  const name = short(label || el.getAttribute('aria-label') || el.labels?.[0]?.innerText ||
    (!el.isContentEditable && !el.matches('input,textarea,select,table') && el.innerText) ||
    el.placeholder || el.title || el.alt || el.querySelector('img[alt]')?.alt);
  const region = el.closest('section,article,nav,aside,form,[role=dialog],[role=region]');
  const section = short(region?.getAttribute('aria-label') || region?.querySelector('h1,h2,h3')?.innerText);
  const box = { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };

  const stable = (node) => {
    for (const attr of ['data-testid', 'data-test', 'data-qa', 'data-cy', 'id', 'name']) {
      const value = node.getAttribute(attr);
      if (!value || !/^[\p{L}_][\p{L}\d_.:-]{0,63}$/u.test(value)) continue;
      return attr === 'id' ? '#' + CSS.escape(value) : '[' + attr + '="' + value + '"]';
    }
  };
  const candidates = [];
  if (name && /^[a-z]+$/.test(role)) candidates.push({ role, name, exact: true });
  const own = stable(el);
  if (own) candidates.push({ css: own });
  if (el.placeholder) candidates.push({ placeholder: short(el.placeholder) });
  // 바깥 영역의 고유한 표식부터 좁혀 보고, 같은 구조가 반복되면 형제 순서까지 지정한다.
  let path = '';
  for (let node = el; node; ) {
    const anchor = node !== el && stable(node);
    if (anchor) {
      if (name) candidates.push({ in: anchor, role, name, exact: true });
      candidates.push({ css: anchor + ' ' + path });
    }
    const parent = node.parentNode;
    if (!parent) break;
    const siblings = [...parent.children].filter((n) => n.localName === node.localName);
    const index = siblings.length > 1 ? ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')' : '';
    path = CSS.escape(node.localName) + index + (path ? ' ' + (node.shadowRoot ? '' : '> ') + path : '');
    node = node.parentElement || parent.host;
  }
  if (path) candidates.push({ css: path });
  return { role, name, section: section === name ? '' : section, box, candidates };
}

const isSensitive = (cfg) => (s) => findSensitive(s, cfg.sensitive, cfg.sensitiveAllow).length > 0;

// 후보 가운데 그 요소 하나만 가리키는 것을 고른다. 이름이 같거나 숨은 복제본이 있으면 첫 번째 것을 임의로 고르지 않는다.
async function pickAt(page, cfg, handle, candidates) {
  for (const spec of candidates) {
    if (isSensitive(cfg)(JSON.stringify(spec))) continue;
    const exact = await loc(page, spec, {}, cfg).evaluateAll((nodes, original) =>
      nodes.length === 1 && nodes[0] === original && original.isConnected, handle).catch(() => false);
    if (exact) return spec;
  }
}

// 요소 하나의 촬영용 위치 지정. 하나로 가리킬 수 없으면 null
export async function selectorOf(page, cfg, handle) {
  const info = await handle.evaluate(describe).catch(() => null);
  return (info && await pickAt(page, cfg, handle, info.candidates)) || null;
}

export async function collectSelectors(page, cfg, limit = 100) {
  const selectors = [], selectorNotes = [];
  const handles = await page.locator(targets).elementHandles();
  const sensitive = isSensitive(cfg);
  let missed = 0;
  try {
    for (const handle of handles) {
      if (selectors.length >= limit) {
        selectorNotes.push('화면당 ' + limit + '개까지 기록했다. 이후 요소는 확인하지 않았다.');
        break;
      }
      const info = await handle.evaluate(describe).catch(() => undefined);
      if (info === null) continue;
      if (!info) { missed++; continue; }
      const { candidates, ...entry } = info;
      if (sensitive(entry.name)) entry.name = '(민감 정보 후보)';
      if (sensitive(entry.section)) entry.section = '';
      entry.at = await pickAt(page, cfg, handle, candidates);
      if (entry.at) selectors.push(entry);
      else missed++;
    }
  } finally { await Promise.all(handles.map((h) => h.dispose())); }
  if (missed) selectorNotes.push('대상 하나로 확인하지 못한 요소 ' + missed + '개는 뺐다.');
  if (page.frames().length > 1) selectorNotes.push('iframe 내부는 확인하지 않았다.');
  return { selectors, selectorNotes };
}
