# productshow

제품 주소를 주면 **눌러 보는 쇼케이스 섹션**을 만들어 내 페이지에 넣는 도구다.
쇼케이스는 실제 제품 화면 위에 말풍선이 붙고, 말풍선을 따라 누르면 다음 화면으로 넘어가는 클릭형 데모다.

**처음 쓰는 사람은 `GUIDE.html` 을 더블클릭해 연다.** 설치부터 첫 쇼케이스까지 순서대로 적혀 있다.

쓰는 사람은 코드를 만지지 않는다. AI 에이전트(Claude Code, Codex 등)에게 제품 주소를 주면 에이전트가 만든다.

**가장 쉬운 방법**: 에이전트를 열고 `이거 연동해 줘: <이 폴더 경로>` 라고 하면 된다. 에이전트가 `AGENTS.md` 를 읽고 설치와 연결을 한다.

## 작동 구조

두 부분이 짝으로 움직인다.

| 부분 | 무엇인가 | 하는 일 |
| --- | --- | --- |
| **스킬** | 에이전트가 읽는 절차서 (`skills/productshow/`) | 무엇을 어떤 순서로 할지, 어디서 사람에게 확인받을지 정한다 |
| **MCP 서버** | 에이전트가 부르는 도구 13개 (`mcp/server.mjs`) | 둘러보기·찍기·엮기·색·점검·에디터·페이지에 넣기를 실제로 실행한다 |

흐름은 이렇다.

```
제품 주소 → 둘러보기 → 구성안(사람 확인) → 찍기 → 엮기 → 제품 색 → 점검 → 에디터(손보기) → 페이지에 넣기
```

스킬만 있으면 에이전트가 절차는 알지만 실행할 도구가 없고, MCP 서버만 있으면 도구는 있지만 순서를 모른다. **둘 다 연결한다.**

## 준비 (처음 한 번)

Node.js 18 이상이 필요하다.

```
git clone https://github.com/souluk319/productshow.git
cd productshow
npm install
npx playwright install chromium firefox webkit
```

화면이 넘어가는 영상을 만들려면 `ffmpeg` 가 깔려 있어야 한다. 준비됐는지는 `node engine/doctor.mjs` 가 알려 준다.

아래 연결법에서 `<폴더>` 는 방금 받은 `productshow` 폴더의 전체 경로다.

## 에이전트에 연결하기

### Claude Code

플러그인 하나로 스킬과 MCP 서버가 같이 들어간다.

```
claude plugin marketplace add <폴더>
claude plugin install productshow@cywell-tools
```

- 지금 프로젝트에서만 쓰려면 두 명령에 `--scope project` 를 붙인다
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

그리고 `skills/productshow/` 폴더를 `~/.claude/skills/productshow/` 로 복사한다(스킬).

### Codex

한 줄로 스킬과 MCP 서버를 같이 넣는다.

```
node <폴더>/codex/install.mjs --user        # 내 계정 전체
node <폴더>/codex/install.mjs               # 지금 저장소에서만
```

이 스크립트가 하는 일은 두 가지다. 손으로 해도 된다.

1. **MCP 서버**: `~/.codex/config.toml` 에 아래를 넣는다

   ```toml
   [mcp_servers.productshow]
   command = "node"
   args = ["<폴더>/mcp/server.mjs"]
   startup_timeout_sec = 20
   tool_timeout_sec = 900     # 찍기와 전체 점검은 몇 분 걸린다
   ```

2. **스킬**: `skills/productshow/` 폴더를 `~/.agents/skills/productshow/` 로 복사한다

확인은 `codex mcp list`, 부르는 법은 `$productshow https://제품주소` 다.

알아 둘 것:

- 저장소 안의 `.codex/config.toml` 은 Codex 가 그 저장소를 믿는 곳으로 등록했을 때만 읽는다. 안 읽히면 `--user` 로 넣는다
- 찍기·엮기처럼 파일을 쓰는 도구는 Codex 가 승인을 묻는다. 승인 창이 없는 `codex exec` 에서는 취소되므로 대화형 Codex 에서 쓴다
- 스킬 글이 바뀌면 `install.mjs` 를 다시 실행해 사본을 맞춘다

### 그 밖의 MCP 에이전트 (Cursor, Claude Desktop, Gemini CLI 등)

MCP 서버는 의존성 없는 stdio 서버라 MCP 를 지원하는 에이전트면 어디든 붙는다. 그 에이전트의 MCP 설정에 아래를 넣는다.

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

스킬 폴더를 읽는 기능이 없는 에이전트라면 첫 마디에 이렇게 시킨다. 서버가 절차서를 도구로 내주므로 스킬 파일 없이도 같은 순서로 일한다.

```
productshow_playbook 도구로 절차서를 먼저 읽고, 그 순서대로 https://제품주소 의 쇼케이스를 만들어 줘
```

이 방식은 Claude Code 와 Codex 에서만 실제로 돌려 봤다. 다른 에이전트에서는 아직 확인하지 않았다.

## MCP 도구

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

## 로그인이 있는 제품

두 가지 방법이 있다.

- **테스트 계정**: 쇼케이스 폴더의 `.env` 에 계정을 두면 도구가 로그인한다. 값은 어디에도 적지 않는다. 스테이징·데모 환경에 쓴다
- **로그인 이어받기**: `productshow_session` 이 창을 띄우고, 사람이 직접 로그인하면 그 상태만 받아 둔다. 비밀번호는 도구도 에이전트도 보지 않는다. SSO·2단계 인증 제품과 운영 주소에 쓴다. 받은 상태(`작업 폴더/session.json`)는 남에게 주지 않는다

## 지키는 것

- **읽기만 한다.** 로그인 뒤에는 조회 요청만 나가고, 저장·삭제·승인 같은 이름의 버튼은 사유를 적어야 눌린다
- **가린다.** 이메일, 내부 IP, 키·토큰, 서버 이름 꼴을 화면에서 찾아 알려 주고, 정한 규칙대로 바꿔서 찍는다. 사람 이름·고객사 이름은 꼴로 알 수 없으니 설정에 적어 둔다
- **지우지 않는다.** 다시 찍으면 이전 것을 백업 폴더에 남긴다
- **딸려 보내지 않는다.** 페이지에 넣을 때 계정 파일·설정·작업 기록은 복사하지 않는다
- 접속을 막는 화면이나 사람 확인 화면이 뜨면 멈춘다. 우회하지 않는다

## 스스로 시험하기

```
npm run selftest            # 견본 제품(examples/sample-app)으로 처음부터 끝까지, MCP 도구만 불러서
npm run selftest -- --full  # 점검을 6가지 브라우저 환경 전부에서
```

## 명령줄로 직접 쓰기

에이전트 없이도 같은 도구를 쓸 수 있다.

```
node engine/init.mjs <만들 폴더> --name=제품이름 --url=https://…
node engine/explore.mjs <쇼케이스 폴더>
node engine/capture.mjs <쇼케이스 폴더> [세트…]
node engine/build.mjs <쇼케이스 폴더>
node engine/check.mjs <쇼케이스 폴더> [--quick] [--timeline]
node engine/pinscan.mjs <쇼케이스 폴더>
node engine/serve.mjs <쇼케이스 폴더>           # 미리보기 / 와 에디터 /__editor (4310 부터 빈 포트, 뜬 주소를 알려 준다)
```

## 폴더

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

## 아직 안 되는 것

- 사람 이름·고객사 이름은 자동으로 찾지 못한다
- 그림 속 글자(사진·로고 안)는 읽지 못한다
- 화면 구조가 특이한 제품은 에이전트가 화면을 한 번 더 읽어 선택자를 정해야 한다
