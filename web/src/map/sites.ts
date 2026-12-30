import type { Facility, Demand } from '../simulation/comparison'

export type SiteId = Facility | 'energy'
export type XY = [number, number]
export type Theme = 'day' | 'twilight' | 'night'

// 도면의 원점은 구역 중앙의 교차로다. x는 오른쪽, y는 위쪽이며 단위는 도면 m다.
// 시설별 수요는 화면에 표시할 때만 반올림한다.
export const sites = {
  military: { name: '군부대', center: [-100, 82], description: '500명 규모 · 시간대별 수요 일정' },
  hospital: { name: '종합병원', center: [100, 82], description: '300병상 규모 · 시간대별 수요 적용' },
  high_school: { name: '고등학교', center: [-100, -82], description: '학교 한 곳 · 대피소 운영 가정' },
  energy: { name: '에너지 센터', center: [100, -82], description: '공용 발전기 · 태양광 · ESS' },
} satisfies Record<SiteId, { name: string; center: XY; description: string }>
export const siteIds = Object.keys(sites) as SiteId[]

export function isSite(value: unknown): value is SiteId {
  return typeof value === 'string' && Object.hasOwn(sites, value)
}

// 경위도 원점 부근에 도면을 표시하기 위한 국소 좌표 변환. 실제 시설 위치와 무관하다.
export const circumference = 40_075_016.686
export function lngLat([x, y]: XY): XY {
  return [x * 360 / circumference, y * 360 / circumference]
}

// 관찰 종료 시에는 selectHour가 넘겨준 마지막 구간의 하루를 사용한다.
export function detail(timeline: Demand[], index: number, id: Facility) {
  const row = timeline[index]!
  const first = Math.floor(index / 24) * 24
  const values = timeline.slice(first, first + 24).map(r => r.facilities_kw[id])
  const kw = row.facilities_kw[id]
  return {
    kw, values, first, dailyKwh: values.reduce((total, value) => total + value, 0), peak: Math.max(...values),
    share: row.demand_kw > 0 ? 100 * kw / row.demand_kw : null,
  }
}
