import type { XY } from './sites.ts'

// 자료의 공격 시각·위치와 무관한 가상 연출이다. 중앙 네 부지에는 단계 번호를 부여하지 않는다.
// 한 번에 한두 곳만 바뀐다. 주택가는 한 줄씩, 바깥 건물은 구역 단위로 나눈다.
export const waves: { at: number; points: XY[] }[] = [
  { at: 1.15, points: [[-249, 45]] },
  { at: 2.28, points: [[248, 83], [-302, 408]] },
  { at: 3.72, points: [[-302, -85], [-113, 410]] },
  { at: 4.86, points: [[264, 126], [-120, -222]] },
  { at: 6.22, points: [[-264, 126], [307, 408]] },
  { at: 7.41, points: [[304, -85], [104, 406]] },
  { at: 8.74, points: [[258, 45], [-296, -225]] },
  { at: 10.06, points: [[-266, 83], [294, -222]] },
]
export const introSeconds = 12.5
export function damageStage(seconds: number) {
  return waves.filter(w => w.at <= seconds).length
}

// 재생 중에는 이미 무너진 외곽에서만 작은 후속 장면을 보여 준다.
// 실제 초로 움직여 8배속에서도 갑자기 여러 장면이 겹치지 않는다.
export const loopSeconds = 32
export const echoes = [
  { at: 4.5, points: [[242, 83]] },
  { at: 14, points: [[-242, 45], [293, 126]] },
  { at: 25, points: [[-284, -85]] },
] satisfies typeof waves
