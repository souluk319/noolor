<div align="center">
  <img src="docs/readme/productshow.svg" alt="ProductShow" width="1000">
  <h3>제품 주소로 만드는 클릭형 데모</h3>
  <p><strong>Claude Code 플러그인 · Codex 스킬 · MCP 서버</strong></p>
  <p>제품 주소를 입력하고 보여 줄 장면을 고르세요.<br>ProductShow가 실제 화면을 촬영해 데모를 만듭니다. 에디터에서 설명을 다듬고 사이트에 넣으세요.</p>
  <p><a href="#설치"><strong>설치하기</strong></a> · <a href="#예제-실행">예제 실행</a> · <a href="#내-제품으로-만들기">첫 데모</a> · <a href="#에디터">에디터</a> · <a href="#사이트에-넣기">배포</a></p>
</div>

## ChainShield · 차단 사유 확인

![ChainShield에서 방화벽을 열고 최근 정책 위반 카드를 눌러 목록을 본 뒤 첫 패키지의 판정 근거와 차단 여부를 확인하는 모습](docs/readme/chainshield.gif)

방문자가 **방화벽 → 최근 정책 위반**을 누르면 해당 목록이 열립니다. 첫 행의 판정 근거와 기본 처리 방식이 보이도록 화면이 확대됩니다.

## Clavis · 위험 노드 찾기

![Clavis 관제 대시보드에서 위험 노드 수를 보고 토폴로지를 열어 빨간색으로 표시된 DB 그룹을 확인하는 모습](docs/readme/clavis.gif)

관제 대시보드에서 위험 노드 수를 확인한 뒤 **토폴로지**를 엽니다. 말풍선을 따라가면 어느 그룹부터 점검해야 할지 알 수 있습니다.

두 GIF는 실제 쇼케이스를 네 단계씩 줄여 재생한 예시입니다. 사이트에서는 방문자가 원하는 속도로 **핀**이나 **다음**을 누르고 이전 단계로 돌아갈 수 있습니다. 저장된 화면과 전환 영상을 재생하므로 방문자에게 제품 계정을 발급할 필요가 없고 원본 데이터도 바뀌지 않습니다.

## 설치

Claude Code는 **플러그인**으로, Codex는 설치 스크립트로 스킬과 MCP 서버를 함께 연결합니다. **스킬**은 에이전트에게 어떤 장면을 고르고 언제 사용자에게 구성안을 보여 줄지 안내합니다. **MCP 서버**는 촬영, 조립, 편집, 점검에 쓰는 도구 13개를 제공합니다.

### 1. ProductShow 내려받기

저장소에 접근할 수 있는 계정으로 내려받습니다. 이미 파일을 받았다면 `package.json`이 있는 폴더에서 시작하세요. 설치 후에도 이 폴더를 같은 위치에 두세요.

```sh
git clone https://github.com/souluk319/productshow.git
cd productshow
```

**에이전트에 설치를 맡기려면** 이 폴더에서 Claude Code나 Codex를 열고 아래 문장을 입력하세요. 연결이 끝나면 에이전트를 다시 열고 [예제 실행](#예제-실행)으로 이동합니다.

```text
이 폴더의 AGENTS.md를 읽고 ProductShow 스킬과 MCP 서버를 연결해 줘.
설정이 바뀌는 위치를 먼저 알려 주고, 설치가 끝나면 productshow_doctor로 확인해 줘.
```

### 2. 촬영 도구 설치

[Node.js](https://nodejs.org/) 18 이상과 npm이 필요합니다. 화면 전환을 영상으로 담으려면 [FFmpeg](https://ffmpeg.org/download.html)도 설치하세요. 아래 명령은 ProductShow 폴더에서 실행합니다.

```sh
node --version
npm install
npx playwright install chromium firefox webkit
node engine/doctor.mjs
```

`doctor`가 Node.js, Playwright, 브라우저 세 종류와 FFmpeg를 확인합니다. Chromium은 촬영에, Firefox와 WebKit은 브라우저 간 점검에 씁니다. FFmpeg가 없으면 정지 화면만 촬영됩니다.

### 3. 사용할 에이전트 연결

#### Claude Code

```sh
claude plugin marketplace add ./
claude plugin install productshow@cywell-tools
claude plugin list
claude mcp list
```

첫 명령의 `./`는 현재 제품 폴더를 가리킵니다. 플러그인 목록에서 `productshow@cywell-tools`가 **enabled**, MCP 목록에서 `plugin:productshow:productshow`가 **Connected**인지 확인합니다. Claude Code를 다시 열고 `/productshow`를 입력합니다. 스킬이 플러그인 이름과 함께 표시되면 `/productshow:productshow`를 선택하세요.

#### Codex

```sh
node codex/install.mjs --user
codex mcp list
```

`--user`는 스킬을 `~/.agents/skills/productshow/`에 복사하고 서버 설정을 `~/.codex/config.toml`에 등록합니다. 목록에 `productshow`가 **enabled**로 표시되면 Codex를 다시 열고 `$productshow`를 입력합니다.

<details>
<summary><strong>Codex에서 한 프로젝트에만 연결하기</strong></summary>

`--user` 대신 사용할 프로젝트의 경로를 지정합니다. 아래 경로는 실제 사이트 저장소로 바꾸세요.

```sh
node codex/install.mjs --project="../my-site"
```

대상 폴더의 `.agents/skills/`와 `.codex/config.toml`에 등록됩니다. Codex에서 해당 프로젝트를 열어 확인하세요. 프로젝트 설정은 신뢰하는 폴더에서만 적용됩니다. [Codex 설정과 확인 방법](codex/README.md)

</details>

<details>
<summary><strong>다른 MCP 클라이언트에 직접 등록하기</strong></summary>

클라이언트의 기존 `mcpServers` 안에 `productshow` 항목을 추가합니다. `args`에는 설치한 서버 파일의 절대 경로를 넣으세요.

```json
{
  "mcpServers": {
    "productshow": {
      "command": "node",
      "args": ["C:/tools/productshow/mcp/server.mjs"]
    }
  }
}
```

스킬 폴더를 지원하면 [skills/productshow](skills/productshow) 전체를 복사합니다. 지원하지 않으면 에이전트에게 `productshow_playbook`과 `productshow_reference`를 먼저 읽도록 요청하세요. Claude Code와 Codex에서 설치를 확인했습니다.

</details>

**연결 확인**　새 대화에서 아래 문장으로 도구가 실제로 응답하는지 확인합니다.

```text
productshow_doctor를 실행해 줘. 촬영과 브라우저 점검에 빠진 항목만 알려 줘.
```

## 예제 실행

제품 주소나 로그인 없이 배송 관리 예제 **Parcel Desk**를 열어 봅니다. 원본을 보존하도록 새 폴더에 한 번만 복사합니다.

```sh
node -e "require('node:fs').cpSync('examples/sample-showcase', '.work/lesson', {recursive:true, force:false, errorOnExist:true})"
node engine/serve.mjs .work/lesson
```

터미널에 **미리보기**와 **에디터** 주소가 표시됩니다. 기본 포트는 `4310`이고, 사용 중이면 빈 포트를 찾습니다. 터미널을 열어 둔 채 표시된 주소로 접속하세요.

| 터미널에 표시된 주소 | 따라 해 볼 작업 |
| --- | --- |
| 미리보기 `/` | **지연 주문 → 지연 주문 눌러 보기 → 다음 → 지연 중** 순으로 눌러 늦은 주문만 남는지 확인합니다. |
| 에디터 `/__editor` | 왼쪽에서 **3단계**를 고르고, 오른쪽 문구를 바꾼 뒤 **저장했습니다**가 뜨면 미리보기를 새로 고칩니다. |

[예제 재생 장면 보기](docs/readme/showcase.gif) · [편집 방법으로 이동](#에디터)

## 내 제품으로 만들기

테스트 환경 주소와 **누가 무엇을 확인해야 하는지**를 함께 적어 주세요. 아래 주소는 예시입니다. 사용 중인 에이전트에 맞는 한 줄만 대화창에 입력합니다.

**Claude Code**

```text
/productshow https://demo.example.com 보안 담당자가 패키지 차단 이유를 찾는 데모를 만들어 줘. 테스트 환경이고 제품 소개 페이지에 넣을 거야. 촬영 전에 구성안을 보여 줘.
```

**Codex**

```text
$productshow https://demo.example.com 운영자가 위험 노드를 찾아 연결 상태를 확인하는 데모를 만들어 줘. 테스트 환경이고 관제 기능 소개에 쓸 거야. 촬영 전에 구성안을 보여 줘.
```

1. **제품 둘러보기**　에이전트가 메뉴와 화면을 읽고, 방문자가 따라갈 경로와 각 단계에서 볼 결과를 정리합니다.
2. **구성안 확인**　예를 들어 “방화벽에서 정책 위반 목록을 열고, 첫 패키지가 차단된 이유까지만 보여 줘”라고 범위를 정합니다. 구성을 확인한 뒤 촬영을 시작합니다.
3. **촬영과 조립**　에이전트가 정지 화면, 전환 영상, 클릭 대상의 위치를 기록합니다. 제품 색과 화면에 맞춰 핀과 말풍선을 배치하고 여러 브라우저에서 점검합니다.
4. **초안 확인**　미리보기에서 처음부터 끝까지 눌러 봅니다. “3단계에서 판정 근거가 보이게 말풍선을 아래로 옮겨 줘”처럼 요청하거나 에디터에서 직접 수정합니다. 초안을 승인한 뒤 사이트에 넣습니다.

[스킬 호출부터 초안까지의 대화 흐름을 줄여 그린 예시](docs/readme/skill.gif) · [제작 절차서](skills/productshow/playbook.md)

> **로그인이 필요한 제품**은 테스트 계정을 사용하세요. 계정 값은 채팅에 입력하지 않고 쇼케이스 폴더의 `.env`에만 둡니다. SSO나 2단계 인증은 `productshow_session`으로 열린 창에서 직접 로그인합니다. 테스트 환경에서 읽기 전용으로 진행하고, 저장·삭제·승인처럼 데이터를 바꾸는 동작은 촬영에서 제외하세요.

## 에디터

![ProductShow 에디터에서 왼쪽의 단계를 선택하고 오른쪽에서 말풍선 문구와 방향을 바꾸고 중앙 미리보기에서 핀을 옮기는 모습](docs/readme/editor.gif)

왼쪽은 **단계 목록**, 가운데는 **방문자에게 보이는 화면**, 오른쪽은 **선택한 단계의 설정**입니다. 예제의 세 번째 말풍선을 다듬어 보세요.

1. **문구**　왼쪽에서 3단계를 고르고 **말풍선 문구**에 아래 두 줄을 입력합니다.

   ```text
   배송이 늦어진 이유를
   주문별로 확인하세요.
   ```

2. **배치**　**말풍선이 붙는 쪽 → 아래**를 선택합니다. 예제에서는 왼쪽에 두면 배송 지연 사유를 가립니다. 작은 글자가 읽히지 않으면 **확대**를 조절합니다.
3. **핀**　**가리킬 요소**에서 대상을 고릅니다. 위치를 더 조정할 때는 **화면을 눌러 핀 옮기기**를 누르고 가운데 화면에서 원하는 곳을 클릭합니다. **자동 위치로**를 누르면 원래 위치 계산을 다시 사용합니다.
4. **확인**　**저장했습니다**가 표시되면 **미리보기 새 창으로**를 열어 앞뒤 단계까지 확인합니다. 단계 문구와 위치는 `showcase.json`에 자동 저장됩니다. 챕터 제목과 마무리 문구는 **챕터 문구 저장**을 누릅니다.

말풍선, 순서, 강조색은 에디터에서 바꿀 수 있습니다. 제품 화면 자체가 달라졌다면 에이전트에게 해당 구간만 다시 촬영해 달라고 요청하세요.

## 점검과 공개 준비

미리보기를 열어 둔 채 ProductShow 폴더의 새 터미널에서 실행합니다. 내 데모를 점검할 때는 `.work/lesson`을 해당 쇼케이스 폴더로 바꿉니다.

```sh
node engine/check.mjs .work/lesson
node engine/check-next.mjs .work/lesson
```

- **화면 배치**　Chromium 데스크톱·태블릿·휴대폰, Firefox 데스크톱, WebKit 데스크톱·iPhone 환경에서 빠진 화면, 말풍선 가림, 화면 밖으로 나간 요소를 찾습니다.
- **실제 이동**　두 번째 명령은 Pixel 7과 iPhone 14를 모사한 브라우저에서 **다음**을 누르고 실제로 단계가 바뀌었는지 검사합니다. 진행 표시줄도 점검하려면 첫 번째 명령 끝에 `--timeline`을 붙이세요.
- **공개 범위**　보고서의 **확인하지 않은 것**을 읽습니다. 정지 화면의 글자는 `productshow_check`의 `ocr: true`로 추가 검사할 수 있습니다. 영상 중간 프레임과 회사명, 계정, 내부 주소, 테스트 표시는 직접 확인하세요.

## 사이트에 넣기

초안이 준비되면 사이트의 **공개 폴더**, **대상 페이지**, **들어갈 위치**를 알려 주세요.

```text
방금 확인한 데모를 ../my-site/public의 index.html에 넣어 줘.
‘제품 살펴보기’ 제목 아래에 모든 주제를 탭으로 보여 줘.
넣은 뒤 첫 단계부터 다음 화면까지 눌러 보고 결과를 알려 줘.
```

<details>
<summary><strong>HTML에 직접 넣기 · React와 Vue에서 쓰기</strong></summary>

기존 `../my-site/public/index.html`에서 데모를 넣을 자리에 이 표시를 한 번 넣습니다.

```html
<!-- productshow -->
```

ProductShow 폴더에서 다음 명령을 실행합니다. `--page`는 `--site` 기준의 상대 경로입니다.

```sh
node engine/embed.mjs .work/lesson --site=../my-site/public --page=index.html --marker="<!-- productshow -->" --all
```

한 주제만 넣으려면 `--all` 대신 `--flow=delay`를 사용합니다. 사이트의 스타일과 충돌하면 `--mode=iframe`을 추가합니다. React·Vue에서는 `--page`와 `--marker`를 빼고 실행한 뒤 출력된 코드를 해당 페이지에 맞게 연결합니다.

</details>

`productshow_embed`를 쓰면 공개 폴더에는 재생기와 선택한 주제에 쓰이는 화면·영상·재생 파일이 복사됩니다. `.env`, 로그인 상태, `showcase.json`, 촬영 기록은 작업 폴더에 남습니다. 사이트를 배포하기 전에 실제 페이지에서 모바일과 데스크톱 동작을 확인하세요.

## 문제가 생겼을 때

| 증상 | 확인할 곳 |
| --- | --- |
| Claude Code에서 플러그인은 켜졌는데 `Not checked`가 표시됩니다. | 해당 폴더에서 Claude Code를 열고 폴더 신뢰 안내를 확인하세요. 이후 `claude mcp list`로 다시 확인합니다. |
| Codex에서 스킬이나 도구가 보이지 않습니다. | 설치 범위와 현재 프로젝트를 확인하고 새 대화를 엽니다. 폴더를 옮겼다면 `config.toml`의 기존 서버 경로를 점검하세요. 설치 스크립트는 이미 있는 서버 설정을 덮어쓰지 않습니다. |
| 초안에서 움직임이 빠집니다. | `node engine/doctor.mjs`로 FFmpeg를 확인합니다. 설치 후 화면 전환이 있는 구간을 다시 촬영합니다. |
| 미리보기 주소가 예시와 다릅니다. | `serve.mjs`가 출력한 포트로 접속하세요. 종료할 때는 그 터미널에서 `Ctrl+C`를 누릅니다. |

<details>
<summary><strong>MCP 도구 13개와 역할</strong></summary>

| 단계 | 도구 | 결과 |
| --- | --- | --- |
| 준비 | `productshow_playbook` · `productshow_reference` · `productshow_doctor` | 제작 절차, 설정 형식, 실행 환경 확인 |
| 탐색 | `productshow_init` · `productshow_session` · `productshow_explore` | 작업 폴더, 로그인 세션, 메뉴와 화면별 요소 |
| 제작 | `productshow_capture` · `productshow_theme` · `productshow_build` | 화면·영상과 요소 위치, 색상, 재생 파일 |
| 검수 | `productshow_check` · `productshow_shots` | 자동 검사 보고서와 단계별 확인 이미지 |
| 편집·배치 | `productshow_editor` · `productshow_embed` | 미리보기와 에디터 주소, 사이트에 들어갈 파일과 코드 |

</details>

[설치 안내서](GUIDE.html) · [에이전트 연결](AGENTS.md) · [Codex 설정](codex/README.md) · [촬영 대상 찾기](docs/selectors.md) · [쇼케이스 설정](skills/productshow/reference.md) · [개발 참여](CONTRIBUTING.md)
