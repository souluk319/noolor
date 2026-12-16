// Codex는 플러그인을 복사하지만 npm 의존성을 설치하지 않는다.
// MCP 초기화와 도구 목록 조회에는 네트워크가 필요 없어야 한다.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = join(root, 'node_modules');
const cli = join(modules, 'playwright', 'cli.js');

function run(command, args, cwd, label) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' },
    });
    child.on('error', (err) => reject(new Error(`${label} 실행 실패 (${err.code}). Node.js와 npm 설치를 확인하세요.`)));
    child.on('close', (code) => code === 0 ? resolve() :
      reject(new Error(`${label} 설치 실패 (종료 코드 ${code}). 네트워크와 쓰기 권한을 확인한 뒤 다시 실행하세요.`)));
  });
}

async function installModules() {
  if (existsSync(cli)) return;
  // 다른 세션의 node_modules를 npm ci가 지우지 않도록 별도 위치에서 설치 후 한 번에 공개한다.
  const stage = await mkdtemp(join(root, '.productshow-install-'));
  try {
    for (const file of ['package.json', 'package-lock.json']) {
      await copyFile(join(root, file), join(stage, file));
    }
    const args = ['ci', '--ignore-scripts', '--no-audit', '--no-fund'];
    if (process.platform === 'win32') {
      await run('cmd.exe', ['/d', '/c', 'npm.cmd', ...args], stage, 'Playwright');
    } else {
      await run('npm', args, stage, 'Playwright');
    }
    try {
      await rename(join(stage, 'node_modules'), modules);
    } catch (err) {
      if (!existsSync(cli)) throw err; // 다른 세션이 먼저 설치한 경우는 정상
    }
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

let pending;
export function prepareRuntime() {
  if (Number(process.versions.node.split('.')[0]) < 20) {
    throw new Error('ProductShow의 Playwright에는 Node.js 20 이상이 필요합니다.');
  }
  // Playwright는 이미 설치한 브라우저를 재사용하고 프로세스 간 다운로드 잠금을 관리한다.
  pending ??= installModules()
    .then(() => run(process.execPath, [cli, 'install', 'chromium', 'firefox', 'webkit'], root, '브라우저'))
    .catch((err) => {
      pending = undefined;
      throw err;
    });
  return pending;
}
