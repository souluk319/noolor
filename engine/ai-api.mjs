// AI 판단을 Anthropic Messages API 로 부른다. 서버처럼 `claude` 명령과 로그인이 없는 곳에서 쓴다.
// 고르기: ANTHROPIC_API_KEY 가 있거나 NOOLOR_AI=api 이면 이쪽, 아니면 이 컴퓨터의 `claude` 명령(write.mjs askClaude).
// 키는 환경 변수, 또는 저장소의 .env(git 이 무시한다)에서 알아서 읽는다. 사람이 따로 설정하지 않는다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, normalize, sep } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { loadEnv, ROOT } from './lib.mjs';

export const MODEL = process.env.NOOLOR_MODEL || 'claude-opus-5-5';
// 백만 토큰당 달러(Claude Opus 5.5): 입력 4, 출력 20, 캐시 읽기 0.2, 캐시 쓰기 5
const PRICE = { 'claude-opus-5-5': { in: 4, out: 20, read: 0.2, write: 5 } };
const MAX_IMAGES = Number(process.env.NOOLOR_AI_MAX_IMAGES || 40);
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

// 이번 실행에서 쓴 양. 자동 만들기가 끝날 때 auto.json 에 적는다
export const usage = { calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, images: 0, usd: 0 };
export const usageSummary = () => (usage.calls ? { ...usage, usd: Math.round(usage.usd * 10000) / 10000, model: MODEL } : null);
const add = (u = {}) => {
  const p = PRICE[MODEL] || PRICE['claude-opus-5-5'];
  const r = { input: u.input_tokens || 0, output: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0 };
  usage.calls++; for (const k of Object.keys(r)) usage[k] += r[k];
  usage.usd += (r.input * p.in + r.output * p.out + r.cacheRead * p.read + r.cacheWrite * p.write) / 1e6;
};

// 글에 적힌 사진 이름 가운데 작업 폴더 안에 실제로 있는 것만 붙인다(`claude` 명령은 Read 로 열던 것)
export const imagesIn = (prompt, cwd) => {
  const root = normalize(cwd) + sep, seen = new Set(), out = [];
  for (const [name] of String(prompt).matchAll(/[\w가-힣./\\-]+\.(?:png|jpe?g|webp)/gi)) {
    const f = normalize(join(cwd, name));
    if (seen.has(f) || !f.startsWith(root) || !existsSync(f) || !statSync(f).isFile()) continue;
    seen.add(f); out.push({ name, file: f });
  }
  return out.slice(0, MAX_IMAGES);
};

// 키를 찾는 곳: 환경 변수 → 저장소 .env (위로 네 폴더까지)
export const apiKey = () => process.env.ANTHROPIC_API_KEY || loadEnv(ROOT).ANTHROPIC_API_KEY || null;
let shared;
const client = () => (shared ||= new Anthropic(apiKey() ? { apiKey: apiKey() } : {}));

export const askApi = async ({ system, prompt, schema, cwd, ms = 600000 }, api = client()) => {
  const pics = cwd ? imagesIn(prompt, cwd) : [];
  const content = [];
  for (const p of pics) {
    content.push({ type: 'text', text: `사진 ${p.name}` });
    content.push({ type: 'image', source: { type: 'base64', media_type: TYPES[extname(p.file).toLowerCase()], data: readFileSync(p.file).toString('base64') } });
  }
  content.push({ type: 'text', text: prompt });
  const note = pics.length ? `\n\n글에 나오는 사진은 이 메시지에 이름과 함께 붙어 있다(${pics.map((p) => basename(p.file)).join(', ')}). 붙지 않은 사진은 열 수 없다.` : '';
  const stream = api.beta.messages.stream({
    model: MODEL, max_tokens: 32000, system: system + note,
    // 안전 분류기가 거절하면 서버가 다른 모델로 다시 돌린다
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'high', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  }, { timeout: ms });
  const msg = await stream.finalMessage();
  add(msg.usage); usage.images += pics.length;
  if (msg.stop_reason === 'refusal') throw new Error(`AI 가 답하지 않았다(거절${msg.stop_details?.category ? ': ' + msg.stop_details.category : ''})`);
  if (msg.stop_reason === 'max_tokens') throw new Error('AI 답이 길어 중간에 끊겼다');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try { return JSON.parse(text); } catch { throw new Error(`AI 가 정한 꼴로 답하지 않았다: ${text.replace(/\s+/g, ' ').slice(0, 200)}`); }
};

// NOOLOR_AI=claude 이면 키가 있어도 claude 명령을 쓴다
export const useApi = () => process.env.NOOLOR_AI !== 'claude' && (process.env.NOOLOR_AI === 'api' || !!apiKey());
