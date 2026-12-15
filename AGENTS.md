# 에이전트에게: 이 폴더를 연동하는 법

> 이 저장소의 코드나 글을 **고치러** 왔다면 이 글이 아니라 `CONTRIBUTING.md` 를 먼저 읽는다(브랜치·폴더·같이 쓰는 파일 규칙).
> 각 에이전트는 자신이 참여한 커밋의 메시지 끝에 한 줄을 비우고 공동 작성자로 이름을 남긴다. Codex는 `Co-authored-by: Codex <codex@openai.com>`을 붙인다.

사용자가 "이거 연동해", "productshow 연결해 줘" 하고 이 폴더 경로를 줬다면 아래 순서대로 한다.
이 폴더는 **productshow**(제품 주소를 받아 눌러 보는 쇼케이스 섹션을 만드는 도구)이고, 연동할 것은 두 가지다: **스킬**(절차서)과 **MCP 서버**(도구 13개).

아래에서 `<폴더>` 는 이 파일이 있는 폴더의 전체 경로다. 명령은 그 폴더에서 실행한다.

## 1. 준비

```
node --version                                   # 18 이상이어야 한다. 없으면 사용자에게 nodejs.org LTS 설치를 부탁하고 멈춘다
npm install
npx playwright install chromium firefox webkit
node engine/doctor.mjs                           # 빠진 것을 알려 준다
```

`ffmpeg` 가 없다고 나오면 사용자에게 알린다(Windows `winget install ffmpeg`, Mac `brew install ffmpeg`). 영상 만들기에만 필요하므로 연동은 계속한다.

## 2. 연결 (내가 어떤 에이전트인지에 따라 하나만)

연결은 사용자 계정 설정을 바꾼다. 바꾸기 전에 무엇을 바꾸는지 한 줄로 알리고 진행한다.

**Claude Code**

```
claude plugin marketplace add "<폴더>"
claude plugin install productshow@cywell-tools
claude plugin list        # productshow@cywell-tools … enabled
claude mcp list           # plugin:productshow:productshow … Connected
```

**Codex**

```
node "<폴더>/codex/install.mjs" --user
codex mcp list            # productshow 가 보여야 한다
```

**그 밖의 MCP 에이전트** — 그 에이전트의 MCP 설정에 넣는다.

```json
{ "mcpServers": { "productshow": { "command": "node", "args": ["<폴더>/mcp/server.mjs"] } } }
```

스킬 폴더를 읽는 기능이 있으면 `skills/productshow/` 를 그 에이전트의 스킬 자리에 복사한다. 없으면 일할 때마다 `productshow_playbook` 도구를 먼저 부른다.

## 3. 끝났다고 알리기

사용자에게 이것만 말한다.

- 연결된 것(스킬, MCP 서버)과 확인 결과
- **에이전트를 한 번 껐다 켜야** 새 스킬과 도구가 보인다는 것
- 부르는 법: Claude Code `/productshow https://제품주소`, Codex `$productshow https://제품주소`
- 폴더를 옮기면 다시 연결해야 한다는 것

## 하지 않는 것

- 이 폴더의 파일을 고치지 않는다(연동은 설치와 설정뿐이다)
- 쇼케이스 만들기를 스스로 시작하지 않는다. 사용자가 제품 주소를 줄 때 시작한다
- 계정이나 비밀번호를 묻지 않는다
