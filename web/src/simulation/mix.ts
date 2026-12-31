import { tolerance, type Flow, type Scenario } from './comparison.ts'
import { gridPeriods } from './selectors.ts'

export const sources = [
  ['grid_kwh', '외부망', '#518ee2'],
  ['generator_kwh', '발전기', '#9763e8'],
  ['pv_direct_kwh', '태양광', '#f3b21e'],
  ['ess_kwh', 'ESS', '#00ab86'],
  ['unserved_kwh', '미공급', '#e7523e'],
] as const

// 한 시간 동안 부하로 전달된 양만 센다. ESS에 넣은 전력은 별도 항목이다.
export function supplyMix(flow: Flow) {
  const delivered = flow.grid_kwh + flow.generator_kwh + flow.pv_direct_kwh + flow.ess_kwh
  const demand = delivered + flow.unserved_kwh
  const segments = sources.map(([key, name, color]) => ({
    key, name, color, amount: flow[key], percent: demand > 0 ? flow[key] / demand * 100 : 0,
  }))
  return { delivered, segments, share: demand > 0 ? 100 * delivered / demand : null }
}

// 반올림 때문에 일부 미공급이 100%로 보이는 것을 방지한다.
export function percentLabel(flow: Flow) {
  const { share, delivered } = supplyMix(flow)
  if (share === null) return '—'
  // 부동소수점 잔차(예: 약 2e-12 kWh)는 판정에 사용하는 허용 오차 안에서만 0으로 본다.
  if (delivered <= tolerance) return '0%'
  if (flow.unserved_kwh > tolerance && share > 99.9) return '>99.9%'
  if (share > 0 && share < 0.1) return '<0.1%'
  return Number(share.toFixed(1)) + '%'
}

export function gridState(data: Scenario, index: number) {
  const periods = gridPeriods(data)
  const position = periods.findIndex(p => p.start <= index && index < p.end)
  const current = periods[position]
  if (!current) throw new RangeError('외부망 구간 범위를 확인하세요.')
  return { current, restored: current.on && position > 0, next: periods[position + 1] }
}
