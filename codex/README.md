# Codex 에서 쓰기

Claude Code 가 아닌 에이전트(Codex 등)에서도 같은 절차와 같은 도구를 쓴다. 두 가지만 연결하면 된다.

**한 줄로 하기**: `node productshow/codex/install.mjs --user` (내 계정 전체) 또는 `node productshow/codex/install.mjs` (지금 저장소만). 아래는 그 스크립트가 하는 일이다.

1. **도구(MCP 서버)** — `~/.codex/config.toml` 에 아래를 넣는다. 경로는 이 폴더의 실제 위치로 바꾼다.

```toml
[mcp_servers.productshow]
command = "node"
args = ["C:/path/to/productshow/mcp/server.mjs"]
startup_timeout_sec = 20
tool_timeout_sec = 900     # 찍기와 전체 점검은 몇 분 걸린다
```

2. **스킬** — `skills/productshow/` 폴더를 통째로 `~/.agents/skills/productshow/` (또는 저장소의 `.agents/skills/productshow/`)에 복사한다.
   그 뒤 `$productshow https://제품주소` 로 부른다.

처음 한 번 이 폴더에서 `npm install` 과 `npx playwright install chromium firefox webkit` 을 실행한다. 영상을 만들려면 `ffmpeg` 가 있어야 한다.

## 확인한 것 (2026-12-15, codex-cli 0.177.4)

- 위 설정을 한 번짜리 옵션(`codex -c 'mcp_servers.productshow.command="node"' -c 'mcp_servers.productshow.args=[…]'`)으로 주고 `codex mcp list` 에 서버가 뜨는 것, `codex exec` 에서 `productshow_reference` 도구가 불려 결과가 돌아오는 것을 확인했다
- 읽기만 하는 도구(playbook, reference, doctor)는 그렇게 표시돼 있다. 찍기·엮기처럼 파일을 쓰는 도구는 Codex 가 승인을 묻는다. 승인 창이 없는 `codex exec` 에서는 그 도구들이 취소되므로, 대화형 Codex 에서 쓴다
- `node productshow/codex/install.mjs` 로 이 저장소의 `.agents/skills/productshow/` 에 스킬을 넣고, 저장소 폴더에서 `$productshow` 로 불러 스킬 안내가 들어오는 것을 확인했다. 같은 대화에서 MCP 도구까지 불리는 것도 확인했다(서버는 한 번짜리 옵션으로 줬다)
- 저장소의 `.codex/config.toml` 은 Codex 가 그 저장소를 믿는 곳으로 등록했을 때만 읽는다. 등록하지 않았다면 `node productshow/codex/install.mjs --user` 로 내 계정 설정(`~/.codex/config.toml`, `~/.agents/skills/`)에 넣는다. 이건 사용자 계정 설정을 바꾸는 일이라 대신 해 두지 않았다
- 2026-12-15 사용자 허락을 받아 `--user` 로 계정 설정에 넣었고, 이 저장소와 상관없는 폴더에서 옵션 없이 `$productshow` → MCP 도구 호출까지 확인했다. 넣기 전 `~/.codex/config.toml` 은 따로 복사해 뒀다
