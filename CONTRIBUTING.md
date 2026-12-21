# 작업 규칙: 여러 에이전트가 같이 고칠 때

이 저장소를 **고치러** 온 사람·에이전트가 읽는 글이다. (noolor 를 내 에이전트에 연결해서 **쓰려는** 것이면 `AGENTS.md` 로 간다.)

목적은 하나다. 여러 에이전트가 동시에 일해도 서로의 작업을 덮거나 깨지 않게 한다.
방법은 네 가지다. **일하기 전에 이슈로 "무엇을 어디까지 고칠지"를 먼저 알린다. 각자 자기 브랜치와 자기 폴더에서 일한다. 여럿이 같이 쓰는 파일은 한 번에 한 에이전트만 만진다. 합치기 전에 같은 시험을 통과시킨다.**

흐름은 이렇다: 이슈·PR 검색 → 이슈 발행(문제 + 수정 계획 + 범위) → 맡았다고 표시 → 그 이슈 번호로 브랜치·폴더 → 이슈 범위 안에서만 작업 → 시험 → `dev` 로 PR → 합쳐지면 이슈 닫기.
규칙마다 붙은 `[n]` 은 맨 아래 "근거" 의 번호다.

이 저장소는 `souluk319/noolor` 에서 2026-12-17 에 옮겨 왔다. 옮기기 전 커밋과 이 글에 적힌 `#번호` 는 옛 저장소의 번호다. 옛 저장소의 이슈를 가리킬 때는 `souluk319/noolor#번호` 로 쓴다.

## 1. 이슈 먼저

코드를 고치기 전에 이슈가 있어야 한다. 이슈는 "이 문제는 내가, 이 범위로, 이렇게 고친다"는 선언이다. 다른 에이전트는 이슈 목록만 보고 겹치는지 안다. [1][2]

### 1-1. 찾아본다

```
git fetch origin
gh issue list --state all --search "<핵심 낱말>"     # 닫힌 것도 본다. 이미 고쳤거나 안 하기로 한 것일 수 있다
gh pr list --state all --search "<핵심 낱말>"
gh pr list --base dev                                 # 지금 열려 있는 PR과 그 PR이 고치는 파일
git branch -r --list "origin/work/*"                  # 지금 진행 중인 작업
```

낱말을 바꿔 두 번 이상 찾는다(증상으로 한 번, 파일·기능 이름으로 한 번).

| 찾은 것 | 할 일 |
| --- | --- |
| 같은 문제의 이슈가 있고 누가 맡았다 | 새로 만들지 않는다. 덧붙일 사실이 있으면 그 이슈에 댓글로 남기고 다른 일을 한다 |
| 같은 문제의 이슈가 있고 아무도 안 맡았다 | 그 이슈를 맡는다(1-3). 수정 계획이 비어 있으면 댓글로 채운다 |
| 다른 문제지만 내가 고칠 파일을 건드리는 이슈·PR이 열려 있다 | 시작하지 않는다. 내 이슈는 발행하되 "#N 이 끝난 뒤" 라고 적고, 사람에게 알린다 |
| 없다 | 이슈를 발행한다(1-2) |

실수로 겹치는 이슈를 만들었으면 나중 것에 `Duplicate of #N` 이라고 댓글을 달고 닫는다. [3]

### 1-2. 이슈를 쓴다

이슈 하나에 문제 하나. 아래 다섯 가지를 다 쓴다(이슈 틀이 `.github/ISSUE_TEMPLATE/task.md` 에 있다).

1. **문제**: 무엇이 어떻게 잘못됐나. 어떻게 하면 다시 보이나(명령, 화면, 오류 글)
2. **어떻게 고칠 것인가**: 고치는 방법. 다른 방법을 버렸으면 그 이유 한 줄. 읽은 사람이 "그 방법은 내 작업과 부딪친다"고 말할 수 있을 만큼 구체적으로 쓴다 [1][2]
3. **건드릴 파일**: 파일 이름으로 적는다. 4번 "같이 쓰는 파일" 이 들어 있으면 그렇다고 표시한다 [6][7]
4. **하지 않을 것**: 옆에 보이지만 이번에 안 고치는 것. 범위의 바깥 선이다
5. **끝났다고 볼 조건**: 무엇이 되면 닫는가(통과해야 할 시험, 보여야 할 화면)

고치는 방법을 아직 모르면 이슈 제목에 `조사:` 를 붙여 발행하고, 조사 결과를 댓글로 단 뒤 수정 이슈를 따로 낸다.

### 1-3. 맡는다

- 이슈에 댓글 한 줄을 단다: `맡음: work/<번호>-<주제>`. 브랜치를 만들자마자 푸시한다. 이 둘이 "진행 중" 표시다 [1]
- 에이전트들이 같은 GitHub 계정을 쓰므로 담당자 칸으로는 구분되지 않는다. 그래서 댓글과 브랜치 이름으로 표시한다
- `맡음` 댓글이 이미 있는 이슈는 손대지 않는다. 브랜치에 며칠째 커밋이 없어 버려진 것 같아도 가져오지 말고 사람에게 묻는다
- 그만두게 되면 `놓음: <어디까지 했는지, 남은 것>` 댓글을 단다

### 1-4. 이슈 범위 안에서만 작업한다

내 이슈의 "건드릴 파일" 과 "어떻게 고칠 것인가" 가 내 작업의 전부다. [4][5]

- 작업 중 다른 문제를 발견하면 고치지 않는다. 1-1 부터 다시 해서 **새 이슈**를 낸다. 내 작업을 끝내는 데 꼭 필요한 문제면 새 이슈에 "#N 을 막고 있음" 이라고 적고, 그 이슈를 먼저 처리한다(이슈도 PR도 따로)
- 계획이 바뀌어 건드릴 파일이 늘어나면 **고치기 전에** 이슈 본문을 고치고 댓글로 알린다. 늘어난 파일을 다른 작업이 쓰고 있으면 멈춘다
- 같이 해도 되는 것은 내가 이미 고치는 줄 바로 옆의 작은 정리(이름 오타, 틀린 주석)뿐이다. 다른 파일의 정리, 겸사겸사 하는 구조 바꾸기는 새 이슈다 [4]
- 이슈 없이 해도 되는 작업은 없다. 글자 하나 고치는 일도 한 줄짜리 이슈를 낸다(에이전트끼리는 서로 묻지 못하므로 기록이 유일한 신호다)

### 1-5. 끝낸다

- **PR 본문 첫 줄은 `Closes #<번호>` 다.** 이 낱말이 있어야 PR이 합쳐질 때 이슈가 같이 닫히고, 이슈 화면에 "이 PR이 고친다"가 뜬다. `이슈: #12`, `#12 관련` 처럼 쓰면 닫히지 않는다 [3]
  - 낱말과 번호 사이에 다른 글을 넣지 않는다: `Closes #12` (○) · `Closes issue #12`, `Closes: 이슈 #12` (✕)
  - 이슈가 여럿이면 줄마다 하나씩 쓴다: `Closes #12` 다음 줄에 `Closes #15`. `Closes #12, #15` 는 앞의 것만 닫는다
  - 이슈의 일부만 고치는 PR, 참고로만 거는 이슈는 `Refs #<번호>` 로 쓴다(닫히지 않는다). 남은 일을 PR 본문에 적는다
  - PR 제목이 아니라 **본문**에 쓴다. 나중에 번호를 고치면 본문을 고친다(댓글로 달면 닫히지 않는다)
- GitHub 는 PR이 저장소의 기본 브랜치(`main`)로 갈 때만 이 낱말을 따른다. `dev` 로 가는 PR은 `.github/workflows/close-issues.yml` 이 위와 같은 규칙으로 합쳐진 뒤 이슈를 닫는다. **합친 쪽은 합친 뒤 이슈가 닫혔는지 본다**(`gh issue view <번호> --json state`). 낱말을 잘못 써서 열려 있으면 `gh issue close <번호> --comment "dev 에 합침: #<PR 번호>"` 로 닫는다 [3]
- 하다가 발견해서 새로 낸 이슈 번호를 PR 본문에 적는다

## 2. 브랜치

| 브랜치 | 무엇인가 | 누가 올리나 |
| --- | --- | --- |
| `main` | 밖으로 넘겨준 판. 디자이너·부서원이 받아 쓰는 것 | **사람만.** `dev` 에서 확인한 것을 사람이 합친다 |
| `dev` | 작업을 모으는 곳. 항상 자체 시험이 통과하는 상태여야 한다 | 작업 브랜치를 PR로 합친다. 직접 커밋하지 않는다 |
| `work/<이슈 번호>-<주제>` | 이슈 하나. 예: `work/12-pin-overlap`, `work/15-guide-colors` | 그 이슈를 맡은 에이전트 하나 |

- 작업 브랜치는 항상 최신 `origin/dev` 에서 딴다. `main` 에서 따지 않는다
- 플러그인 설치본은 `main` 을 받아 가고, **버전이 바뀌어야** 업데이트로 본다. 사용자에게 나가는 변경을 `main` 에 올릴 때 `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `package.json`(+ `package-lock.json`) 의 `version` 을 같은 값으로 올린다
- 브랜치 하나에 이슈 하나, PR 하나. 하다가 다른 문제를 발견하면 새 이슈를 낸다(1-4)
- 에이전트는 `main` 에 커밋·푸시·합치기를 하지 않는다. `dev` → `main` 은 사람이 한다
- 강제 푸시(`--force`), 남의 브랜치 리베이스·삭제는 하지 않는다. 내 브랜치를 `dev` 에 맞출 때는 `git merge origin/dev` 로 한다
- 브랜치를 오래 끌지 않는다. 다른 PR이 `dev` 에 합쳐질 때마다 `git merge origin/dev` 로 맞추고 시험을 다시 돌린다. 충돌은 작을 때 한 번씩 푸는 것이 끝에 몰아서 푸는 것보다 쉽다 [6]

**`main` 직접 푸시는 훅이 막는다. 예외는 소유자뿐이다.** `npm install` 을 하면 이 저장소의 `pre-push` 훅(`.githooks/pre-push`)이 걸리고, `main` 으로 가는 푸시는 거절된다. 걸렸는지는 `git config core.hooksPath` 가 `.githooks` 를 내는지로 본다.

- 소유자 예외는 두 가지가 다 있어야 통한다. 소유자의 컴퓨터에 한 번 해 두는 표시(`git config noolor.owner true`)와, 그 푸시를 일부러 한다는 표시(`ALLOW_MAIN_PUSH=1`)다
- 소유자가 `dev` 를 `main` 에 올릴 때: `git checkout main && git merge --ff-only origin/dev && ALLOW_MAIN_PUSH=1 git push origin main` (PowerShell 은 `$env:ALLOW_MAIN_PUSH=1; git push origin main`)
- 소유자가 아닌 작업자와 에이전트는 `noolor.owner` 를 켜지 않고, `ALLOW_MAIN_PUSH` 를 쓰지 않고, `--no-verify` 로 훅을 건너뛰지 않는다. 소유자 컴퓨터에서 도는 에이전트도 마찬가지다
- 이 훅은 각자 컴퓨터에서 도는 장치다. GitHub 화면이나 `gh pr merge` 로 `main` 에 합치는 것은 막지 못한다(GitHub 의 브랜치 보호는 지금 요금제의 비공개 저장소에서 켤 수 없다). 그래서 `main` 으로 가는 PR은 소유자만 합친다는 규칙은 그대로 지킨다

## 3. 폴더: 한 폴더에 한 에이전트

같은 폴더에서 두 에이전트가 일하면 브랜치를 바꾸는 순간 상대의 작업 중인 파일이 바뀐다. 그래서 작업마다 폴더를 따로 낸다. [6][7]

```
git fetch origin
git worktree add ../noolor-<번호>-<주제> -b work/<번호>-<주제> origin/dev
cd ../noolor-<번호>-<주제>
git push -u origin work/<번호>-<주제>       # 바로 올려서 진행 중임을 보인다
npm install
```

- 내가 만들지 않은 폴더(다른 작업 폴더, 원래 폴더)의 파일은 읽기만 한다
- 작업이 `dev` 에 합쳐진 뒤 폴더 정리는 사람에게 묻고 한다(`git worktree remove`). 확인용 사진·기록이 남아 있을 수 있다

## 4. 같이 쓰는 파일

아래 파일은 거의 모든 기능이 거쳐 간다. 두 작업이 동시에 고치면 충돌하거나, 충돌 없이 합쳐진 뒤 조용히 깨진다.
**한 번에 한 작업만 고친다.** 열린 이슈·브랜치·PR이 이미 고치고 있으면 그것이 합쳐진 뒤에 한다. 폴더를 따로 내도 같은 줄을 고치면 합칠 때 충돌하고, 다른 줄을 고쳐도 뜻이 어긋나면 충돌 없이 깨진다. 그래서 누가 어느 파일을 맡는지를 이슈에서 먼저 나눈다. [6][7]

| 파일 | 왜 조심하나 |
| --- | --- |
| `engine/lib.mjs` | 찍기·엮기·점검이 모두 가져다 쓴다 |
| `player/player.js`, `player/player.css` | 만들어진 모든 쇼케이스에 복사된다 |
| `mcp/server.mjs` | 도구 목록. 이름·인자가 바뀌면 연결된 에이전트가 전부 영향받는다 |
| `skills/noolor/playbook.md`, `reference.md` | 에이전트가 따르는 절차. 코드와 말이 어긋나면 안 된다 |
| `package.json`, `package-lock.json`, `.claude-plugin/*`, `.mcp.json` | 설치·연결이 여기에 달려 있다 |
| `GUIDE.html`, `README.md`, `docs/plugin.md`, `AGENTS.md` | 받는 사람이 처음 읽는 글 (README 는 제품 소개, 사용법은 docs/plugin.md) |

같이 바뀌어야 하는 것(하나만 고치면 틀린 글이 남는다):

- **MCP 도구를 더하거나 뺄 때**: `mcp/server.mjs` + `engine/selftest.mjs`(도구 개수) + `docs/plugin.md` 도구 표 + `AGENTS.md`·`GUIDE.html` 의 "도구 16개" + `skills/noolor/playbook.md`
- **`showcase.json` 에 쓰는 항목을 바꿀 때**: 엔진 + `skills/noolor/reference.md` + `templates/` + `examples/` 의 견본
- **재생기를 고칠 때**: `player/` 만 고친다. 쇼케이스 폴더 안의 사본은 엮을 때 복사되는 것이라 손대지 않는다
- **버전**(`package.json`, `.claude-plugin/plugin.json`): 에이전트가 올리지 않는다. 사람이 `main` 에 합칠 때 올린다

## 5. 올리기 전에 통과시킬 것

```
npm run selftest                # 항상
npm run selftest -- --full      # engine/, player/, editor/, mcp/ 를 고쳤으면
claude plugin validate .        # .claude-plugin/, .mcp.json, skills/ 를 고쳤으면
```

- PR을 열면 GitHub Actions 가 `npm run selftest` 를 다시 돌린다(`.github/workflows/selftest.yml`). 빨갛게 끝나면 합치지 않는다
- 실패가 하나라도 있으면 PR을 열지 않는다. 시험을 고쳐서 통과시키지 않는다(시험이 틀렸다고 보면 그 이유를 PR에 적는다)
- 자체 시험은 빈 포트를 골라 쓰므로 작업 폴더가 다르면 동시에 돌려도 된다. 견본 폴더(`examples/sample-*`)는 작업 폴더마다 하나라, 한 폴더에서 두 번을 동시에 돌리지는 않는다
- 미리보기·에디터 서버는 포트를 정해 주지 않는다. 안 주면 4310 부터 비어 있는 포트를 알아서 고르고, 뜬 주소를 알려 준다. 내가 띄운 서버만 끈다(남의 서버가 포트를 쓰고 있어도 끄지 않는다)
- 화면이 바뀌는 작업(재생기, 에디터, `GUIDE.html`)은 큰 화면·어두운 화면·휴대폰 폭으로 찍어 직접 보고, 사진을 `.work/` 에 남긴다

## 6. 커밋과 PR

- 커밋 하나에 일 하나. 메시지는 한국어로 "무엇을: 왜" (예: `점검: 핀이 글자를 가리는 경우를 잡음`)
- `git add -A`, `git add .` 를 쓰지 않는다. 내가 고친 파일을 이름으로 올린다(남의 파일·임시 파일이 딸려 들어가는 것을 막는다)
- PR은 `dev` 로 연다. 이슈 하나에 PR 하나. 본문에 네 가지를 적는다(틀이 `.github/pull_request_template.md` 에 있다): **첫 줄 `Closes #<이슈 번호>`(1-5) / 무엇을 바꿨나 / 어떻게 확인했나(돌린 명령과 결과) / 확인하지 못한 것** [5]
- PR에 들어간 파일이 이슈의 "건드릴 파일" 과 같은지 올리기 전에 맞춰 본다(`git diff --stat origin/dev...`). 다르면 이슈를 먼저 고치거나 그 변경을 뺀다
- 작게 올린다. 한 PR이 한 가지 일만 하면 검토가 빠르고, 되돌릴 때 그것만 되돌릴 수 있다 [4]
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

- 같은 문제나 같은 파일을 다른 이슈·작업이 다루고 있다
- 이슈에 적은 범위로는 고칠 수 없고, 넓히면 남의 범위와 겹친다
- 자체 시험이 내 변경과 상관없이 `dev` 에서부터 깨져 있다
- 규칙을 지키면 작업을 끝낼 수 없다(예: `main` 을 직접 고쳐야만 한다)
- 계정 값이나 실제 제품 화면이 필요하다

## 9. 근거

이 규칙들이 어디서 왔는지다. 다른 곳의 관행을 가져와 "에이전트끼리는 서로 묻지 못한다"는 조건에 맞게 조인 것이다.

1. **고치기 전에 이슈로 먼저 알리고, 시작하면 표시한다.** 여러 오픈소스 기여 안내가 같은 이유(겹치는 작업·필요 없는 작업을 막는다)로 요구한다. [nats.rs CONTRIBUTING](https://www.github.com/nats-io/nats.rs/blob/main/CONTRIBUTING.md) 은 변경을 먼저 이슈로 올리고 작업을 시작하면 알리라고 한다. [OpenUI CONTRIBUTING](https://raw.githubusercontent.com/thesysdev/openui/main/CONTRIBUTING.md) 은 승인된 이슈 없는 PR은 닫을 수 있다고 한다
2. **이슈에 고치는 방법까지 적고, 맡은 것이 드러나야 한다.** [Open Notebook 기여 안내](https://raw.githubusercontent.com/lfnovo/open-notebook/main/docs/7-DEVELOPMENT/contributing.md) 는 작지 않은 작업은 승인되고 담당이 정해진 이슈에서 시작하라고 한다. [OSS 기여 안내(suzuki-shunsuke)](https://github.com/suzuki-shunsuke/oss-contribution-guide/blob/main/README.md) 는 이슈 먼저 규칙과 오타 같은 예외를 설명한다. 우리는 예외를 두지 않았다(1-4 마지막 줄)
3. **이슈와 PR 잇기, 겹친 이슈 표시.** [GitHub 문서: PR을 이슈에 연결하기](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue). 닫는 낱말(`Closes #N`, 이슈마다 따로 써야 한다)은 PR이 기본 브랜치로 갈 때만 동작하고, 겹친 것은 `Duplicate of #N` 으로 표시한다
4. **변경 하나는 한 가지 일만, 작게.** [Google 엔지니어링 관행: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html). 알맞은 크기는 "스스로 완결된 변경 하나" 이고, 고치는 줄 옆의 작은 정리는 같이 넣어도 된다고 한다
5. **PR 설명에는 무엇을 왜 바꿨는지 적는다.** [Google 엔지니어링 관행: CL 설명 쓰기](https://google.github.io/eng-practices/review/developer/cl-descriptions.html)
6. **에이전트마다 작업 폴더(worktree)를 따로 내고, 자주 맞춘다.** 폴더를 나누면 서로의 파일을 덮는 일은 없어지지만, 같은 줄을 고치면 합칠 때 충돌한다. 한꺼번에 합치지 말고 하나씩 합치며 그때마다 시험한다. [Git worktrees for parallel AI agent execution (Augment Code)](https://augmentcode.com/guides/git-worktrees-parallel-ai-agent-execution), [Parallel AI coding with git worktrees (DEV)](https://dev.to/jsmanifest/parallel-ai-coding-with-git-worktrees-run-multiple-agents-without-conflicts-11na)
7. **충돌을 드물게 만드는 것은 폴더 나누기가 아니라 "누가 무엇을 맡는지" 나누기다.** 설정·공용 모듈 같은 같이 쓰는 파일이 주된 충돌 자리이고, 충돌 없이 합쳐져도 포트 같은 실행 환경을 같이 쓰면 깨진다. [Parallel agent conflicts (Flavio Copes)](https://flaviocopes.com/parallel-agent-conflicts/), [How to keep parallel coding agents from stepping on each other (DEV)](https://dev.to/sahil_kat/how-to-keep-parallel-coding-agents-from-stepping-on-each-other-e5g)

6·7번은 공식 문서가 아니라 개인·업체 글이다. 여러 글이 같은 결론이라 채택했고, 이 저장소에서도 같은 일을 겪었다(한 컴퓨터에서 4310 포트가 겹쳐 자체 시험이 실패 → #1).
