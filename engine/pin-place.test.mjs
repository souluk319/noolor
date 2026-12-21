// 핀 자리: 엮기가 작은 요소의 핀을 점검과 같은 기준으로 바깥에 두는가
// 실행: node --test engine/pin-place.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pinXBeside, SMALL_W } from './pin-place.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('좁은 칸(4.5% 이하)은 오른쪽 가장자리 바로 바깥', () => {
  near(pinXBeside({ x: 0.1701, w: 0.0447 }, 'right', 0.0367), 0.1701 + 0.0447 + 0.009);
});

test('칸은 4.5% 를 넘어도 글자가 5% 보다 좁으면 작은 요소로 보고 바깥에 둔다(Linux 에서 어긋나던 경우)', () => {
  const box = { x: 0.1701, w: 0.048 };
  const x = pinXBeside(box, 'right', 0.04);
  assert.ok(x > box.x + box.w, '핀이 칸 안에 있다');
  near(x, box.x + box.w + 0.009);
});

test('글자가 5% 이상인 넓은 요소는 가장자리 안쪽', () => {
  const box = { x: 0.3, w: 0.2 };
  near(pinXBeside(box, 'right', 0.15), 0.5 - 0.012);
  near(pinXBeside(box, 'left', 0.15), 0.3 + 0.012);
});

test('왼쪽으로 나가는 작은 요소는 왼쪽 가장자리 바로 바깥', () => {
  near(pinXBeside({ x: 0.6, w: 0.03 }, 'left', 0.03), 0.6 - 0.009);
});

test('글자 폭을 모르면 칸 폭으로 본다', () => {
  near(pinXBeside({ x: 0.1, w: 0.048 }, 'right'), 0.1 + 0.048 + 0.009);
  near(pinXBeside({ x: 0.1, w: SMALL_W }, 'right'), 0.1 + SMALL_W - 0.012);
});
