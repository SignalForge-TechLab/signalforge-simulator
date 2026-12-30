import type { Mode, Scenario } from './comparison.ts'

export const metrics = {
  fuel: { name: '연료 잔량', unit: 'L', interval: false },
  soc: { name: 'ESS 잔량', unit: 'kWh', interval: false },
  unserved: { name: '미공급량', unit: 'kWh', interval: true },
  charging: { name: '외부 충전량', unit: 'kWh', interval: true },
} as const
export type Metric = keyof typeof metrics

// 잔량은 0시 초기값부터 종료 시각까지 N+1개, 전력량은 시간 구간별 N개다.
// 발전기 단독의 ESS를 충전량이 0인 배터리처럼 그리지 않는다.
export function trend(data: Scenario, mode: Mode, metric: Metric): number[] | null {
  const run = data.conditions[mode]
  switch (metric) {
    case 'fuel': return [data.initial_fuel_l, ...run.series.map(row => row.fuel_left_l)]
    case 'soc': return mode === 'A' ? null : [run.initial_soc_kwh, ...run.series.map(row => row.soc_kwh)]
    case 'unserved': return run.series.map(row => row.unserved_kwh)
    case 'charging': return mode === 'A' ? null : run.series.map(row => row.grid_charge_kwh)
  }
}

export function axisLimit(values: number[]) {
  const max = Math.max(0, ...values)
  const step = max < 200 ? 20 : max < 1000 ? 100 : 1000
  return max === 0 ? 1 : Math.ceil(max / step) * step
}

// 시간별 합은 계단으로 표시한다. 구간 안에서 전력량이 선형 변화한다고 가정하지 않는다.
export function linePath(values: number[], interval: boolean, top: number) {
  const y = (value: number) => (100 - value / top * 100).toFixed(4)
  let line = 'M0 ' + y(values[0]!)
  for (let i = 1; i < values.length; i++) {
    const height = y(values[i]!)
    line += interval ? 'H' + i + 'V' + height : 'L' + i + ' ' + height
  }
  return interval ? line + 'H' + values.length : line
}
