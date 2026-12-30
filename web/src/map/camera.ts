import { circumference } from './sites.ts'

// 전체 지도는 왼쪽 카드 뒤까지 그린다. 관심 영역의 중심은 카드 오른쪽 여백의 중앙이다.
export function framing(width: number, height: number, covered: number) {
  const free = width - covered
  const narrow = free < 610
  const right = narrow ? 30 : 40
  const scale = Math.min((free - right) / (narrow ? 480 : 515), height / 355)
  return {
    center: [0, 0] as [number, number],
    zoom: Math.log2(Math.max(.45, scale) * circumference / 512),
    bearing: narrow ? -12 : -21,
    pitch: narrow ? 40 : 47,
    padding: { left: covered, right, top: 12, bottom: 14 },
  }
}
