// 누를 요소 옆에 핀을 놓는 자리. 엮기(build.mjs)가 쓴다.
// 점검(check.mjs 의 "핀이 그 요소의 글자를 가림")은 글자 폭이 화면 폭의 SMALL_W 보다 좁은 요소를 "작은 요소"로 보고,
// 그 위에 핀이 얹히면 문제로 센다. 엮기도 같은 기준으로 작은 요소의 핀을 바깥에 두어야 둘이 어긋나지 않는다.
// (글꼴이 달라 글자 폭이 조금만 바뀌어도, 예전에는 엮기가 안쪽에 둔 핀을 점검이 틀렸다고 했다)
export const SMALL_W = 0.05;

// box: 핀을 붙일 요소 테두리(0~1), dir: 말풍선이 나가는 쪽('right'|'left'), textW: 요소 글자 폭(0~1, 없으면 box.w)
// 넓은 요소는 가장자리 안쪽 0.012, 작은 요소는 가장자리 바로 바깥 0.009
export const pinXBeside = (box, dir, textW = box.w) => {
  const small = box.w <= 0.045 || textW < SMALL_W;
  const inset = small ? -0.009 : 0.012;
  return dir === 'right' ? box.x + box.w - inset : box.x + inset;
};
