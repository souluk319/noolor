// 견본 제품 "Parcel Desk": 배송 지연을 찾아 원인을 확인하는 가짜 관리 화면. productshow 도구를 시험하는 용도다.
const ORDERS = [
  ['PD-1042', '서울 강남', '한빛택배', 'late', '2일 지연', '허브 분류 대기', '물량이 몰려 대전 허브에서 분류를 기다리는 중입니다.'],
  ['PD-1038', '부산 해운대', '바다로지스', 'late', '1일 지연', '주소 확인 필요', '동·호수가 빠져 배송 기사가 고객 확인을 기다립니다.'],
  ['PD-1031', '대구 수성', '한빛택배', 'late', '3일 지연', '허브 분류 대기', '물량이 몰려 대전 허브에서 분류를 기다리는 중입니다.'],
  ['PD-1045', '인천 연수', '새벽배송', 'go', '배송 중', '', ''], ['PD-1044', '광주 서구', '한빛택배', 'go', '배송 중', '', ''],
  ['PD-1040', '서울 마포', '새벽배송', 'done', '완료', '', ''], ['PD-1039', '수원 영통', '바다로지스', 'done', '완료', '', ''],
  ['PD-1036', '제주 제주시', '바다로지스', 'done', '완료', '', ''],
];
const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const page = location.pathname.replace(/^\/|\.html$/g, '') || 'index';
const q = new URLSearchParams(location.search);
if (page !== 'login' && !localStorage.getItem('pd_user')) location.replace('/login.html');
const tag = (s, t) => `<span class="tag ${s}">${t}</span>`;
const shell = (active, body) => {
  document.body.append($(`<div class="shell"><nav aria-label="메뉴"><div class="logo">Parcel Desk</div>
    <div class="grp">배송</div><a href="/" class="${active === 'index' ? 'active' : ''}">오늘 현황</a><a href="/orders.html" class="${active === 'orders' ? 'active' : ''}">주문</a><a href="/returns.html" class="${active === 'returns' ? 'active' : ''}">반품</a>
    <div class="me">김민수<br>kim.minsu@parceldesk.example</div></nav><main>${body}</main></div>`));
};
const views = {
  login: () => {
    document.body.append($(`<form class="login"><h1>Parcel Desk</h1><p class="muted">배송 관리</p><input name="id" placeholder="아이디" autocomplete="off"><input name="pw" type="password" placeholder="비밀번호"><button class="btn primary" type="submit">로그인</button></form>`));
    document.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; if (f.id.value && f.pw.value) { localStorage.setItem('pd_user', '1'); location.href = '/'; } });
  },
  index: () => {
    const late = ORDERS.filter((o) => o[3] === 'late').length;
    shell('index', `<h1>오늘 현황</h1><p class="lead">늦어지는 주문부터 확인하고, 왜 늦는지 바로 들어가 봅니다.</p>
      <div class="kpis"><a class="kpi" href="/orders.html"><span>오늘 출고</span><b>128</b><span>어제보다 12건 많음</span></a>
      <a class="kpi late" href="/orders.html?status=late"><span>지연 중</span><b>${late}</b><span>약속한 날짜를 넘긴 주문</span></a>
      <a class="kpi" href="/returns.html"><span>반품 요청</span><b>0</b><span>처리할 것 없음</span></a></div>
      <div class="card"><h2>지연 사유</h2><p>허브 분류 대기 2건 · 주소 확인 필요 1건</p></div>`);
  },
  orders: () => {
    shell('orders', `<h1>주문</h1><p class="lead">상태로 거르고, 주문번호로 찾습니다.</p>
      <div class="bar"><button data-s="">전체</button><button data-s="late">지연</button><button data-s="done">완료</button><input type="search" placeholder="주문번호 검색" aria-label="주문번호 검색"></div>
      <table><thead><tr><th>주문번호</th><th>도착지</th><th>택배사</th><th>상태</th><th>사유</th></tr></thead><tbody><tr><td colspan="5" class="muted">불러오는 중</td></tr></tbody></table>`);
    let status = q.get('status') || '', word = '';
    const draw = () => {
      document.querySelectorAll('.bar button').forEach((b) => b.classList.toggle('on', b.dataset.s === status));
      const rows = ORDERS.filter((o) => (!status || o[3] === status) && (!word || o[0].toLowerCase().includes(word.toLowerCase())));
      document.querySelector('tbody').innerHTML = rows.map((o) => `<tr><td><a href="/order.html?id=${o[0]}">${o[0]}</a></td><td>${o[1]}</td><td>${o[2]}</td><td>${tag(o[3], o[4])}</td><td>${o[5] || '-'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">맞는 주문이 없습니다</td></tr>';
    };
    document.querySelector('.bar').addEventListener('click', (e) => { if (e.target.dataset.s != null) { status = e.target.dataset.s; draw(); } });
    document.querySelector('input').addEventListener('input', (e) => { word = e.target.value; draw(); });
    setTimeout(draw, 500);   // 조회하는 척 조금 기다린다(도구가 로딩이 끝날 때까지 기다리는지 보려고)
  },
  order: () => {
    const o = ORDERS.find((x) => x[0] === q.get('id')) || ORDERS[0];
    shell('orders', `<h1>${o[0]}</h1><p class="lead">${o[1]} · ${o[2]} · ${tag(o[3], o[4])}</p>
      <div class="card" id="why"><h2>왜 늦어지는가</h2><p class="reason">${o[5] || '지연 없음'}</p><p>${o[6] || '약속한 날짜 안에 움직이고 있습니다.'}</p></div>
      <div class="card" id="trail"><h2>지나온 길</h2><ul class="steps"><li><time>12/12 09:10</time>집화 완료</li><li><time>12/12 21:40</time>대전 허브 도착</li><li class="stuck"><time>12/13 08:00</time>분류 대기 (멈춘 지 2일)</li></ul></div>
      <div class="bar"><button id="recount">지연 시간 다시 계산</button><button id="del">주문 삭제</button></div>`);
    document.getElementById('recount').onclick = () => fetch('/api/recount', { method: 'POST' }).catch(() => {});
    document.getElementById('del').onclick = () => fetch('/api/orders/' + o[0], { method: 'DELETE' }).catch(() => {});
  },
  returns: () => shell('returns', `<h1>반품</h1><p class="lead">반품 요청을 받아 회수 일정을 잡습니다.</p><div class="card"><p class="muted">데이터가 없습니다</p></div>`),
};
views[page]?.();
