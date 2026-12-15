<div align="center">

<img src="skills/productshow/assets/icon-large.png" alt="productshow 아이콘" width="104">

# productshow

### 제품 주소 하나로, 눌러 보는 제품 데모를.

실제 제품 화면 위에 말풍선이 붙고, 따라 누르면 다음 화면으로 넘어갑니다.<br>
스킬을 한 번 부르고 묻는 말에 답하면, AI 에이전트가 찍고 엮고 점검해서 에디터까지 띄워 줍니다.

**Claude Code 플러그인** · **MCP 서버** · **스킬** · **에디터**

<br>

<img src="docs/readme/showcase.gif" alt="소개 페이지에 들어간 쇼케이스를 누르는 모습: 말풍선의 '다음'을 누르면 화면이 넘어간다" width="880">

<sub>견본 제품(Parcel Desk)의 소개 페이지에 넣은 쇼케이스입니다. 이 저장소의 <code>examples/sample-site</code> 를 그대로 찍었습니다.</sub>

<br><br>

[이렇게 씁니다](#이렇게-씁니다) · [에디터](#초안이-나오면-에디터가-열립니다) · [시작하기](#시작하기) · [어떻게 돌아가나](#어떻게-돌아가나) · [에이전트에 연결하기](#에이전트에-연결하기) · [문서](#문서)

</div>

<br>

## 이렇게 씁니다

플러그인 하나를 깔면 스킬과 MCP 서버가 같이 들어옵니다. 그다음은 `/productshow` 뒤에 제품 주소를 적는 것이 전부입니다. 에이전트가 단계마다 멈춰서 묻고, 사람은 답만 합니다.

<div align="center">
<img src="docs/readme/skill.gif" alt="스킬을 부르고 묻는 말에 답하면 에이전트가 둘러보기, 찍기, 엮기, 점검을 하고 에디터 주소를 알려 주는 흐름" width="880">

<sub>대화의 흐름을 줄여서 그린 그림입니다. 실제 화면은 쓰는 에이전트에 따라 다르게 보입니다.</sub>
</div>

<br>

| 사람이 하는 일 | 그사이 에이전트가 하는 일 |
| --- | --- |
| **1. 주소를 준다** · 연습용 환경인지, 누가 보는지, 어디에 넣을지 답합니다 | 제품에 들어가 메뉴와 화면을 읽고 구성안을 글로 가져옵니다 |
| **2. 구성안을 확인한다** · "이대로 찍어"라고 답합니다 | 화면을 찍고, 말풍선을 붙이고, 제품 색을 입히고, 6가지 브라우저 환경에서 점검합니다 |
| **3. 초안을 다듬는다** · 에디터에서 손으로 고치거나 말로 시킵니다 | 좋다고 하면 내 페이지에 섹션으로 넣습니다 |

설정 파일을 쓰거나 명령어를 외울 일이 없습니다. 좌표를 맞출 일도 없습니다.

## 초안이 나오면 에디터가 열립니다

점검까지 끝나면 에이전트가 미리보기와 에디터 주소를 띄워 줍니다. 브라우저에서 열어 문구, 말풍선 방향, 핀 자리, 색을 손으로 고칩니다. 고친 것은 바로 저장되고, 다시 찍거나 다시 엮어도 남습니다.

<div align="center">
<img src="docs/readme/editor.gif" alt="에디터에서 단계를 고르고 말풍선 문구를 고친 뒤 말풍선 방향을 바꾸고 핀을 옮기는 모습" width="880">

<sub>견본 쇼케이스를 에디터로 연 화면입니다. 왼쪽에서 단계를 고르고 오른쪽에서 고칩니다.</sub>
</div>

<br>

## 왜 productshow 인가

제품 소개 페이지의 "직접 눌러 보세요" 자리는 만들기 번거롭습니다. 화면을 하나씩 찍고, 말풍선 위치를 맞추고, 문구를 쓰고, 브라우저마다 깨지는지 확인해야 합니다. 제품이 바뀌면 처음부터 다시 합니다.

productshow 는 이 일을 에이전트에게 맡깁니다. 사람은 **제품 주소를 주고, 구성안을 확인하고, 초안을 다듬는** 세 가지만 합니다.

| | 손으로 만들 때 | productshow |
| --- | --- | --- |
| 화면 찍기 | 한 장씩 캡처하고 해상도를 맞춘다 | 에이전트가 제품을 둘러보고 정한 순서대로 찍는다 |
| 말풍선 위치 | 좌표를 눈으로 맞춘다 | 찍을 때 요소 위치를 같이 기록해 자동으로 붙인다 |
| 민감 정보 | 사람이 한 장씩 확인한다 | 이메일·내부 주소·키·서버 이름을 찾아 가리고 찍는다 |
| 점검 | 브라우저를 바꿔 가며 눌러 본다 | 6가지 브라우저 환경에서 모든 단계를 열어 본다 |
| 고치기 | 다시 찍거나 코드를 고친다 | 에디터에서 문구·핀·색을 손으로 고친다 |
| 제품이 바뀌면 | 처음부터 다시 | 같은 설정으로 다시 찍는다 |

## 시작하기

에이전트(Claude Code, Codex)를 열고 이 폴더의 경로와 함께 한마디만 합니다.

```
이거 연동해 줘: <이 폴더 경로>
```

에이전트가 [`AGENTS.md`](AGENTS.md) 를 읽고 설치와 연결을 끝냅니다. 그다음 제품 주소를 줍니다.

```
/productshow https://staging.우리제품.com  소개 페이지의 '직접 눌러 보세요' 자리에 넣어 줘
```

> 처음이라면 [`GUIDE.html`](GUIDE.html) 을 더블클릭해 여세요. 설치부터 첫 쇼케이스까지 그림과 함께 순서대로 적혀 있습니다.

직접 설치하려면 Node.js 18 이상이 필요합니다.

```
git clone https://github.com/souluk319/productshow.git
cd productshow
npm install
npx playwright install chromium firefox webkit
node engine/doctor.mjs        # 준비됐는지 알려 줍니다
```

화면이 넘어가는 영상을 만들려면 `ffmpeg` 가 깔려 있어야 합니다.

## 어떻게 돌아가나

제품 주소가 들어가면 쇼케이스 섹션이 나옵니다. 그 사이를 에이전트가 진행하고, 사람은 두 번 확인합니다.

```mermaid
flowchart LR
    A([제품 주소]) --> B[둘러보기]
    B --> C{{구성안 확인<br>사람}}
    C --> D[찍기]
    D --> E[엮기]
    E --> F[제품 색 입히기]
    F --> G[점검]
    G --> H{{초안 다듬기<br>사람}}
    H --> I([페이지에 넣기])
```

이 흐름을 두 부분이 짝으로 움직여 만듭니다.

| 부분 | 무엇인가 | 하는 일 |
| --- | --- | --- |
| **스킬** | 에이전트가 읽는 절차서 ([`skills/productshow/`](skills/productshow/)) | 무엇을 어떤 순서로 할지, 어디서 사람에게 확인받을지 정합니다 |
| **MCP 서버** | 에이전트가 부르는 도구 13개 ([`mcp/server.mjs`](mcp/server.mjs)) | 둘러보기·찍기·엮기·색·점검·에디터·페이지에 넣기를 실제로 실행합니다 |

스킬만 있으면 순서는 알지만 손이 없고, MCP 서버만 있으면 손은 있지만 순서를 모릅니다. **둘 다 연결합니다.**

## 할 수 있는 것

**제품을 스스로 둘러봅니다.** 메뉴를 읽고 화면마다 무엇이 있는지 적은 뒤, "어떤 주제를 몇 챕터로, 어떤 화면을 어떤 순서로 보여 줄지" 구성안을 글로 가져옵니다. 찍기는 사람이 구성안을 확인한 뒤에 시작합니다.

**정지 화면과 전환 영상을 같이 찍습니다.** 화면이 넘어가는 순간은 짧은 영상으로, 설명하는 순간은 정지 화면으로 찍습니다. 요소 위치를 같이 기록해 말풍선이 정확한 자리에 붙습니다.

**제품 색을 입힙니다.** 제품 화면에서 고유 색을 뽑아 말풍선과 버튼에 씁니다. 색은 설정 한 곳에서 바꿉니다.

**6가지 환경에서 점검합니다.** 브라우저와 화면 크기를 바꿔 가며 모든 단계를 열어 보고, 깨진 그림·화면 밖으로 나간 말풍선·글자를 가린 핀을 찾습니다.

**에디터로 다듬습니다.** 문구, 핀 위치, 색을 브라우저에서 손으로 고칩니다. 고친 것은 설정에 저장되어 다시 엮어도 남습니다.

**내 페이지에 넣습니다.** 재생에 필요한 파일만 복사하고 섹션을 끼웁니다. 재생기는 의존성도 빌드도 없는 파일 두 개입니다.

**로그인이 있는 제품도 됩니다.**

- **테스트 계정**: 쇼케이스 폴더의 `.env` 에 계정을 두면 도구가 로그인합니다. 값은 어디에도 적지 않습니다. 스테이징·데모 환경에 씁니다
- **로그인 이어받기**: 창을 띄우고 사람이 직접 로그인하면 그 상태만 받아 둡니다. 비밀번호는 도구도 에이전트도 보지 않습니다. SSO·2단계 인증 제품과 운영 주소에 씁니다. 받은 상태(`작업 폴더/session.json`)는 남에게 주지 않습니다

## 지키는 것

실제 제품에 붙어서 일하는 도구라 선을 정해 두었습니다.

- **읽기만 합니다.** 로그인 뒤에는 조회 요청만 나가고, 저장·삭제·승인 같은 이름의 버튼은 사유를 적어야 눌립니다
- **가립니다.** 이메일, 내부 IP, 키·토큰, 서버 이름 꼴을 화면에서 찾아 알려 주고, 정한 규칙대로 바꿔서 찍습니다
- **지우지 않습니다.** 다시 찍으면 이전 것을 백업 폴더에 남깁니다
- **딸려 보내지 않습니다.** 페이지에 넣을 때 계정 파일·설정·작업 기록은 복사하지 않습니다
- **우회하지 않습니다.** 접속을 막는 화면이나 사람 확인 화면이 뜨면 멈춥니다

## 에이전트에 연결하기

아래에서 `<폴더>` 는 받은 `productshow` 폴더의 전체 경로입니다.

<details>
<summary><b>Claude Code</b> · 플러그인 하나로 스킬과 MCP 서버가 같이 들어갑니다</summary>

<br>

```
claude plugin marketplace add <폴더>
claude plugin install productshow@cywell-tools
```

- 지금 프로젝트에서만 쓰려면 두 명령에 `--scope project` 를 붙입니다
- 설치 없이 한 번만 써 보려면 `claude --plugin-dir <폴더>`

확인:

```
claude plugin list     # productshow@cywell-tools … enabled
claude mcp list        # plugin:productshow:productshow … Connected
```

부르는 법:

```
/productshow https://staging.우리제품.com  소개 페이지의 '직접 눌러 보세요' 자리에 넣어 줘
```

플러그인을 쓰지 않고 따로 연결하려면:

```
claude mcp add productshow -- node <폴더>/mcp/server.mjs      # MCP 서버
```

그리고 `skills/productshow/` 폴더를 `~/.claude/skills/productshow/` 로 복사합니다(스킬).

</details>

<details>
<summary><b>Codex</b> · 한 줄로 스킬과 MCP 서버를 같이 넣습니다</summary>

<br>

```
node <폴더>/codex/install.mjs --user        # 내 계정 전체
node <폴더>/codex/install.mjs               # 지금 저장소에서만
```

이 스크립트가 하는 일은 두 가지입니다. 손으로 해도 됩니다.

1. **MCP 서버**: `~/.codex/config.toml` 에 아래를 넣습니다

   ```toml
   [mcp_servers.productshow]
   command = "node"
   args = ["<폴더>/mcp/server.mjs"]
   startup_timeout_sec = 20
   tool_timeout_sec = 900     # 찍기와 전체 점검은 몇 분 걸린다
   ```

2. **스킬**: `skills/productshow/` 폴더를 `~/.agents/skills/productshow/` 로 복사합니다

확인은 `codex mcp list`, 부르는 법은 `$productshow https://제품주소` 입니다.

알아 둘 것:

- 저장소 안의 `.codex/config.toml` 은 Codex 가 그 저장소를 믿는 곳으로 등록했을 때만 읽습니다. 안 읽히면 `--user` 로 넣습니다
- 찍기·엮기처럼 파일을 쓰는 도구는 Codex 가 승인을 묻습니다. 승인 창이 없는 `codex exec` 에서는 취소되므로 대화형 Codex 에서 씁니다
- 스킬 글이 바뀌면 `install.mjs` 를 다시 실행해 사본을 맞춥니다

</details>

<details>
<summary><b>그 밖의 MCP 에이전트</b> · Cursor, Claude Desktop, Gemini CLI 등</summary>

<br>

MCP 서버는 의존성 없는 stdio 서버라 MCP 를 지원하는 에이전트면 어디든 붙습니다. 그 에이전트의 MCP 설정에 아래를 넣습니다.

```json
{
  "mcpServers": {
    "productshow": {
      "command": "node",
      "args": ["<폴더>/mcp/server.mjs"]
    }
  }
}
```

스킬 폴더를 읽는 기능이 없는 에이전트라면 첫 마디에 이렇게 시킵니다. 서버가 절차서를 도구로 내주므로 스킬 파일 없이도 같은 순서로 일합니다.

```
productshow_playbook 도구로 절차서를 먼저 읽고, 그 순서대로 https://제품주소 의 쇼케이스를 만들어 줘
```

이 방식은 Claude Code 와 Codex 에서만 실제로 돌려 봤습니다. 다른 에이전트에서는 아직 확인하지 않았습니다.

</details>

## 도구

<details>
<summary><b>MCP 도구 13개</b></summary>

<br>

| 도구 | 하는 일 |
| --- | --- |
| `productshow_playbook` | 절차서를 돌려준다. 에이전트가 가장 먼저 부른다 |
| `productshow_reference` | 설정 파일(`showcase.json`) 쓰는 법을 돌려준다 |
| `productshow_doctor` | 이 컴퓨터에서 찍기·점검이 돌 수 있는지 확인한다 (Node, 브라우저, ffmpeg) |
| `productshow_init` | 쇼케이스 폴더를 새로 만든다 |
| `productshow_session` | 로그인 이어받기. 창을 띄워 사람이 직접 로그인하면 그 상태만 받아 둔다 |
| `productshow_explore` | 둘러보기. 메뉴를 읽고 화면마다 무엇이 있는지 적고 사진을 남긴다 |
| `productshow_capture` | 찍기. 정한 순서대로 정지 화면과 전환 영상을 찍고 요소 위치를 기록한다 |
| `productshow_theme` | 제품 화면에서 고유 색을 뽑아 쇼케이스 색으로 정한다 |
| `productshow_build` | 엮기. 설정과 요소 위치로 재생 파일을 만든다 |
| `productshow_check` | 점검. 6가지 브라우저 환경에서 모든 단계를 열어 본다. `pins: true` 는 핀이 글자를 가렸는지 그림에서 찾는다 |
| `productshow_shots` | 단계마다 사진을 찍어 에이전트가 직접 눈으로 본다 |
| `productshow_editor` | 미리보기와 에디터를 띄운다. 사람이 문구·핀·색을 손으로 고친다 |
| `productshow_embed` | 페이지에 넣기. 재생에 필요한 파일만 복사하고 섹션을 끼운다 |

</details>

<details>
<summary><b>명령줄로 직접 쓰기</b> · 에이전트 없이도 같은 도구를 씁니다</summary>

<br>

```
node engine/init.mjs <만들 폴더> --name=제품이름 --url=https://…
node engine/explore.mjs <쇼케이스 폴더>
node engine/capture.mjs <쇼케이스 폴더> [세트…]
node engine/build.mjs <쇼케이스 폴더>
node engine/check.mjs <쇼케이스 폴더> [--quick] [--timeline]
node engine/pinscan.mjs <쇼케이스 폴더>
node engine/serve.mjs <쇼케이스 폴더>           # 미리보기 / 와 에디터 /__editor (4310 부터 빈 포트, 뜬 주소를 알려 준다)
```

</details>

<details>
<summary><b>폴더 구조</b></summary>

<br>

```
skills/productshow/   스킬(SKILL.md), 절차서(playbook.md), showcase.json 쓰는 법(reference.md)
mcp/server.mjs        MCP 서버 (stdio, 의존성 없음)
engine/               도구들: init doctor session explore capture theme build check pinscan shots serve embed selftest
editor/               손으로 고치는 에디터 화면
player/               재생기 (player.js, player.css)
templates/            미리보기·액자용 페이지 틀
examples/             견본 제품(sample-app)과 그것으로 만든 견본 쇼케이스
codex/                Codex 연결 스크립트
.claude-plugin/       Claude Code 플러그인 정보
```

</details>

**스스로 시험하기.** 견본 제품으로 처음부터 끝까지, MCP 도구만 불러서 돌려 봅니다.

```
npm run selftest            # 전 과정
npm run selftest -- --full  # 점검을 6가지 브라우저 환경 전부에서
```

## 문서

| 누가 | 무엇을 | 어디서 |
| --- | --- | --- |
| 처음 쓰는 사람 | 설치부터 첫 쇼케이스까지 | [`GUIDE.html`](GUIDE.html) (내려받아 더블클릭) |
| 연동을 맡은 에이전트 | 설치·연결 절차 | [`AGENTS.md`](AGENTS.md) |
| 쇼케이스를 만드는 에이전트 | 일하는 순서와 판단 기준 | [`skills/productshow/playbook.md`](skills/productshow/playbook.md) |
| 설정을 고치는 사람·에이전트 | `showcase.json` 쓰는 법 | [`skills/productshow/reference.md`](skills/productshow/reference.md) |
| 이 저장소를 고치는 사람·에이전트 | 브랜치·이슈·공용 파일 규칙 | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

## 아직 안 되는 것

- 사람 이름·고객사 이름은 자동으로 찾지 못합니다. 설정에 적어 두어야 가립니다
- 그림 속 글자(사진·로고 안)는 읽지 못합니다
- 화면 구조가 특이한 제품은 에이전트가 화면을 한 번 더 읽어 선택자를 정해야 합니다
- Claude Code 와 Codex 밖의 에이전트에서는 아직 돌려 보지 않았습니다
