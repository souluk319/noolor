// node --test codex/marketplace.test.mjs
// 플러그인 폴더만 있고 npm 설치가 안 된 상태에서 실제 stdio 입구를 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const manifest = json('.codex-plugin/plugin.json');
const server = json(manifest.mcpServers).mcpServers.productshow;

test('Codex와 Claude의 스킬과 서버 경로를 구분한다', () => {
  assert.equal(manifest.name, 'productshow');
  assert.ok(existsSync(join(root, manifest.skills, 'productshow/SKILL.md')));
  assert.equal(server.cwd, '.');
  assert.equal(server.command, 'node');
  assert.deepEqual(server.args, ['mcp/server.mjs', '--codex-plugin']);
  assert.ok(server.tool_timeout_sec >= 900);
  assert.deepEqual(json('.mcp.json').mcpServers.productshow.args, ['${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs']);
});

test('처음 연결할 때는 설치하지 않고 준비가 실패한 뒤에도 같은 세션에서 재시도한다',
  { timeout: 20_000 }, async (t) => {
    const out = join(root, '.work');
    mkdirSync(out, { recursive: true });
    const dir = mkdtempSync(join(out, 'codex plugin '));
    for (const file of ['mcp', 'codex', 'skills', 'package.json']) {
      cpSync(join(root, file), join(dir, file), { recursive: true });
    }
    const child = spawn(server.command, server.args, {
      cwd: resolve(dir, server.cwd), windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
    });
    t.after(() => child.stdin.end());
    const input = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let seq = 0;
    const request = async (method, params = {}) => {
      const id = ++seq;
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params, id }) + '\n');
      const response = JSON.parse((await input.next()).value);
      assert.equal(response.id, id);
      assert.equal(response.error, undefined);
      return response.result;
    };
    await request('initialize', { protocolVersion: '2025-06-18' });
    const { tools } = await request('tools/list');
    assert.equal(tools.length, 13);
    const doctor = tools.find((tool) => tool.name === 'productshow_doctor');
    assert.equal(doctor.annotations.readOnlyHint, false);
    assert.equal(doctor.annotations.openWorldHint, true);
    const book = await request('tools/call', { name: 'productshow_playbook', arguments: {} });
    assert.equal(book.isError, false);
    assert.equal(existsSync(join(dir, 'node_modules')), false);

    // 잠금 파일이 없으면 npm을 실행하지 않는다. 파일을 바꿔 두 번째 시도가 새 오류를 읽는지 본다.
    const callDoctor = () => request('tools/call', { name: doctor.name, arguments: {} });
    const first = await callDoctor();
    assert.equal(first.isError, true);
    assert.match(first.content[0].text, /package-lock\.json/);
    mkdirSync(join(dir, 'package-lock.json'));
    const second = await callDoctor();
    assert.equal(second.isError, true);
    assert.notEqual(second.content[0].text, first.content[0].text);
    assert.equal((await request('tools/list')).tools.length, 13);
  });
