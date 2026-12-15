# productshow

제품 주소를 받아 눌러 보는 쇼케이스 섹션을 만드는 도구다(스킬 + MCP 서버 + 엔진 + 재생기 + 에디터). 구조는 `README.md` 에 있다.

**이 저장소를 고치기 전에 `CONTRIBUTING.md` 를 읽는다.** 여러 에이전트가 같이 일한다. 요약:

- `main` 은 사람만 올린다. 작업은 `origin/dev` 에서 딴 `work/<주제>` 브랜치에서, 작업마다 따로 낸 폴더(`git worktree`)에서 한다
- 시작 전에 `origin/work/*` 브랜치와 `dev` 로 열린 PR을 보고, 같은 파일을 만지는 작업이 있으면 멈추고 알린다
- `engine/lib.mjs`, `player/*`, `mcp/server.mjs`, 절차서, 설치 설정, 안내 글은 한 번에 한 작업만 고친다
- 올리기 전에 `npm run selftest` (엔진·재생기·에디터·MCP를 고쳤으면 `-- --full`)
- `git add -A` 금지, 강제 푸시 금지, 내 PR을 내가 합치지 않는다
- `.env`, `session.json`, `.work/`, 실제 제품을 찍은 쇼케이스는 저장소에 넣지 않는다
