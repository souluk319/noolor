// npm install 때 불린다. 이 저장소의 git 훅 폴더를 .githooks 로 건다(main 직접 푸시를 막는 pre-push).
// git 저장소가 아니면(전달용 사본 등) 아무것도 하지 않는다. 실패해도 설치를 막지 않는다.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  if (existsSync(join(root, '.git'))) execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: root, stdio: 'ignore' });
} catch { /* git 이 없거나 설정을 못 써도 넘어간다 */ }
