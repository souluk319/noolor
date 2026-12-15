# 작업 규칙: 여러 에이전트가 같이 고칠 때

이 저장소를 **고치러** 온 사람·에이전트가 읽는 글이다. (productshow 를 내 에이전트에 연결해서 **쓰려는** 것이면 `AGENTS.md` 로 간다.)

목적은 하나다. 여러 에이전트가 동시에 일해도 서로의 작업을 덮거나 깨지 않게 한다.
방법은 세 가지다. **각자 자기 브랜치와 자기 폴더에서 일한다. 여럿이 같이 쓰는 파일은 한 번에 한 에이전트만 만진다. 합치기 전에 같은 시험을 통과시킨다.**

## 1. 브랜치

| 브랜치 | 무엇인가 | 누가 올리나 |
| --- | --- | --- |
| `main` | 밖으로 넘겨준 판. 디자이너·부서원이 받아 쓰는 것 | **사람만.** `dev` 에서 확인한 것을 사람이 합친다 |
| `dev` | 작업을 모으는 곳. 항상 자체 시험이 통과하는 상태여야 한다 | 작업 브랜치를 PR로 합친다. 직접 커밋하지 않는다 |
| `work/<주제>` | 작업 하나. 예: `work/pin-overlap`, `work/guide-colors` | 그 작업을 맡은 에이전트 하나 |

- 작업 브랜치는 항상 최신 `origin/dev` 에서 딴다. `main` 에서 따지 않는다
- 브랜치 하나에 주제 하나. 하다가 다른 문제를 발견하면 고치지 말고 PR 본문에 적는다(급하면 새 브랜치)
- 에이전트는 `main` 에 커밋·푸시·합치기를 하지 않는다. `dev` → `main` 은 사람이 한다
- 강제 푸시(`--force`), 남의 브랜치 리베이스·삭제는 하지 않는다. 내 브랜치를 `dev` 에 맞출 때는 `git merge origin/dev` 로 한다

**`main` 직접 푸시는 훅이 막는다. 예외는 소유자뿐이다.** `npm install` 을 하면 이 저장소의 `pre-push` 훅(`.githooks/pre-push`)이 걸리고, `main` 으로 가는 푸시는 거절된다. 걸렸는지는 `git config core.hooksPath` 가 `.githooks` 를 내는지로 본다.

- 소유자 예외는 두 가지가 다 있어야 통한다. 소유자의 컴퓨터에 한 번 해 두는 표시(`git config productshow.owner true`)와, 그 푸시를 일부러 한다는 표시(`ALLOW_MAIN_PUSH=1`)다
- 소유자가 `dev` 를 `main` 에 올릴 때: `git checkout main && git merge --ff-only origin/dev && ALLOW_MAIN_PUSH=1 git push origin main` (PowerShell 은 `$env:ALLOW_MAIN_PUSH=1; git push origin main`)
- 소유자가 아닌 작업자와 에이전트는 `productshow.owner` 를 켜지 않고, `ALLOW_MAIN_PUSH` 를 쓰지 않고, `--no-verify` 로 훅을 건너뛰지 않는다. 소유자 컴퓨터에서 도는 에이전트도 마찬가지다
- 이 훅은 각자 컴퓨터에서 도는 장치다. GitHub 화면이나 `gh pr merge` 로 `main` 에 합치는 것은 막지 못한다(GitHub 의 브랜치 보호는 지금 요금제의 비공개 저장소에서 켤 수 없다). 그래서 `main` 으로 가는 PR은 소유자만 합친다는 규칙은 그대로 지킨다

## 2. 폴더: 한 폴더에 한 에이전트

같은 폴더에서 두 에이전트가 일하면 브랜치를 바꾸는 순간 상대의 작업 중인 파일이 바뀐다. 그래서 작업마다 폴더를 따로 낸다.

```
git fetch origin
git worktree add ../productshow-<주제> -b work/<주제> origin/dev
cd ../productshow-<주제>
npm install
```

- 내가 만들지 않은 폴더(다른 작업 폴더, 원래 폴더)의 파일은 읽기만 한다
- 작업이 `dev` 에 합쳐진 뒤 폴더 정리는 사람에게 묻고 한다(`git worktree remove`). 확인용 사진·기록이 남아 있을 수 있다

## 3. 시작하기 전에

```
git fetch origin
git branch -r --list "origin/work/*"     # 지금 누가 무엇을 하고 있나
gh pr list --base dev                     # 열려 있는 PR
```

- 내 작업과 같은 파일을 만지는 브랜치·PR이 있으면 시작하지 말고 사람에게 알린다
- 브랜치를 만들면 바로 푸시해서 "이 작업은 진행 중"임을 보이게 한다(`git push -u origin work/<주제>`)

## 4. 같이 쓰는 파일

아래 파일은 거의 모든 기능이 거쳐 간다. 두 작업이 동시에 고치면 충돌하거나, 충돌 없이 합쳐진 뒤 조용히 깨진다.
**한 번에 한 작업만 고친다.** 열린 브랜치·PR이 이미 고치고 있으면 그것이 합쳐진 뒤에 한다.

| 파일 | 왜 조심하나 |
| --- | --- |
| `engine/lib.mjs` | 찍기·엮기·점검이 모두 가져다 쓴다 |
| `player/player.js`, `player/player.css` | 만들어진 모든 쇼케이스에 복사된다 |
| `mcp/server.mjs` | 도구 목록. 이름·인자가 바뀌면 연결된 에이전트가 전부 영향받는다 |
| `skills/productshow/playbook.md`, `reference.md` | 에이전트가 따르는 절차. 코드와 말이 어긋나면 안 된다 |
| `package.json`, `package-lock.json`, `.claude-plugin/*`, `.mcp.json` | 설치·연결이 여기에 달려 있다 |
| `GUIDE.html`, `README.md`, `AGENTS.md` | 받는 사람이 처음 읽는 글 |

같이 바뀌어야 하는 것(하나만 고치면 틀린 글이 남는다):

- **MCP 도구를 더하거나 뺄 때**: `mcp/server.mjs` + `engine/selftest.mjs`(도구 개수) + `README.md` 도구 표 + `AGENTS.md`·`GUIDE.html` 의 "도구 13개" + `skills/productshow/playbook.md`
- **`showcase.json` 에 쓰는 항목을 바꿀 때**: 엔진 + `skills/productshow/reference.md` + `templates/` + `examples/` 의 견본
- **재생기를 고칠 때**: `player/` 만 고친다. 쇼케이스 폴더 안의 사본은 엮을 때 복사되는 것이라 손대지 않는다
- **버전**(`package.json`, `.claude-plugin/plugin.json`): 에이전트가 올리지 않는다. 사람이 `main` 에 합칠 때 올린다

## 5. 올리기 전에 통과시킬 것

```
npm run selftest                # 항상
npm run selftest -- --full      # engine/, player/, editor/, mcp/ 를 고쳤으면
claude plugin validate .        # .claude-plugin/, .mcp.json, skills/ 를 고쳤으면
```

- 실패가 하나라도 있으면 PR을 열지 않는다. 시험을 고쳐서 통과시키지 않는다(시험이 틀렸다고 보면 그 이유를 PR에 적는다)
- 자체 시험은 고정 포트(로그인 시험 9377)와 `examples/sample-*` 폴더를 쓴다. 같은 컴퓨터에서 두 에이전트가 동시에 돌리면 한쪽이 실패할 수 있다. 내 변경과 상관없는 실패면 잠시 뒤 다시 돌린다
- 미리보기·에디터 서버는 포트를 정해 주지 않는다. 안 주면 4310 부터 비어 있는 포트를 알아서 고르고, 뜬 주소를 알려 준다. 내가 띄운 서버만 끈다(남의 서버가 포트를 쓰고 있어도 끄지 않는다)
- 화면이 바뀌는 작업(재생기, 에디터, `GUIDE.html`)은 큰 화면·어두운 화면·휴대폰 폭으로 찍어 직접 보고, 사진을 `.work/` 에 남긴다

## 6. 커밋과 PR

- 커밋 하나에 일 하나. 메시지는 한국어로 "무엇을: 왜" (예: `점검: 핀이 글자를 가리는 경우를 잡음`)
- `git add -A`, `git add .` 를 쓰지 않는다. 내가 고친 파일을 이름으로 올린다(남의 파일·임시 파일이 딸려 들어가는 것을 막는다)
- PR은 `dev` 로 연다. 본문에 세 가지를 적는다: **무엇을 바꿨나 / 어떻게 확인했나(돌린 명령과 결과) / 확인하지 못한 것**
- 내 PR을 내가 합치지 않는다. 사람이나 검토를 맡은 다른 에이전트가 합친다
- 충돌이 나면 내 쪽 것만 맞춘다. 상대 쪽 변경을 지우거나 되돌려서 해결하지 않는다. 판단이 안 서면 멈추고 사람에게 묻는다

## 7. 저장소에 넣지 않는 것

- 계정·로그인 상태: `.env`, `session.json`, `.auth/`
- 작업 기록과 확인 사진: `.work/`
- 실제 제품을 찍은 쇼케이스: `examples/internal-*/`, `examples/external-*/`
- 사람 이름·이메일, 내부 주소·서버 이름, 고객사 이름이 보이는 화면

`.gitignore` 가 막고 있지만 `git add -f` 로 넘기지 않는다. 올리기 전에 `git status` 로 올라갈 파일을 한 번 본다.
테스트 산출물과 찍어 둔 원본은 지우지 않는다. 저장소에 넣지 않을 뿐 폴더에는 둔다.

## 8. 막혔을 때

스스로 돌아가지 말고 멈춰서 사람에게 알리는 경우:

- 같은 파일을 다른 작업이 고치고 있다
- 자체 시험이 내 변경과 상관없이 `dev` 에서부터 깨져 있다
- 규칙을 지키면 작업을 끝낼 수 없다(예: `main` 을 직접 고쳐야만 한다)
- 계정 값이나 실제 제품 화면이 필요하다
