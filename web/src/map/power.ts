import { tolerance, type Flow } from '../simulation/comparison.ts'
import { supplyMix, percentLabel } from '../simulation/mix.ts'
import type { Theme } from './sites.ts'

export type Lighting = 'auto' | 'day' | 'night'
// 밝기와 스타일은 항상 같이 바뀐다. 이전에 선택한 스타일을 별도로 저장하지 않는다.
const skins = { day: 'campus', night: 'neon', twilight: 'blend' } as const
export type Supply = 'full' | 'partial' | 'off' | 'idle'
export const supplyNames = { full: '정상 공급', partial: '부분 공급', off: '공급 중단', idle: '수요 없음' }

// 기기의 현지 시각과 무관하게 실험 시작을 자정으로 둔다. 종료 시각도 시계에는 그대로 표시한다.
export function mapClock(elapsed: number, setting: Lighting) {
  const hour = elapsed % 24
  // 05~08시와 17~20시에 같은 조도 단계를 반대 방향으로 거친다.
  const daylight = setting === 'day' ? 1 : setting === 'night' ? 0
    : Math.max(0, Math.min(1, (hour - 5) / 3, (20 - hour) / 3))
  const theme: Theme = daylight === 1 ? 'day' : daylight === 0 ? 'night' : 'twilight'
  const name = theme === 'day' ? '캠퍼스' : theme === 'night' ? '네온' : hour < 12 ? '새벽' : '노을'
  return { theme, daylight, skin: skins[theme], name, hour, label: String(hour).padStart(2, '0') + ':00' }
}

export type MapClock = ReturnType<typeof mapClock>

// 연료나 배터리 잔량은 공급 가능 여부를 단독으로 설명할 수 없다.
// 이미 계산된 한 시간의 부하 공급분만 세며, 외부망 충전과 태양광 충전은 제외한다.
export function mapSupply(flow: Flow) {
  const { delivered, share } = supplyMix(flow)
  const state: Supply = share === null ? 'idle' : delivered <= tolerance ? 'off'
    : flow.unserved_kwh > tolerance ? 'partial' : 'full'
  return { state, delivered, label: supplyNames[state], percent: percentLabel(flow) }
}

// 각 행은 정확히 한 시간이다. kWh를 1시간으로 나눈 평균 kW만 지도에 표시한다.
// 계통/태양광에서 충전으로 분기한 전력은 시설에 공급한 합계에 다시 넣지 않는다.
export const powerSources = {
  grid: '외부망', generator: '발전기', solar: '태양광', ess: 'ESS',
}
export type PowerSource = keyof typeof powerSources
export function powerFlow(flow: Flow) {
  const supplied = mapSupply(flow)
  const loads = {
    grid: flow.grid_kwh, generator: flow.generator_kwh,
    solar: flow.pv_direct_kwh, ess: flow.ess_kwh,
  }
  // 전원별 인입선은 고유색을 유지하고, 혼합 공급의 배전선만 시설 공급 비율로 섞는다.
  const active = (Object.keys(loads) as PowerSource[])
    .filter(k => loads[k] > tolerance).sort((a,b) => loads[b] - loads[a])
  const charge = flow.pv_charge_kwh + flow.grid_charge_kwh
  const battery = charge > tolerance ? '충전' : loads.ess > tolerance ? '방전' : '대기'
  return {
    ...supplied, loads, active, blend: blendLight(loads, active), primary: active[0] ?? 'none',
    solarUsed: loads.solar + flow.pv_charge_kwh,
    gridUsed: loads.grid + flow.grid_charge_kwh,
    charge, battery,
  }
}
const lightRgb: Record<PowerSource, number[]> = {
  grid: [65, 144, 255], generator: [159, 104, 252], solar: [255, 187, 17], ess: [10, 228, 171],
}

function blendLight(loads: Record<PowerSource, number>, active: PowerSource[]) {
  if (active.length < 2) return undefined
  const total = active.reduce((s, key) => s + loads[key], 0)
  const rgb = [0, 1, 2].map(i => Math.round(
    active.reduce((s, key) => s + loads[key] * lightRgb[key][i]!, 0) / total))
  return 'rgb(' + rgb.join(',') + ')'
}

export type PowerFlow = ReturnType<typeof powerFlow>

const whole = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })
export function kw(value: number) {
  return value > tolerance && value < .5 ? '<1' : whole.format(value)
}
