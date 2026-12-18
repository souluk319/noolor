// node --test engine/ai-api.test.mjs
// API 로 묻는 쪽: 요청 꼴(모델·구조화 출력·대체 모델·사진), 답 읽기, 거절·끊김, 쓴 양 세기. 실제 API 는 부르지 않는다(가짜 client)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';
import { askApi, imagesIn, usage, usageSummary, useApi } from './ai-api.mjs';
import { askAI } from './write.mjs';

const fake = (msg) => { const sent = []; return { sent, beta: { messages: { stream: (body, opt) => { sent.push({ body, opt }); return { finalMessage: async () => msg }; } } } }; };
const reply = (obj, extra = {}) => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(obj) }], usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, ...extra });
const work = () => { mkdirSync(join(ROOT, '.work'), { recursive: true }); const d = mkdtempSync(join(ROOT, '.work', 'ai-api-')); mkdirSync(join(d, 'sub')); return d; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('사진: 글에 적힌 것 가운데 작업 폴더 안에 있는 것만 붙인다', () => {
  const d = work();
  writeFileSync(join(d, 'c0-1.png'), PNG); writeFileSync(join(d, 'sub', '화면.png'), PNG);
  const got = imagesIn('사진 c0-1.png · sub/화면.png · 없는.png · ../밖.png · c0-1.png 다시', d).map((p) => p.name);
  assert.deepEqual(got, ['c0-1.png', 'sub/화면.png']);
});

test('요청 꼴과 답 읽기, 쓴 양', async () => {
  const d = work(); writeFileSync(join(d, 'c0-1.png'), PNG);
  const before = usage.calls, api = fake(reply({ focus: ['대시보드'] }));
  const schema = { type: 'object', properties: { focus: { type: 'array', items: { type: 'string' } } }, required: ['focus'], additionalProperties: false };
  const r = await askApi({ system: '규칙', prompt: '사진 c0-1.png 를 본다', schema, cwd: d, ms: 1234 }, api);
  assert.deepEqual(r, { focus: ['대시보드'] });
  const { body, opt } = api.sent[0];
  assert.equal(body.model, 'claude-opus-5-5');
  assert.deepEqual(body.output_config, { effort: 'high', format: { type: 'json_schema', schema } });
  assert.equal(body.fallbacks, 'default'); assert.deepEqual(body.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(body.thinking, undefined, '생각은 끄지 않는다(이 모델은 늘 켜져 있다)');
  assert.deepEqual(body.messages[0].content.map((c) => c.type), ['text', 'image', 'text']);
  assert.equal(body.messages[0].content[1].source.media_type, 'image/png');
  assert.match(body.system, /c0-1\.png/);
  assert.equal(opt.timeout, 1234);
  assert.equal(usage.calls, before + 1);
  const s = usageSummary(); assert.ok(s.usd > 0 && s.model === 'claude-opus-5-5');
});

test('거절·끊김·꼴이 틀린 답은 알아볼 수 있는 오류로', async () => {
  const q = { system: 's', prompt: 'p', schema: {}, cwd: null };
  await assert.rejects(askApi(q, fake(reply({}, { stop_reason: 'refusal', stop_details: { category: 'cyber' } }))), /거절: cyber/);
  await assert.rejects(askApi(q, fake(reply({}, { stop_reason: 'max_tokens' }))), /끊겼다/);
  await assert.rejects(askApi(q, fake({ stop_reason: 'end_turn', content: [{ type: 'text', text: '그냥 글' }], usage: {} })), /정한 꼴/);
});

test('고르기: 키가 있으면(환경 변수나 저장소 .env) API, 아니면 claude 명령', async () => {
  const keep = { key: process.env.ANTHROPIC_API_KEY, ai: process.env.NOOLOR_AI };
  try {
    delete process.env.ANTHROPIC_API_KEY; process.env.NOOLOR_AI = 'claude';
    assert.equal(useApi(), false, 'NOOLOR_AI=claude 면 키가 있어도 claude 명령');
    process.env.NOOLOR_AI = 'api'; assert.equal(useApi(), true);
    delete process.env.NOOLOR_AI; process.env.ANTHROPIC_API_KEY = 'test-not-a-key'; assert.equal(useApi(), true);
    assert.equal(typeof askAI, 'function');
  } finally {
    if (keep.key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = keep.key;
    if (keep.ai === undefined) delete process.env.NOOLOR_AI; else process.env.NOOLOR_AI = keep.ai;
  }
});
