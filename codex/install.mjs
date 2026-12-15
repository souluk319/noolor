// Codex 에 연결한다: 스킬 폴더를 복사하고 MCP 서버 설정을 적는다.
// 실행: node productshow/codex/install.mjs [--project=<저장소 폴더>]     (기본: 지금 폴더. 그 저장소 안에서만 쓰게 된다)
//       node productshow/codex/install.mjs --user                        (내 계정 전체: ~/.agents/skills, ~/.codex/config.toml)
// 스킬 글이 바뀌면 다시 실행해 맞춘다. 이미 productshow 서버 설정이 있으면 config.toml 은 건드리지 않는다.
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const user = args.includes('--user');
const base = user ? homedir() : resolve(args.find((a) => a.startsWith('--project='))?.slice(10) || '.');
const skills = join(base, '.agents', 'skills', 'productshow');
mkdirSync(skills, { recursive: true });
cpSync(join(root, 'skills', 'productshow'), skills, { recursive: true });
const cfg = join(base, '.codex', 'config.toml');
mkdirSync(dirname(cfg), { recursive: true });
const cur = existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
const block = `\n[mcp_servers.productshow]\ncommand = "node"\nargs = ["${join(root, 'mcp', 'server.mjs').replace(/\\/g, '/')}"]\nstartup_timeout_sec = 20\ntool_timeout_sec = 900\n`;
if (/\[mcp_servers\.productshow\]/.test(cur)) console.log('MCP 설정: 이미 있어 그대로 둠 ·', cfg);
else { cur ? appendFileSync(cfg, block) : writeFileSync(cfg, block.trimStart()); console.log('MCP 설정: 적음 ·', cfg); }
console.log('스킬: 복사함 ·', skills);
console.log('Codex 에서 $productshow <제품 주소> 로 부른다');
