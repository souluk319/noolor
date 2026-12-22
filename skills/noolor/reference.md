# showcase.json 쓰는 법

쇼케이스 폴더 하나에 `showcase.json` 하나가 있다. 에이전트는 이 파일을 쓰고, 도구는 이 파일대로 움직인다.
사람이 에디터에서 고친 것도 이 파일에 들어간다. 그래서 **통째로 새로 쓰지 말고 필요한 곳만 고친다.**

```
<쇼케이스 폴더>/
  showcase.json     설정 + 찍을 순서(sets) + 단계(flows)
  .env              테스트 계정 (도구만 읽는다. 값을 대화·문서에 적지 않는다)
  assets/<세트>/    찍은 정지 화면(.jpg), 영상(.mp4), 요소 위치(meta.json)   ← capture 가 만든다
  flows/<주제>.json 재생 파일                                               ← build 가 만든다
  player/           재생기 두 파일                                          ← build 가 맞춰 둔다
  index.html        미리보기 페이지 (없을 때만 만든다)
  embed.html        액자 방식으로 넣을 때 쓰는 한 장짜리
  .work/            작업 기록: 둘러보기 결과, 점검 기록, 확인용 사진, 백업 (공개하지 않는다)
    private.json    제품 주소, 바꿀 이름(mask), 금지어(sensitive)           ← 도구가 showcase.json 에서 옮겨 둔다
    blocked.json    찍을 때 막은 요청의 주소
```

**밖에 나가면 안 되는 설정은 `.work/private.json` 에 있다.** `product.url`, `product.hostMustMatch`, `mask`, `sensitive` 가 그렇다. 바꾸기 전 이름과 제품 서버 주소가 그대로 적히기 때문이다.

- 새로 적을 때는 아래처럼 `showcase.json` 에 적는다. 도구가 다음에 읽을 때 `private.json` 으로 옮기고 `showcase.json` 에서는 지운다. 사라진 것이 아니다
- 이미 있는 `mask` 에 더해진다. 같은 정규식을 다시 적으면 새로 적은 것으로 바뀐다. 빼려면 `private.json` 에서 지운다
- 완성본을 남에게 넘기거나 웹에 올릴 때는 폴더째 주지 말고 `noolor_embed` 로 필요한 파일만 복사한다
- `.work/` 없이 받은 폴더도 엮기와 에디터는 된다. 다시 찍으려면 `product.url` 을 다시 적는다

## 1. 맨 위 설정

```jsonc
{
  "product": {
    "name": "제품 이름",
    "url": "https://staging.example.com",
    "environment": "staging",            // staging | demo | production. 사람에게 확인받은 값
    "hostMustMatch": "\\.staging\\.",    // 선택. 이 정규식에 안 맞는 주소면 찍지 않는다
    "audience": "누가 보는가"
  },
  "browser": { "viewport": { "width": 1568, "height": 782 }, "dpr": 2, "locale": "ko-KR", "timezone": "Asia/Seoul", "colorScheme": "light",
               "storage": { "theme": "light" } },                  // 선택. 미리 넣어 둘 localStorage 값
  "login": { "path": "/", "userEnv": "DEMO_ID", "passEnv": "DEMO_PASS",   // .env 안의 변수 이름. 로그인이 없는 제품이면 login 을 통째로 뺀다
             "submit": { "role": "button", "name": "로그인", "exact": true },  // 선택. 없으면 제출 버튼을 찾는다
             "done": "nav a[href='/home']" },                              // 로그인이 끝났음을 알려 주는 요소
  "app": { "ready": "nav", "main": "main",                // ready: 화면 틀이 떴음을 알려 주는 요소. main: 본문(스크롤되는 상자)
           "loadingText": "불러오는 중|Loading" },          // 이 글자가 보이는 동안은 찍지 않는다
  "mask": [ ["홍길동", "g", "데모 사용자"] ],               // 화면의 글자를 찍기 전에 바꿔 놓는다: [정규식, 플래그, 바꿀 말]. 이메일은 자동으로 바뀐다
  "maskCss": [ [".user-name", "데모 사용자"], ["img.avatar", "blur"] ],  // 이름을 미리 알 수 없는 곳은 선택자로 집어 통째로 바꾼다. "blur" 는 흐리게
  "sensitive": ["고객사이름"],                             // 점검 때 화면과 문구에서 찾을 금지어
  "readonly": { "postPolicy": "block", "allowPost": ["/api/search$"] },   // 조회에 POST 를 쓰는 제품이면 그 주소만 열어 준다
  "theme": { "accent": "#2fb58a", "surface": "#16181d", "highlight": "#2fb58a", "product": "#6d4aff" },   // accent 의 기본은 Noolor 초록. product 는 theme 이 제품 화면에서 뽑은 색
  //  색 배합을 쓰려면: "theme": { "accent": "#2fb58a", "palette": "sea", "custom": { "accent": "#0a6ebd" } }  (아래 표)
  "design": { "layout": "remote", "guide": "bubble", "controls": "overlay" },   // 선택. 배치와 설명 방식(아래 표). 없으면 예전 모습 그대로다
  "cta": { "label": "도입 문의하기", "href": "https://…" },   // 선택. 챕터 목록 맨 아래 버튼
  "home": { "background": "세트/화면이름" },                 // 선택. 첫 화면 배경
  "labels": { "outro": "마지막 챕터 마무리 화면의 한 줄" }
}
```

### 색 배합 (theme.palette, theme.custom)

`palette` 를 적으면 섹션 배경·제목 글자·포인트·말풍선과 조작기의 판 색이 배합에서 정해진다. 적지 않으면 예전대로 `accent`·`surface`·`highlight` 만 쓴다(이미 만든 쇼케이스의 색은 바뀌지 않는다).

| palette | 이름 | 섹션 배경 | 제목 글자 | 포인트 | 판 |
|---|---|---|---|---|---|
| `product` | 제품 색 | #f4f5f7 | #15171c | 제품에서 뽑은 `theme.product`(없으면 `theme.accent`) | #ffffff |
| `orange` | 주황 | #e9edeb | #141a17 | #cf3f12 | #f8faf9 |
| `midnight` | 한밤 | #222b27 | #f3f6f4 | #ff7a50 | #18201c |
| `nightsea` | 밤바다 | #101a2e | #eef3ff | #7aa2ff | #1b2844 |
| `sea` | 바다 | #e8f2f8 | #0d2433 | #0a6ebd | #ffffff |
| `forest` | 숲 | #edf4ee | #14261b | #1f7a4a | #ffffff |
| `rose` | 장미 | #fbeff2 | #2b141b | #c42d5c | #ffffff |
| `mono` | 흑백 | #ffffff | #111417 | #111417 | #ffffff |

- `custom` 에 `bg`·`title`·`accent`·`surface`·`onAccent`(버튼 글자)·`shadow`(그림자)·`highlight` 를 `#rrggbb` 로 적으면 그것만 덮는다
- 버튼 글자와 그림자는 비워 두면 자동이다. 버튼 글자는 포인트 위에서 더 잘 읽히는 흰색·검정 가운데 하나, 그림자는 어두운 배경이면 검정, 밝은 배경이면 포인트를 어둡게 섞은 색
- 8종은 모두 제목·설명·버튼·말풍선 글자 대비가 4.5:1 이상이다. 직접 고른 색이 그보다 낮으면 엮을 때 알려 주되 막지 않는다
- 섹션 배경과 제목 글자는 배치(`design`)를 쓸 때 보인다

### 배치와 설명 방식 (design)

| 설정 | 값 | 모습 |
|---|---|---|
| `layout` | `remote` (기본) | 제목 아래에 제품 화면 |
| | `stage` | 가운데 큰 제목과 강조색 빛 위에 제품 화면 |
| | `story` | 왼쪽에 단계 글, 오른쪽에 제품 화면 |
| `guide` | `bubble` (기본) | 볼 곳 옆에 말풍선 |
| | `line` | 화면 아래 한 줄에 설명과 이전·다음 |
| | `mini` | 설명은 글로, 버튼은 작게 |
| `controls` | `overlay` (기본) | 타임라인과 버튼이 제품 화면 위에 겹쳐 뜬다. 타임라인은 아래쪽에 마우스를 올리면 나타난다 |
| | `below` | 타임라인과 버튼을 제품 화면 아래에 늘 보여 준다 |

- `line`·`mini` 이거나 제품 화면 칸이 좁으면(640px 이하: 모바일, 태블릿의 `story`) `controls` 와 상관없이 늘 화면 아래에 둔다
- 모바일 폭에서는 제품 화면 칸을 세로로 키우고 볼 곳 둘레를 확대한다. 단계에 적은 `zoom` 보다 글자가 읽히는 크기를 먼저 지킨다
- 액자(iframe)로 넣으면 높이를 맞추는 짧은 코드가 함께 들어간다. 그 코드를 빼면 아래가 잘린다
- `init` 으로 새로 만든 쇼케이스는 `{ "layout": "remote", "guide": "bubble" }` 로 시작한다. 사람은 에디터의 **보여 주는 방식**에서 바꾸고(원래 방식을 고르면 `design` 이 지워진다), 색은 **색 배합**에서 고른다. 이 값도 사람이 고친 것이므로 다시 엮을 때 바꾸지 않는다

### 제품의 모바일 화면을 찍기 (browser.device)

```jsonc
"browser": { "device": "Pixel 7", "viewport": { "width": 390, "height": 844 }, "dpr": 2 }
```

- `device` 를 적으면 둘러보기·로그인·찍기가 모두 모바일 기기로 연다(모바일 화면 처리, 터치, 브라우저 이름). 이름은 `Pixel 7`, `iPhone 14` 처럼 적는다
- 화면 크기는 `viewport` 가 정한다. 없거나 가로로 긴 PC 크기가 남아 있으면 390×844 로 찍는다. 가로·세로는 짝수여야 한다
- 새로 만들 때는 `node engine/init.mjs <폴더> --url=… --device="Pixel 7"`. 이미 만든 폴더는 `browser` 를 고치고 **둘러보기부터 다시** 한다(요소 자리가 달라진다)
- 메뉴가 햄버거 버튼 안에 숨어 있는 제품은 메뉴를 누르기 전에 그 버튼을 누르는 조작을 먼저 적는다
- 페이지에 넣으면 세로 화면은 기기 폭 정도로 가운데에 놓이고, 제목과 조작 줄까지 화면 높이 안에 들어온다. 제어기는 늘 화면 아래에 둔다. 창 높이가 아주 낮으면 글자가 읽히도록 조금 넘칠 수 있다
- PC 화면과 모바일 화면을 둘 다 보여 주려면 쇼케이스 폴더를 따로 만든다

## 2. 요소를 가리키는 법 (위치 지정)

찍을 때 누를 곳과 위치를 읽을 곳을 이렇게 적는다. 위에서 몇 번째가 아니라 **이름·글자·주소**로 가리킨다.

| 적는 법 | 뜻 |
|---|---|
| `"main h1"` | CSS 선택자 |
| `{ "menu": "/firewall" }` | 그 주소로 가는 메뉴 링크 |
| `{ "role": "button", "name": "필터" }` | 역할과 이름. `"exact": true` 면 이름이 똑같아야 한다 |
| `{ "text": "보호 규칙" }` | 그 글자가 적힌 요소. 기본은 똑같은 글자, `"exact": false` 면 포함 |
| `{ "placeholder": "검색" }` | 입력 칸의 안내 글자 |
| `{ "css": "tbody tr", "hasText": "차단", "nth": 0 }` | 선택자 + 조건 |
| `{ "row": "hit", "css": "td:nth-child(2)" }` | `pick` 으로 고른 행 안에서 |

덧붙이는 것: `"in": "main"` (본문 안에서만), `"in": "css"` (그 안에서만), `"within": { 다른 위치 지정 }` (그 요소 안에서), `"re": true` (name·text·hasText 를 정규식으로), `"nth"`, `"last"`.

## 3. 찍을 순서 (sets)

세트 하나 = 한 번에 이어서 찍는 화면 묶음. 결과는 `assets/<세트 이름>/` 에 들어간다.

```jsonc
"sets": { "fw": { "steps": [
  { "do": "open", "path": "/", "settle": 3000 },
  { "do": "shot", "name": "01-dashboard", "targets": { "menu": { "menu": "/firewall" } } },
  { "do": "clip", "name": "v01-open", "actions": [ { "do": "click", "at": { "menu": "/firewall" }, "waitUrl": "**/firewall**" } ] },
  { "do": "shot", "name": "02-top", "targets": { "card": "a.kpi", "title": { "text": "최근 위반", "exact": false, "in": "main" } } },
  { "do": "pick", "as": "hit", "rows": { "css": "tbody tr", "in": "main" }, "key": "td:nth-child(2) a",
    "where": [ { "has": "차단", "not": "test" }, { "has": "차단" } ] },
  { "do": "clip", "name": "v02-row", "actions": [ { "do": "scroll", "at": { "row": "hit" }, "pad": 90 } ] },
  { "do": "shot", "name": "03-row", "targets": { "row": { "row": "hit" }, "reason": { "row": "hit", "css": "td:nth-child(7)" } } }
] } }
```

| do | 하는 일 | 주요 값 |
|---|---|---|
| `open` | 그 주소로 간다 | `path`, `settle`(기다릴 ms) |
| `shot` | 정지 화면을 찍고 `targets` 의 요소 위치를 읽는다. 로딩이 끝날 때까지 기다린다 | `name`(NN-이름), `targets`{이름: 위치 지정} |
| `clip` | `actions` 를 하는 동안의 화면 변화를 영상으로 남긴다. 영상은 데이터가 다 뜬 화면에서 끝난다. 로딩 화면(불러오는 중 글자, `app.loading`·`app.loadingText`)이던 프레임은 뺀다 | `name`(vNN-이름), `actions`, `max`(초), `keepLoading`(true 면 로딩 프레임을 남김) |
| `pick` | 목록에서 조건에 맞는 행을 골라 이름을 붙인다 | `as`, `rows`, `where`{has, not, cols}, `key`(행 안 링크) |
| `note` | 화면의 글자를 meta.json 에 적어 둔다(문구를 쓸 때 참고) | `key`, `at` |
| `click` | 누른다 | `at`, `waitUrl`(`re:` 로 시작하면 정규식), `navigates`, `waitFor`, `settle`, `allow`, `optional`(있을 때만) |
| `scroll` | 일정한 곡선으로 스크롤한다 | `at`(그 요소가 보이게) 또는 `top`, `pad`, `ms` |
| `type` | 검색창에 글자를 친다 | `at`, `text`, `enter` |
| `key` | Escape·Tab·화살표만 | `key` |
| `wait` | 기다린다 | `for`(요소), `ready`(로딩 끝), `ms` |
| `reveal` | 화면 밖에 있는 요소(긴 메뉴의 아래쪽)를 보이게 스크롤한다 | `at` |
| `grab` | 목록에서 글자를 읽어 이름을 붙인다. `type` 의 `text` 에서 `{이름}` 으로 쓴다(검색어를 화면에 실제로 있는 값으로 넣을 때) | `as`, `rows`, `col`, `match`(정규식), `from` |
| `check` | 찍기 전에 화면을 확인한다. 안 맞으면 그 단계를 실패로 남긴다(예: 사람 이름이 나오는 칸이 있으면 찍지 않기) | `at`, `notText`, `hasText`, `why` |

**규칙**

- `clip` 의 첫 장면은 바로 앞 `shot` 과, 마지막 장면은 바로 뒤 `shot` 과 같은 화면이어야 한다. 그래서 순서는 늘 `shot → clip → shot` 이다. clip 밖에서 화면을 바꾸지 않는다
- 화면이 넘어가는 영상은 3.2초를 넘으면 기다린 구간을 빨리 감는다. 글자를 치는 영상은 그대로 둔다
- 화면 녹화에는 마우스 커서가 찍히지 않으므로, 영상을 찍는 동안에만 페이지에 커서 점과 누를 때 퍼지는 원을 그린다. 정지 화면에는 나오지 않는다. 끄려면 `showcase.json` 맨 위에 `"clipCursor": false`
- 로딩 화면이던 프레임은 영상에서 뺀다(첫·마지막 장면은 남는다). 로딩 과정 자체를 보여 줄 영상만 그 단계에 `"keepLoading": true`
- `pick` 의 `where` 는 여러 개를 적을 수 있다. 앞의 조건부터 찾고 없으면 다음 조건으로 넘어간다
- `targets` 에는 말풍선으로 가리킬 요소를 넉넉히 넣는다. 나중에 필요해지면 다시 찍어야 한다

**읽기 전용 잠금** — 도구가 강제한다

- 로그인 뒤에는 GET 요청만 나간다. PUT·PATCH·DELETE 는 항상 막고, POST 는 `readonly.allowPost` 에 적은 주소만 나간다. 막은 요청은 결과에 적힌다
- 저장·삭제·승인·추가·내보내기처럼 무언가를 바꾸는 이름의 버튼은 누르지 않는다. **화면을 열기만 하는** 버튼(예: '규칙 추가'가 입력 폼을 여는 경우)은 그 단계에 `"allow": "폼을 열기만 한다. 저장은 누르지 않는다"` 처럼 사유를 적어야 눌린다. 사유는 결과에 남는다
- 같은 사이트 안의 주소로 가는 링크(메뉴 등)는 이름에 '승인' 같은 말이 있어도 눌린다. 이동일 뿐이고, 바꾸는 요청은 요청 잠금이 막는다. 로그아웃·삭제 이름의 링크는 막는다
- 글자는 검색창에만 넣는다. 다른 입력 칸은 `allow` 가 있어야 한다
- `allow` 를 쓰기 전에 그 버튼이 정말 열기만 하는지 화면에서 확인한다. 애매하면 누르지 않는다

## 4. 단계 (flows)

```jsonc
"flows": [ {
  "id": "firewall", "title": "첫 화면 제목", "subtitle": "첫 화면 한 줄", "tab": "탭 이름", "tabNote": "탭 설명",
  "chapters": [ {
    "name": "방화벽", "set": "fw", "intro": "02-top", "end": "05-verdict",     // intro·end: 제목 화면과 마무리 화면의 배경
    "why": "제목 화면의 한 줄(왜 필요한가)", "start": "방화벽 눌러 보기",
    "closing": "마무리 화면의 한 줄", "nextLabel": "다음 챕터 버튼 글자",
    "steps": [
      { "shot": "01-dashboard", "at": ["menu", "r", -0.02], "dir": "right", "say": "왼쪽 메뉴에서\n'방화벽'을 엽니다.", "zoom": true, "press": true },
      { "clip": "v01-open" },
      { "shot": "02-top", "at": ["title", "c", 0.012, 0.09], "dir": "bottom", "say": "지난 7일 동안\n몇 건을 막았는지\n먼저 봅니다.", "zoom": true },
      { "shot": "02-top", "at": "search", "dir": "bottom", "say": "…", "press": true },
      { "clip": "v02-search", "play": true }
    ]
  } ]
} ]
```

| 값 | 뜻 |
|---|---|
| `shot` | 그 단계의 화면(세트 안의 정지 화면 이름). 다른 세트면 `"set"` 을 같이 적는다 |
| `at` | 핀 자리. `"요소"` 또는 `[요소, 기준, x 보정, y 보정]`. 기준: `c` 가운데, `l` 왼쪽, `r` 오른쪽, `t` 위, `b` 아래. 보정은 화면 대비 비율(0.01 = 화면 폭의 1%) |
| `at` 의 요소 이름 끝에 `~` | 요소 상자 대신 **그 안의 글자 자리**를 쓴다. 줄 전체 폭을 차지하는 제목·문장의 글자 끝을 가리킬 때: `["sentence~", "r", 0.014]` |
| `dir` | 말풍선이 붙는 쪽: `right` `bottom` `left` `top` |
| `say` | 말풍선 문구. `\n` 으로 줄을 나눈다 |
| `zoom` | `true`(1.5배) 또는 숫자(1.4~1.8) |
| `press` | 누를 곳 단계. 그 요소 위에 옅은 배경이 깔리고 핀이 숨을 쉰다. `"box": "다른요소"` 로 배경을 깔 요소를 바꾸거나 `"box": false` 로 끈다 |
| `pin` | `[x, y]`. 사람이 에디터에서 핀을 옮긴 자리다. **지우지 않는다** |
| `clip` | 화면이 넘어가는 영상. `"play": true` 면 눌러서 보는 시연 영상이고, 바로 앞 단계가 재생 버튼이 된다 |

**핀 자리는 도구가 잡는다**: 누를 곳 단계에서 요소 가운데를 가리키면(보정 없이), 넓은 요소는 말풍선 쪽 가장자리 안쪽에, 작은 버튼은 가장자리 바로 바깥에 핀이 놓인다. 설명 단계는 `at` 의 기준과 보정으로 글자 옆에 둔다. 좌표를 눈대중으로 적지 않는다.

## 5. 도구 순서

`init` → (.env 에 계정) → `explore` → 구성안을 사람에게 확인 → sets 작성 → `capture` → 찍힌 화면을 직접 열어 봄 → flows 작성 → `theme` → `build` → `check --quick` 과 `shots` 로 고치기 → `check` 전체 → `editor` 로 사람에게 보여 줌 → `embed`

## 민감 정보 검출

점검과 둘러보기는 화면 글자에서 이메일, 내부 IP, 키·토큰, **서버·노드 이름 꼴**(`db02`, `Server34`, `web-01`, `*.internal` 등)을 찾는다. 걸리면 `mask` 정규식으로 가리고 다시 찍는다. 살펴보니 서버 이름이 아니면(패키지 이름 등) `"sensitiveAllow": ["그 글자"]` 에 적는다.

**찍기**는 정지 화면마다 표의 열 제목, 필드 이름, 프로필, 호칭과 법인 표기를 보고 사람·고객사 이름 후보를 자동으로 찾는다. 후보가 있으면 사진을 남기고 해당 단계를 실패로 표시한다. 경고에는 화면 이름과 종류, 왼쪽 위 기준 위치(가로·세로 CSS 픽셀, 최대 8곳)가 나온다. 공개할 수 없는 값은 `mask` 또는 `maskCss`로 가린 뒤 다시 찍고, 공개해도 되는 값만 `sensitiveAllow`에 적는다. 촬영 중의 경고는 이미 찍은 화면에 대한 `check`와 별개다. 단서 없는 이름이나 동영상에만 나오는 이름은 놓칠 수 있으므로 직접 확인하고 알고 있는 금지어는 `sensitive`에도 적는다.
