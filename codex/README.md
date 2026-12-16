# Codex에 ProductShow 설치하기

GitHub 계정에 `souluk319/productshow` 저장소 읽기 권한이 있어야 합니다. 터미널에서 Codex CLI, Git, Node.js 20 이상과 npm을 쓸 수 있는지 확인하세요. 화면 전환을 영상으로 녹화하려면 FFmpeg도 필요합니다.

```sh
codex plugin marketplace add souluk319/productshow
codex plugin add productshow@cywell-tools
```

Codex를 다시 열고 새 대화에서 `$productshow`를 입력하세요. 스킬 목록에 `productshow:productshow`로 표시되면 해당 항목을 선택합니다. ProductShow 스킬과 MCP 도구 13개가 함께 등록됩니다.

## 첫 실행

처음에는 `productshow_doctor`로 촬영 환경을 확인하세요. 이때 플러그인이 Playwright와 Chromium, Firefox, WebKit을 내려받습니다. 처음부터 촬영이나 검수를 시작해도 같은 준비 과정을 거칩니다. 처음 한 번은 네트워크 연결이 필요하며, 이미 설치한 브라우저는 다시 사용합니다.

`codex plugin list`로 설치 여부를, `codex mcp list`로 서버 등록 상태를 확인할 수 있습니다. 실제로 브라우저를 실행할 수 있는지는 `productshow_doctor`의 결과에서 확인하세요. 다운로드가 중단되면 네트워크와 쓰기 권한을 확인한 뒤 같은 대화에서 다시 실행합니다.

## 기존 설치에서 전환할 때

이미 `codex/install.mjs`로 등록했다면 기존 설정과 플러그인에 같은 이름의 서버가 생길 수 있습니다. `codex mcp list`에 예전 저장소 경로가 나오면 기존 사용자 또는 프로젝트의 `.codex/config.toml`에서 `[mcp_servers.productshow]` 항목을 확인하세요. 플러그인은 기존 설정과 스킬을 덮어쓰지 않습니다.

## 소스에서 직접 설치하기

저장소를 직접 수정하거나 특정 프로젝트에서만 사용하는 경우에 선택합니다. 위의 플러그인 설치를 마쳤다면 이 단계는 건너뛰세요.

```sh
git clone https://github.com/souluk319/productshow.git
cd productshow
npm ci
npx playwright install chromium firefox webkit
node codex/install.mjs --user
```

`--user`는 사용자 홈의 `.agents/skills/productshow/`에 스킬을 복사하고 `.codex/config.toml`에 서버를 등록합니다. 특정 프로젝트에서만 쓰려면 마지막 명령을 `node codex/install.mjs --project="../my-site"`로 바꾸세요. 경로는 실제 프로젝트에 맞게 지정합니다. Codex에서 신뢰한 프로젝트의 설정만 적용됩니다.

직접 등록한 MCP 서버는 저장소에서 실행됩니다. 저장소를 옮기면 설정 파일의 서버 경로도 수정하세요. 스킬을 업데이트할 때는 같은 설치 스크립트를 다시 실행하면 됩니다.
