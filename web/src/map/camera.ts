import { circumference, lngLat, sites, type XY } from './sites.ts'

// 전체 지도는 왼쪽 카드 뒤까지 그린다. 관심 영역의 중심은 카드 오른쪽 여백의 중앙이다.
export function framing(width: number, height: number, covered: number) {
  const free = width - covered
  const narrow = free < 610
  const right = narrow ? 30 : 40
  // 상단 지도 도구와 첫 시설명이 겹치지 않도록 태블릿의 세로 공간을 확보한다.
  const tools = covered === 0 ? (width > 450 ? 56 : 18) : 0
  // 하단 전력 흐름 패널 위에 센터와 경고등이 보이도록 여백을 확보한다.
  const bottom = covered === 0 ? (width > 510 ? 123 : 145) : free < 684 ? 136 : height > 645 ? 144 : 118
  const scale = Math.min((free - right) / (narrow ? 505 : 554), (height - tools * .6 - bottom) / (covered ? 411 : width > 450 ? 409 : 366))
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
  return { width, height, padding: home.padding, cell, homeZoom: home.zoom, minZoom: home.zoom - Math.log2(3) }
}

export function boundCenter(box: ReturnType<typeof navigation>, zoom: number, lng: number, lat: number) {
  // 처음에는 양쪽으로 한 칸, 세 칸 전체가 보일 때는 중앙, 확대하면 바깥 경계까지 이동한다.
  const reach = Math.max(0, (3 - 2 ** (box.homeZoom - zoom)) / 2)
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))
  return [clamp(lng, reach * box.cell.x), clamp(lat, reach * box.cell.y)] as [number, number]
}

type Viewport = ReturnType<typeof navigation>
type Camera = { zoom: number; center: { lng: number; lat: number }; pitch: number; bearing: number }
const degrees = 360 / circumference
// geometry.ts의 도로·주거지 범위(±2000, ±1968 m)에서 가장자리 한 블록을 뺀다.
const district = { x: 1800, y: 1800 }
const toZoom = (pixelsPerM: number) => Math.log2(pixelsPerM * circumference / 512)

// 부지 전체(175×139 m)와 가장 높은 병원 본관 지붕을 함께 넣는다.
// 부지 네 꼭짓점 외에도 지붕 높이 때문에 생기는 화면 위쪽 잘림을 고려한다.
const block = [
  ...[-87.5, 87.5].flatMap(x => [-69.5, 69.5].map(y => ({ x, y, z: 0 }))),
  ...[-56, 56].flatMap(x => [12, 48].map(y => ({ x, y, z: 35 }))),
]

export function zoomLimits(box: Viewport, pitch: number, bearing: number) {
  const { width, height, padding: { left, top, right, bottom } } = box
  const ox = (width + left - right) / 2
  const oy = (height + top - bottom) / 2
  const radians = Math.PI / 180
  const cp = Math.cos(pitch * radians), sp = Math.sin(pitch * radians)
  const cb = Math.cos(bearing * radians), sb = Math.sin(bearing * radians)
  // MapLibre의 기본 수직 시야각 2·atan(1/3). 단위 축척에서 화면 네 모서리를
  // 지면에 역투영한다. 기울이면 화면 위쪽이 아래쪽보다 훨씬 멀리 보인다.
  const focal = 1.5 * height
  const edge = { west: 0, east: 0, south: 0, north: 0 }
  for (const y of [0, height]) {
    const v = (oy - y) / (cp - (oy - y) * sp / focal)
    for (const x of [0, width]) {
      const u = (x - ox) * (1 + v * sp / focal)
      const east = cb * u + sb * v, north = -sb * u + cb * v
      edge.west = Math.max(edge.west, -east)
      edge.east = Math.max(edge.east, east)
      edge.south = Math.max(edge.south, -north)
      edge.north = Math.max(edge.north, north)
    }
  }
  const minZoom = Math.max(box.minZoom, toZoom(Math.max(
    Math.max(edge.west, edge.east) / district.x, Math.max(edge.south, edge.north) / district.y,
  )))

  // 패널과 지도 도구 안쪽에 들어오는 최대 축척을 원근 투영식에서 역산한다.
  // 화면 변위 = 축척 × 변위 / (1 + 축척 × 깊이 / 초점 거리).
  const overview = right === 0
  const xRoom = Math.max(1, Math.min(ox - left - 10, width - ox - (left ? 65 : 46)))
  const up = Math.max(1, oy - (overview ? 15 : left ? 70 : 49))
  // 하단 흐름 카드와 바깥 여백의 높이는 모바일·태블릿·PC에서 다르다.
  const footer = left ? bottom + 34 : width > 510 ? 123 : 145
  const down = Math.max(1, height - oy - (overview ? 12 : footer))
  let inverseScale = 0
  for (const { x, y, z } of block) {
    const u = cb * x - sb * y, v = sb * x + cb * y
    const vertical = v * cp + z * sp
    const depth = v * sp - z * cp
    inverseScale = Math.max(inverseScale,
      Math.max(Math.abs(u) / xRoom, Math.abs(vertical) / (vertical > 0 ? up : down)) - depth / focal)
  }
  const maxZoom = Math.max(minZoom, toZoom(.98 / inverseScale))
  return { minZoom, maxZoom, edge }
}

export function constrainCamera(box: Viewport, camera: Camera) {
  const { minZoom, maxZoom, edge } = zoomLimits(box, camera.pitch, camera.bearing)
  const zoom = Math.max(minZoom, Math.min(maxZoom, camera.zoom))
  const [lng, lat] = boundCenter(box, zoom, camera.center.lng, camera.center.lat)
  // 기존 3×3 이동 한도와 실제로 그려진 범위의 교집합을 사용한다.
  const metresPerPixel = circumference / (512 * 2 ** zoom)
  const within = (value: number, extent: number, low: number, high: number) =>
    Math.max((low * metresPerPixel - extent) * degrees, Math.min(value, (extent - high * metresPerPixel) * degrees))
  const center: XY = [within(lng, district.x, edge.west, edge.east), within(lat, district.y, edge.south, edge.north)]
  return { zoom, center }
}

// 확대를 끝냈을 때만 가까운 중앙 부지를 맞춘다. 외곽 탐색과 일반 드래그는 자유롭게 둔다.
export function blockCenter({ lng, lat }: Camera['center']) {
  const x = lng / degrees, y = lat / degrees
  if (Math.abs(x) > 200 || Math.abs(y) > 164) return
  const site = y >= -.01 ? (x >= -.01 ? 'hospital' : 'military') : (x >= -.01 ? 'energy' : 'high_school')
  return lngLat(sites[site].center)
}
