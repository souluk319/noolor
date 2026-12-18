// page.evaluate 에서 실행한다. 원문은 브라우저 안에서만 비교하고 가릴 위치만 돌려준다.
export function scanNames(allow = []) {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const allowed = new Set(allow.map((s) => clean(s).toLowerCase()));
  const person = /^(?:성명|이름|담당자|작성자|등록자|수신자|사용자|고객|직원|대표자|주문자|신청자|승인자|소유자|회원)(?:명|이름)?$|^(?:full ?name|contact(?: person)?|author|assignee|owner|(?:user|employee|customer) ?name)$/i;
  const company = /^(?:고객사|거래처|회사|업체|기업|법인|사업자|소속사|상호|조직)(?:명|이름)?$|^(?:company|organization|client|customer|account|business)(?: ?name)?$/i;
  const kindOf = (label) => {
    const t = clean(label).replace(/[:：*]$/, '').replace(/[\s_-]/g, '');
    return company.test(t) ? '고객사' : person.test(t) ? '사람' : null;
  };
  const isName = /^(?:[가-힣]{2,5}|[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}.'’-]+){1,3})$/iu;
  const dummy = /^(?:데모|예시|테스트|샘플|익명|비공개|미지정|미등록|없음|선택|전체|관리자|사용자|담당자|로그인|검색|정보|등록|목록|변경|입력|수정|관리|demo\b|example\b|unknown\b|none$|n\/a$)|[*•●]|(?:하세요|없습니다|입니다|선택|검색)$/i;
  const hits = [], seen = new Set();
  const add = (kind, raw, el) => {
    const value = clean(raw).replace(/(?:\s*님|\s+씨)$/, '');
    if (!kind || !value || value.length > 80 || dummy.test(value) || allowed.has(value.toLowerCase()) || allowed.has(clean(raw).toLowerCase())) return;
    if (kind === '사람' ? !isName.test(value) : !/\p{L}/u.test(value)) return;
    if (el.closest('[hidden], [inert]') || !el.getClientRects().length) return;
    for (let a = el; a; a = a.parentElement) {
      const style = getComputedStyle(a);
      if (style.visibility !== 'visible' || style.opacity === '0' || style.filter.includes('blur(')) return;
    }
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return;
    const x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top));
    const key = kind + ':' + value + ':' + x + ':' + y;
    if (!seen.has(key)) { seen.add(key); hits.push({ kind, x, y }); }
  };

  // 같은 열의 제목을 따라간다. HTML 표와 role 로 만든 그리드를 모두 본다.
  for (const table of document.querySelectorAll('table,[role="table"],[role="grid"]')) {
    let columns = [];
    for (const row of table.querySelectorAll('tr,[role="row"]')) {
      const cells = [...row.querySelectorAll(':scope > th,:scope > td,:scope > [role="columnheader"],:scope > [role="cell"],:scope > [role="gridcell"]')];
      if (cells.length && cells.every((e) => e.matches('th,[role="columnheader"]'))) {
        columns = cells.flatMap((e) => Array(e.colSpan || 1).fill(kindOf(e.innerText)));
      } else {
        let i = 0;
        for (const cell of cells) {
          if (!cell.matches('th')) add(columns[i], cell.innerText, cell);
          i += cell.colSpan || 1;
        }
      }
    }
  }
  // 라벨과 값이 분리된 필드, 프로필 및 문장 속 호칭·법인 표기.
  for (const el of document.body.querySelectorAll('*')) {
    if (el.matches('script,style,noscript,template,textarea,input[type=password],input[type=hidden]')) continue;
    if (el.matches('input')) {
      const label = el.labels?.[0]?.innerText || el.getAttribute('aria-label') || el.placeholder || el.name;
      add(kindOf(label), el.value, el);
      continue;
    }
    const parts = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => clean(n.nodeValue)).filter(Boolean);
    const value = parts.join(' ');
    if (!value) continue;
    const field = kindOf(value);
    const next = el.nextElementSibling;
    if (field && next && !el.matches('button,a,th[scope=col],[role=columnheader]') && !next.matches('th,button,a,[role=columnheader]')) {
      add(field, next.innerText, next);
    }
    const label = el.getAttribute('aria-label') || el.getAttribute('data-label');
    const hint = (el.id + ' ' + (el.getAttribute('class') || '')).replace(/([a-z])([A-Z])/g, '$1-$2');
    const tagged = /\b(?:company|customer|client|organization)[-_]name\b/i.test(hint) ? '고객사'
      : /\b(?:(?:user|author|profile|member|employee|full)[-_]name|author|assignee|me)\b/i.test(hint) ? '사람' : null;
    add(kindOf(label) || tagged, tagged === '사람' && value.includes('@') ? parts[0] : value, el);
    const pair = /^([^:：]{1,20})[:：]\s*(.+)$/.exec(value);
    if (pair) add(kindOf(pair[1]), pair[2], el);
    else {
      // 빈칸으로만 나뉘면 '조직 준비', '회사 규정을 확인하세요' 같은 보통 글일 수 있다. 회사 쪽은 이름표로만 쓰는 낱말이고 뒤가 문장이 아닐 때만 본다
      const [, label, rest] = /^(\S+)\s+(.+)$/.exec(value) || [], kind = label && kindOf(label);
      if (kind && (kind === '사람' || (/(?:명|이름)$|^(?:고객사|거래처|소속사|상호)$|^(?:company|customer|client)$/i.test(label) && !/[.!?。]$|(?:다|요|오)$|\s\S+(?:을|를|은|는|에서|으로)\s/.test(rest)))) add(kind, rest, el);
    }
    for (const m of value.matchAll(/(?:^|[^\p{L}])([가-힣]{2,4})\s*(?:님|씨|대리|과장|팀장|부장|대표)(?=$|[^\p{L}]|께|이|의|은)/gu)) add('사람', m[1], el);
    for (const m of value.matchAll(/(?:주식회사|\(주\)|㈜)\s*[\p{L}\d&.-]+|[\p{L}\d&.-]+\s*(?:주식회사|\(주\)|㈜)|(?:[A-Z][\w&.-]*\s+){1,4}(?:Inc|Ltd|LLC|Corp|Corporation)\.?(?!\w)/gu)) add('고객사', m[0], el);
  }
  return hits;
}
