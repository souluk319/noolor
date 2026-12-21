<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/noolor-logo-mix-on-dark.svg">
    <img src="editor/brand/noolor-logo-mix.svg" alt="Noolor" width="360">
  </picture>
  <h3>방문자가 직접 눌러 보는 제품 데모</h3>
  <p><strong>Claude Code · Codex용 MCP 플러그인</strong></p>
  <p>제품 주소와 시연할 기능을 알려 주세요.<br>Noolor가 실제 화면을 촬영해 웹사이트에 넣을 데모를 만듭니다.</p>
  <p><a href="#작동-방식">작동 방식</a> · <a href="#설치"><strong>설치</strong></a> · <a href="#예제-실행">예제 실행</a> · <a href="#내-제품으로-만들기">첫 데모</a> · <a href="#에디터">에디터</a> · <a href="#사이트에-넣기">배포</a></p>
</div>

## ChainShield · 차단 사유 확인

![ChainShield 방화벽에서 최근 정책 위반 목록을 열고 첫 번째 패키지의 취약점과 차단 정책을 확인하는 과정](docs/readme/chainshield.gif)

패키지 다운로드가 막혔을 때는 **방화벽**에서 **최근 정책 위반**을 엽니다. 첫 번째 행을 보면 취약점 두 건이 발견된 패키지에 어떤 차단 정책이 적용됐는지 알 수 있습니다.

## Clavis · 위험 노드 찾기

![Clavis 대시보드에서 위험 노드 수를 확인한 뒤 토폴로지에서 빨간색으로 표시된 DB 그룹을 찾는 과정](docs/readme/clavis.gif)

대시보드에는 위험 상태인 노드가 한 개 있다고 나옵니다. **토폴로지**를 열면 이 노드가 속한 DB 그룹이 빨간색으로 표시됩니다.

두 GIF는 시연 과정을 네 단계로 줄인 예시입니다. 실제 데모에서는 방문자가 핀이나 **다음** 버튼을 눌러 원하는 속도로 진행합니다. 미리 촬영한 화면을 사용하므로 제품에 로그인할 필요가 없고, 메뉴를 눌러도 원본 데이터는 바뀌지 않습니다.

## 작동 방식

Noolor는 **제품 주소와 테스트 계정을 받아, 방문자가 웹사이트에서 직접 눌러 보는 데모를 만드는 도구**입니다. 데모는 제품을 실제로 연결하지 않습니다. 미리 찍어 둔 화면과 짧은 전환 영상을 잇고, 그 위에 핀과 말풍선을 붙여 "여기를 누르면 이렇게 된다"를 보여 줍니다.

| 순서 | 하는 일 | 남는 것 |
| --- | --- | --- |
| 1. 둘러보기 | 로그인해서 메뉴를 모두 열고 화면마다 제목·버튼·표를 읽습니다. 이동만 하고 데이터를 바꾸지 않습니다. | 화면 목록과 사진 |
| 2. 장면·문구 | 탭·필터처럼 보기만 바꾸는 조작을 눌러 보고, 볼 사람에게 의미 있는 이야기를 골라 말풍선 문구를 씁니다. | 촬영 순서(`showcase.json`) |
| 3. 촬영 | 정해진 순서대로 제품을 조작하며 정지 화면, 화면이 넘어가는 영상, 누를 요소의 위치를 남깁니다. 저장·삭제·승인 같은 버튼은 잠가 두고 누르지 않습니다. | 화면과 영상(`assets/`) |
| 4. 엮기 | 화면, 영상, 요소 위치, 문구를 재생 파일로 묶습니다. | 재생 파일(`flows/`)과 미리보기 페이지 |
| 5. 점검 | 여섯 가지 브라우저 환경에서 모든 단계를 열어, 말풍선이 가리거나 넘치지 않는지, **다음** 버튼이 눌리는지, 민감 정보가 보이지 않는지 봅니다. | 점검 보고서 |
| 6. 고치기·넣기 | 에디터에서 문구와 핀을 고치고, 사이트의 원하는 자리에 넣습니다. | 사이트에 들어간 재생기와 데모 파일 |

`/productshow`는 이 순서를 한 번에 돌리고(`productshow_auto`), 장면을 직접 정하고 싶을 때는 단계마다 확인받으며 진행합니다. 모든 결과는 데모마다 만드는 **작업 폴더**에 남습니다. 사이트로 나가는 것은 재생기와 데모 파일뿐이고, 계정(`.env`), 제품 주소와 이름을 바꾸는 규칙(`.work/private.json`), 촬영 기록(`.work/`)은 작업 폴더에 남습니다.

## 설치

[Claude Code](#claude-code)와 [Codex](#codex) 중 사용하는 도구에 맞춰 플러그인을 설치하세요. Noolor 스킬과 MCP 서버가 함께 등록됩니다. 명령과 도구 이름은 아직 예전 이름인 `productshow`(`/productshow`, `productshow_*`)를 씁니다.

[Node.js](https://nodejs.org/) 20 이상과 npm, Git이 필요합니다. 화면 전환을 영상으로 녹화하려면 [FFmpeg](https://ffmpeg.org/download.html)도 설치하세요.

### Claude Code

```sh
claude plugin marketplace add souluk319/noolor
claude plugin install productshow@cywell-tools
```

촬영과 검수에 필요한 브라우저는 처음 한 번만 설치하면 됩니다.

```sh
npx --yes playwright@1.66.0 install chromium firefox webkit
```

Claude Code를 다시 열고 `/productshow`를 입력하세요. 명령 목록에 `/productshow:productshow`가 보이면 해당 항목을 선택합니다.

### Codex

```sh
codex plugin marketplace add souluk319/noolor
codex plugin add productshow@cywell-tools
```

Codex를 다시 열고 새 대화에서 `productshow_doctor`를 실행하세요. 처음 실행할 때 Playwright와 브라우저 세 종류를 내려받아 설치하므로 시간이 걸릴 수 있습니다.

`$productshow`를 입력하면 스킬을 선택할 수 있습니다. 목록에 `productshow:productshow`로 표시되면 해당 항목을 선택하세요.

<details>
<summary>Codex에서 소스 코드를 직접 사용하거나 한 프로젝트에만 설치하기</summary>

플러그인을 설치했다면 이 단계는 건너뜁니다. 직접 개발하거나 특정 프로젝트에서만 사용하려면 아래 명령을 실행하세요.

```sh
git clone https://github.com/souluk319/noolor.git
cd noolor
npm ci
npx playwright install chromium firefox webkit
node codex/install.mjs --project="../my-site"
```

`../my-site`를 실제 프로젝트 경로로 바꾸세요. 설치 스크립트가 해당 프로젝트의 `.agents/skills/productshow/`에 스킬을 복사하고 `.codex/config.toml`에 서버를 등록합니다. Codex에서 프로젝트를 신뢰해야 설정이 적용됩니다.

모든 프로젝트에서 사용하려면 마지막 줄을 `node codex/install.mjs --user`로 바꾸세요. 이 방식은 저장소에서 서버를 실행하므로 저장소를 옮기면 설정의 서버 경로도 바꿔야 합니다. [기존 설치에서 전환하는 방법](codex/README.md)

</details>

<details>
<summary>다른 MCP 클라이언트에 등록하기</summary>

위의 소스 코드 설치 절차에서 `npx playwright install chromium firefox webkit`까지만 실행합니다. 클라이언트 설정의 `mcpServers`에 아래 `productshow` 항목을 추가하세요. `args`에는 내려받은 `mcp/server.mjs`의 절대 경로를 입력합니다.

```json
{
  "mcpServers": {
    "productshow": {
      "command": "node",
      "args": ["C:/tools/noolor/mcp/server.mjs"]
    }
  }
}
```

스킬을 지원하는 클라이언트라면 [skills/productshow](skills/productshow)를 스킬 디렉터리에 복사합니다. 스킬을 지원하지 않으면 작업을 시작할 때 `productshow_playbook`과 `productshow_reference`를 호출해 제작 절차와 설정 형식을 확인하세요.

</details>

### 설치 확인

| 환경 | 터미널 명령 | 정상일 때 표시되는 내용 |
| --- | --- | --- |
| Claude Code 플러그인 | `claude plugin list` | `productshow@cywell-tools` 옆에 `enabled` |
| Claude Code MCP 서버 | `claude mcp list` | `plugin:productshow:productshow` 옆에 `Connected` |
| Codex 플러그인 | `codex plugin list` | `productshow@cywell-tools` 옆에 `installed, enabled` |
| Codex MCP 서버 | `codex mcp list` | `productshow` 옆에 `enabled` |

등록을 확인한 뒤 새 대화에서 `productshow_doctor`를 실행합니다. Node.js, Playwright, 브라우저 세 종류와 FFmpeg의 설치 상태가 나옵니다. Chromium은 화면 촬영에 쓰고, Firefox와 WebKit으로는 같은 데모가 다른 브라우저에서도 제대로 보이는지 확인합니다.

### 업데이트

새 판이 나오면 마켓플레이스 목록을 새로 받은 뒤 플러그인을 업데이트하고, Claude Code나 Codex를 다시 여세요.

```sh
claude plugin marketplace update cywell-tools
claude plugin update productshow@cywell-tools
```

Codex는 `codex plugin marketplace upgrade cywell-tools`로 목록을 새로 받은 뒤 다시 열면 됩니다. `claude plugin list`에서 버전을 확인할 수 있습니다. 소스 코드를 직접 쓰는 경우에는 저장소에서 `git pull`과 `npm ci`를 실행합니다.

바로 시작하려면 [내 제품으로 만들기](#내-제품으로-만들기)로 이동하세요. 아래 예제로 에디터를 먼저 사용해 봐도 좋습니다.

## 예제 실행

배송 관리 서비스 **Parcel Desk**에서 배송이 지연된 주문을 찾고, 지연 사유를 설명하는 말풍선을 수정해 봅니다. 예제에는 촬영한 화면이 들어 있어 로그인할 필요가 없습니다.

<details>
<summary>플러그인 사용자를 위한 실습 예제 내려받기</summary>

아래 명령은 터미널에서 실습 예제를 실행할 때만 필요합니다. 이미 저장소를 내려받았다면 이 단계는 건너뜁니다.

```sh
git clone https://github.com/souluk319/noolor.git
cd noolor
npm ci
```

</details>

원본을 그대로 두고 연습할 수 있도록 예제를 `.work/lesson`에 한 번 복사합니다. 다음부터는 두 번째 줄만 실행하면 됩니다.

```sh
node -e "require('node:fs').cpSync('examples/sample-showcase', '.work/lesson', {recursive:true, force:false, errorOnExist:true})"
node engine/serve.mjs .work/lesson
```

터미널에 **미리보기**와 **에디터** 주소가 나옵니다. 두 주소를 각각 새 탭으로 열고, 실습을 마칠 때까지 터미널은 열어 두세요.

1. 미리보기에서 **지연 주문**을 선택하고 **지연 주문 눌러 보기**를 누릅니다.
2. **다음**을 누른 뒤 대시보드에서 **지연 중**을 선택합니다. 배송이 늦어진 주문만 목록에 남습니다.
3. 목록에서 지연 사유를 찾았다면 [에디터](#에디터)에서 이 열을 가리키는 말풍선을 바꿔 보세요.

[예제 재생 화면 보기](docs/readme/showcase.gif)

## 내 제품으로 만들기

주소와 테스트 계정만 있으면 됩니다. 무엇을 어떤 순서로 보여 줄지는 Noolor가 정합니다.

```text
/productshow https://demo.example.com
```

Noolor가 제품을 둘러보고, 사는 사람이 관심을 가질 화면과 이야기를 골라 문구를 쓰고, 찍고, 스스로 사진을 검토해 다시 찍고, 시험용 이름은 예시 이름으로 바꾸고, 여섯 가지 브라우저 환경에서 점검까지 마칩니다(`productshow_auto`, 15~25분). 저장·삭제·승인처럼 데이터를 바꾸는 버튼은 누르지 않습니다. 끝나면 미리보기 주소를 받아 완성본을 보고, 고칠 곳만 말하거나 에디터에서 고칩니다. 끝까지 해결하지 못한 것이 있으면 그 목록을 함께 받습니다.

중심 화면 고르기, 문구 쓰기, 사진 검토 같은 판단은 Claude가 합니다. 이 컴퓨터에 Claude Code가 설치돼 있으면 `claude` 명령으로 묻고, 저장소 폴더의 `.env` 에 `ANTHROPIC_API_KEY=...` 한 줄을 두거나(git 이 무시해 올라가지 않습니다) 서버에서 같은 이름의 환경 변수를 두면 Messages API로 묻습니다. 키가 있어도 `claude` 명령을 쓰려면 `NOOLOR_AI=claude` 로 둡니다. API로 물으면 쓴 토큰과 대략의 비용이 작업 폴더의 `auto.json` 에 `ai` 로 남습니다. 키를 쇼케이스 폴더나 커밋하는 파일에 두지 마세요. 왜 키가 필요한지, 어떻게 고르는지, 비용은 [docs/ai.md](docs/ai.md)에 있습니다.

보여 주고 싶은 장면이 정해져 있다면 데모를 볼 사람과 그 사람이 해 볼 일을 함께 알려 주세요. 아래 예시에서 주소를 테스트 환경 주소로 바꾸고, 사용하는 도구에 맞는 명령을 대화창에 입력합니다.

**Claude Code**

```text
/productshow https://demo.example.com
보안 담당자가 패키지 다운로드가 막힌 이유를 확인하는 과정을 보여 줘.
방화벽에서 시작해서 차단 정책을 확인하는 장면까지 담고 싶어.
```

**Codex**

```text
$productshow https://demo.example.com
운영자가 대시보드에서 위험 노드를 발견한 뒤
토폴로지에서 어느 그룹에 속한 노드인지 찾는 데모를 만들어 줘.
```

이렇게 장면을 지정하거나 구성을 먼저 확인하겠다고 하면, Noolor가 화면을 둘러보고 시연 순서를 제안합니다. 촬영 전에 빠진 단계나 불필요한 장면이 있는지 확인하세요. 예를 들어 차단 사유만 보여 주려면 정책을 변경하는 단계까지 넣을 필요는 없습니다.

구성안을 확정하면 Noolor가 화면과 전환 장면을 촬영하고 클릭할 곳에 핀과 말풍선을 붙입니다. 브라우저별 검사가 끝나면 미리보기에서 데모를 직접 실행해 보세요. 설명이 필요한 부분은 에디터에서 고칠 수 있습니다.

[스킬 사용 예시 GIF](docs/readme/skill.gif)는 구성안을 검토하는 대화를 짧게 재구성한 그림입니다. 세부 절차는 [제작 가이드](skills/productshow/playbook.md)에 나와 있습니다.

**모바일 화면으로 만들기.** 제품의 모바일 화면을 보여 주려면 `/productshow` 에 "모바일 화면으로 만들어 줘"라고 함께 말합니다. 직접 만들 때는 `node engine/init.mjs`에 `--device="Pixel 7"`을 붙입니다. 이미 만든 폴더라면 `showcase.json`의 `browser`에 `"device": "Pixel 7"`을 적고 둘러보기부터 다시 합니다. 그러면 둘러보기·로그인·촬영을 모두 그 휴대폰처럼 화면 폭 390×844, 터치, 모바일 브라우저로 합니다. 완성된 세로 화면은 페이지 가운데에 휴대폰 폭으로 놓이고, 제목과 조작 줄까지 화면 높이 안에 들어옵니다. PC 화면과 모바일 화면을 둘 다 보여 주려면 작업 폴더를 따로 만듭니다. 자세한 설정은 [쇼케이스 설정](skills/productshow/reference.md)에 있습니다.

**폴더를 넘겨도 나가지 않는 설정.** 제품 주소, 시험용 이름을 바꾸는 규칙(`mask`), 금지어(`sensitive`)에는 실제 이름이 그대로 적히므로 `showcase.json`이 아니라 작업 폴더의 `.work/private.json`에 둡니다. `showcase.json`에 적어도 도구가 다음에 읽을 때 그쪽으로 옮깁니다. 그래서 쇼케이스 폴더를 다른 사람에게 넘기거나 저장소에 올려도 이 값들은 따라가지 않습니다. 넘겨받은 사람은 주소 없이도 엮기·문구 수정·점검을 할 수 있고, 다시 찍을 때만 주소를 적습니다.

> 로그인이 필요한 제품은 테스트 계정으로 촬영하세요. 계정 정보는 데모 작업 디렉터리의 `.env`에만 저장하고 대화창에 입력하지 마세요. SSO나 2단계 인증을 쓴다면 `productshow_session`으로 연 창에서 직접 로그인합니다. 저장·삭제·승인처럼 실제 데이터를 바꾸는 작업은 촬영에서 제외하세요.

## 에디터

![Noolor 에디터의 단계 목록과 미리보기, 설정 패널에서 말풍선 문구와 방향을 바꾸고 핀을 옮기는 모습](docs/readme/editor.gif)

왼쪽에서 단계를 선택하면 가운데에 해당 장면이 열립니다. 오른쪽에서 문구와 위치를 바꾸면서 결과를 바로 확인할 수 있습니다.

[Parcel Desk 예제](#예제-실행)의 **3단계**를 선택하세요. 배송이 늦어진 이유를 알려 주는 장면입니다.

1. 오른쪽 **말풍선 문구**에 아래 두 줄을 입력합니다.

   ```text
   배송이 늦어진 이유를
   주문별로 확인하세요.
   ```

2. **말풍선이 붙는 쪽**을 **아래**로 바꿉니다. 이 장면에서는 왼쪽에 말풍선을 놓으면 지연 사유가 가려집니다. 글씨가 작으면 **확대**에서 **보통**이나 **크게**를 선택하세요.
3. **저장했습니다**가 뜨면 **미리보기 새 창으로**를 누릅니다. 이전 단계부터 다시 진행하면서 말풍선과 지연 사유가 함께 보이는지 확인하세요.

핀이 엉뚱한 곳을 가리키면 **가리킬 요소**에서 대상을 다시 고릅니다. 위치를 직접 지정하려면 **화면을 눌러 핀 옮기기**를 선택하고 가운데 화면을 클릭하세요. **자동 위치로**를 누르면 원래 위치로 돌아갑니다.

**보여 주는 방식과 색.** 오른쪽 아래 **보여 주는 방식**에서 배치(원래 방식·리모컨·무대·이야기)와 설명 방식(말풍선·한 줄·미니), 제어기 자리(화면 위·화면 아래)를 고르면 가운데 미리보기가 바로 바뀝니다. **색 배합**에서 여덟 가지 가운데 하나를 고르고, 필요하면 섹션 배경·제목 글자·포인트·판 색을 하나씩 덮어쓰세요. 버튼 글자와 그림자는 비워 두면 자동으로 맞춥니다. 머리글의 **PC·모바일**로 미리보기 폭을, **클래식·새 화면**으로 편집 화면 모양을 바꿀 수 있습니다. 두 화면은 기능이 같고, 새 화면은 단계 목록에 작은 그림을 붙이고 오른쪽을 **내용·디자인** 탭으로 나눕니다. 고친 것은 모두 되돌리기(Ctrl+Z)와 다시 실행(Ctrl+Shift+Z)으로 오갈 수 있습니다.

단계별 문구와 위치는 `showcase.json`에 자동으로 저장됩니다. 챕터 제목이나 마무리 문구를 바꿨다면 **챕터 문구 저장**을 누르세요. 에디터에서 단계 순서와 강조색도 바꿀 수 있습니다. 제품 화면 자체가 바뀌었다면 해당 구간만 다시 촬영하세요.

## 공개 전 점검

저장소에서 다음 명령을 실행합니다. 점검이 미리보기를 스스로 띄우므로 따로 켜 둘 필요는 없습니다. 직접 만든 데모는 `.work/lesson` 대신 해당 데모의 경로를 지정하세요.

```sh
node engine/check.mjs .work/lesson
```

| 명령 | 검사 내용 |
| --- | --- |
| `check.mjs` | 브라우저와 화면 크기를 바꿔 가며 이미지가 빠졌는지, 말풍선이 설명 대상을 가리거나 화면 밖으로 나가는지 확인합니다. `--timeline`을 붙이면 진행 표시줄의 각 단계도 클릭합니다. 아래의 모바일 **다음** 버튼 검사도 함께 합니다. |
| `pinscan.mjs` | 핀 밑 살피기. 단계마다 핀이 놓인 자리의 그림을 읽어 핀이 글자나 아이콘 위에 얹혔는지 봅니다. `check.mjs`는 핀이 가리키는 요소의 글자만 보지만, 이 검사는 그 옆의 다른 글자까지 잡습니다. `--fix`를 붙이면 걸린 핀을 요소 바깥 빈자리로 옮기고 다시 엮습니다(누를 곳 단계와 직접 옮긴 핀은 그대로 둡니다). 대화에서는 `productshow_check`에 `pins: true`를 지정합니다. |
| `check-next.mjs` | 모바일 **다음** 버튼 검사만 따로 합니다. Pixel 7과 iPhone 14의 화면과 터치 동작을 모사한 브라우저에서 **다음**을 누를 때마다 장면이 바뀌는지 확인합니다. 데모가 미끄러져 들어오는 페이지에서는 움직임이 끝난 뒤 누르고, 계속 움직이면 ‘움직임이 멈추지 않음’으로 알려 줍니다. |

`check.mjs`는 Chromium의 데스크톱·태블릿·휴대폰, Firefox의 데스크톱, WebKit의 데스크톱·iPhone 환경에서 실행됩니다. 빠른 점검(`--quick`)은 모바일 **다음** 버튼 검사를 건너뛰고, 보고서에 건너뛰었다고 적습니다.

보고서에 문제가 0건으로 나와도 **확인하지 않은 것** 항목을 읽어 보세요. 정지 화면 속 글자는 `productshow_check`에 `ocr: true`를 지정해 추가로 검사할 수 있습니다. 동영상 중간에 잠깐 노출되는 계정 정보, 회사명, 내부 주소는 직접 확인해야 합니다.

## 사이트에 넣기

예를 들어 제품 소개 페이지의 ‘제품 살펴보기’ 아래에 데모를 넣으려면 다음과 같이 요청합니다. 경로와 페이지 이름은 사이트 구조에 맞게 바꾸세요.

```text
../my-site/public/index.html에서 ‘제품 살펴보기’ 제목 아래에 데모를 넣어 줘.
주제별로 탭을 만들고, 각 탭에서 다음 단계로 넘어가는지 확인해 줘.
```

<details>
<summary>HTML에 직접 삽입하거나 React·Vue에서 사용하기</summary>

`../my-site/public/index.html`에서 데모를 표시할 위치에 다음 주석을 한 번 넣습니다.

```html
<!-- productshow -->
```

저장소에서 아래 명령을 실행하면 주석이 있던 자리에 데모가 들어갑니다. `--page`에는 `--site`를 기준으로 한 상대 경로를 씁니다.

```sh
node engine/embed.mjs .work/lesson --site=../my-site/public --page=index.html --marker="<!-- productshow -->" --all
```

배송 지연 데모만 넣으려면 `--all`을 `--flow=delay`로 바꾸세요. 사이트의 스타일과 충돌하면 `--mode=iframe`을 추가합니다. React나 Vue에서는 `--page`와 `--marker`를 빼고 실행한 뒤 출력된 코드를 해당 페이지에 적용합니다.

</details>

`productshow_embed`는 재생기와 선택한 주제에 필요한 파일만 사이트의 공개 디렉터리에 복사합니다. `.env`, 로그인 정보, `showcase.json`, 촬영 기록은 작업 디렉터리에 남습니다. 배포 전에는 데스크톱과 휴대폰에서 실제 페이지를 열고 데모가 끝까지 재생되는지 확인하세요.

## 문제 해결

| 증상 | 해결 방법 |
| --- | --- |
| Claude Code에서 플러그인은 켜져 있는데 MCP 상태가 `Not checked`로 나옵니다. | 작업할 프로젝트에서 Claude Code를 열고 폴더 신뢰 설정을 확인한 뒤 `claude mcp list`를 다시 실행하세요. |
| Codex에서 스킬은 보이는데 MCP 도구를 쓸 수 없습니다. | `codex mcp list`에서 서버의 실행 경로를 확인하세요. 예전 저장소 경로가 남아 있다면 [기존 설치 설정](codex/README.md)을 확인한 뒤 Codex를 다시 여세요. |
| 데모에 정지 화면만 나옵니다. | `productshow_doctor`로 FFmpeg 설치 여부를 확인하세요. FFmpeg를 설치한 뒤 화면 전환 구간을 다시 촬영합니다. |
| 미리보기가 열리지 않습니다. | 기본 포트 `4310`이 사용 중이면 다른 포트가 배정됩니다. 터미널에 표시된 주소를 여세요. 실습이 끝나면 해당 터미널에서 `Ctrl+C`를 눌러 종료합니다. |

<details>
<summary>MCP 도구 16개와 역할</summary>

| 단계 | 도구 | 결과 |
| --- | --- | --- |
| 한 번에 | `productshow_auto` | 주소와 계정만으로 장면 고르기·문구·촬영·검토·점검까지 마친 완성본과 남은 문제 목록 |
| 준비 | `productshow_playbook` · `productshow_reference` · `productshow_doctor` | 제작 절차, 설정 형식, 실행 환경 확인 |
| 탐색 | `productshow_init` · `productshow_session` · `productshow_explore` · `productshow_scenes` | 작업 폴더, 로그인 세션, 메뉴와 화면별 요소, 데모에 넣을 장면과 이야기 |
| 제작 | `productshow_draft` · `productshow_capture` · `productshow_theme` · `productshow_build` | 문구만 채우면 되는 초안, 화면·영상과 요소 위치, 색상, 재생 파일 |
| 검수 | `productshow_check` · `productshow_shots` | 자동 검사 보고서와 단계별 확인 이미지 |
| 편집·배치 | `productshow_editor` · `productshow_embed` | 미리보기와 에디터 주소, 사이트에 들어갈 파일과 코드 |

</details>

## 라이선스

이 저장소는 볼 수 있게 공개돼 있지만 오픈소스가 아닙니다. 모든 권리는 저작권자에게 있으며, 허락 없이 복사·수정·배포·상업 이용을 할 수 없습니다. 자세한 조건은 [LICENSE](LICENSE)에 있습니다.

[Codex 설정](codex/README.md) · [촬영 대상 찾기](docs/selectors.md) · [쇼케이스 설정](skills/productshow/reference.md) · [개발 참여](CONTRIBUTING.md)
