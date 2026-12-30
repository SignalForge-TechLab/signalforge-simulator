import { circumference } from './sites.ts'

// 전체 지도는 왼쪽 카드 뒤까지 그린다. 관심 영역의 중심은 카드 오른쪽 여백의 중앙이다.
export function framing(width: number, height: number, covered: number) {
  const free = width - covered
  const narrow = free < 610
  const right = narrow ? 30 : 40
  // 상단 지도 도구와 첫 시설명이 겹치지 않도록 태블릿의 세로 공간을 확보한다.
  const tools = covered === 0 ? (width > 450 ? 56 : 18) : 0
  // 하단 전력 흐름 패널 위에 센터와 경고등이 보이도록 여백을 확보한다.
  const bottom = covered === 0 ? 78 : height > 645 ? 111 : 86
  const scale = Math.min((free - right) / (narrow ? 505 : 554), (height - tools * .6 - bottom) / 357)
  return {
    center: [0, 0] as [number, number],
    zoom: Math.log2(Math.max(.45, scale) * circumference / 512),
    bearing: narrow ? -12 : -21,
    pitch: narrow ? 40 : 47,
    padding: { left: covered, right, top: 12 + tools, bottom },
  }
}

// 카드와 조작 여백을 제외한 초기 정사영 화면 한 칸을 도면 길이로 변환한다.
// 3D 원근에 따라 지평선까지 허용 범위가 늘어나지 않도록 같은 평면 기준을 유지한다.
export function navigation(width: number, height: number, home: ReturnType<typeof framing>) {
  const { left, right, top, bottom } = home.padding
  const degreesPerPixel = 360 / (512 * 2 ** home.zoom)
  const cell = {
    x: Math.max(1, width - left - right) * degreesPerPixel,
    y: Math.max(1, height - top - bottom) * degreesPerPixel,
  }
  return { cell, homeZoom: home.zoom, minZoom: home.zoom - Math.log2(3) }
}

export function boundCenter(box: ReturnType<typeof navigation>, zoom: number, lng: number, lat: number) {
  // 처음에는 양쪽으로 한 칸, 세 칸 전체가 보일 때는 중앙, 확대하면 바깥 경계까지 이동한다.
  const reach = Math.max(0, (3 - 2 ** (box.homeZoom - zoom)) / 2)
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))
  return [clamp(lng, reach * box.cell.x), clamp(lat, reach * box.cell.y)] as [number, number]
}
