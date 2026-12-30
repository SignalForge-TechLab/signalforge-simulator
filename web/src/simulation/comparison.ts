// 웹 전용 부분집합이다. 다섯 사례를 가진 분석 환경의 v1 원본과 버전을 구분한다.
export const modes = ['A', 'B1', 'B2'] as const
export type Mode = typeof modes[number]
export type Facility = 'military' | 'hospital' | 'high_school'
export type Demand = {
  hour: number
  grid_on: 0 | 1
  demand_kw: number
  facilities_kw: Record<Facility, number>
}
export type Flow = {
  hour: number
  grid_kwh: number
  grid_charge_kwh: number
  pv_direct_kwh: number
  pv_charge_kwh: number
  generator_kwh: number
  ess_kwh: number
  unserved_kwh: number
  fuel_used_l: number
  fuel_left_l: number
  soc_kwh: number
}
export type Run = {
  initial_soc_kwh: number
  held_hours: number
  held_to_end: boolean
  series: Flow[]
  totals: {
    fuel_used_l: number
    unserved_kwh: number
    served_share: number
    grid_charge_kwh: number
    post_outage_grid_charge_kwh: number
  }
}

// 사례 ID로 화면 이름과 허용한 실험을 연결한다. 시간표와 운전값은 Python에서 가져온다.
export const experiments = {
  CONT168_FULL: { name: '연속 정전 · 168시간', hours: 168, off: 168, stock: 24 },
  CONT168_FIRST72: { name: '연속 정전 · 72시간', hours: 72, off: 72, stock: 72 },
  DEC2024: { name: '반복 정전 · 2024년 12월', hours: 96, off: 42, stock: 24 },
  MAR2026: { name: '반복 정전 · 2026년 3월', hours: 96, off: 53, stock: 24 },
  APR2026: { name: '반복 정전 · 2026년 4월', hours: 96, off: 46, stock: 24 },
} as const
export type CaseId = keyof typeof experiments
export const caseIds = Object.keys(experiments) as CaseId[]
export type Scenario = {
  hours: number
  outage_hours: number
  fuel_hours: number
  initial_fuel_l: number
  timeline: Demand[]
  conditions: Record<Mode, Run>
}
export type Comparison = {
  schema_version: 'comparison-2.0'
  ess_capacity_kwh: number
  sources: typeof sources
  cases: Record<CaseId, Scenario>
}

// 가공된 시각별 수요표에 대한 표시다. 웹 코드의 라이선스와 구분한다.
export const sources = {
  demand: 'Miller et al. (2020) · Building Data Genome Project 2 · https://doi.org/10.1038/s41597-020-00712-x',
  changes: '병원·학교 시각별 수요를 선별·정규화하고 가상 평균에 맞춰 환산',
  demand_license: 'CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/',
  solar: '한국서부발전 2023-06-30 · 2017-08-09 발전량 환산 · https://www.data.go.kr/data/15025486/fileData.do',
  scenario: '가상 구역 · 연속 정전 168시간과 72시간은 가정, 반복 정전은 광역 정전 자료를 가공한 가상 일정',
  outages: 'DiXi Group · Energy Map · 무료 우크라이나어 자료를 번역·집계한 뒤 96시간씩 재구성 · https://energy-map.info/en/datasets/0f8f9882-1fb2-47c6-81dc-31fbad914f16',
}
export const tolerance = 1e-6

function requireValue(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error(`${field} 검증에 실패했습니다.`)
}

function quantity(v: unknown, field: string): asserts v is number {
  requireValue(typeof v === 'number' && Number.isFinite(v) && v >= 0, field)
}

function balance(actual: number, expected: number, field: string) {
  requireValue(Math.abs(actual - expected) <= tolerance, field)
}

// 예상하지 못한 필드도 거부한다. 원본 행이나 메모가 섞인 내보내기를 잡기 위함이다.
function keys(obj: unknown, expected: string[], field: string) {
  requireValue(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === expected.length
    && expected.every(k => Object.hasOwn(obj, k)), field)
}

export function validateComparison(value: unknown): asserts value is Comparison {
  keys(value, ['schema_version', 'ess_capacity_kwh', 'sources', 'cases'], '자료 구조')
  const data = value as Comparison
  requireValue(data.schema_version === 'comparison-2.0' && data.ess_capacity_kwh === 3000, '자료 버전·설비')
  keys(data.sources, Object.keys(sources), '출처')
  for (const key of Object.keys(sources) as (keyof typeof sources)[]) {
    requireValue(data.sources[key] === sources[key], '출처')
  }
  keys(data.cases, caseIds, '시나리오')
  for (const id of caseIds) {
    const item = data.cases[id]
    const spec = experiments[id]
    keys(item, ['hours', 'fuel_hours', 'outage_hours', 'initial_fuel_l', 'timeline', 'conditions'], id)
    requireValue(item.hours === spec.hours && item.outage_hours === spec.off && item.fuel_hours === spec.stock, id)
    quantity(item.initial_fuel_l, '초기 연료')
    requireValue(item.initial_fuel_l > 0, '초기 연료')
    balance(item.initial_fuel_l, data.cases.CONT168_FULL.initial_fuel_l * spec.stock / 24, '재고 기준')
    requireValue(Array.isArray(item.timeline) && item.timeline.length === item.hours, '수요표 길이')
    keys(item.conditions, [...modes], '비교 조건')
    let off = 0
    let lastOff = -1
    let outageDemand = 0
    for (const [i, row] of item.timeline.entries()) {
      keys(row, ['hour', 'grid_on', 'demand_kw', 'facilities_kw'], '공통 시간표')
      requireValue(row.hour === i && (row.grid_on === 0 || row.grid_on === 1), '수요 시각·외부망')
      quantity(row.demand_kw, '필수 수요')
      requireValue(row.demand_kw > 0 && row.demand_kw <= 800, '기본 수요 범위')
      keys(row.facilities_kw, ['military', 'hospital', 'high_school'], '시설 구분')
      const loads = Object.values(row.facilities_kw)
      for (const kw of loads) quantity(kw, '시설 수요')
      balance(loads.reduce((a, b) => a + b, 0), row.demand_kw, '시설 합계')
      if (!row.grid_on) {
        off++
        lastOff = i
        outageDemand += row.demand_kw
      }
    }
    requireValue(off === item.outage_hours, id + ' 정전 시간')
    for (const mode of modes) validateRun(item, mode, lastOff, outageDemand, data.ess_capacity_kwh)
    if (off === item.hours) {
      const { A, B1, B2 } = item.conditions
      balance(A.held_hours, item.fuel_hours, '초기 재고 기준')
      for (const [i, row] of B1.series.entries()) {
        for (const key of Object.keys(row) as (keyof Flow)[]) {
          balance(row[key], B2.series[i]![key], '연속 정전 B1·B2 일치')
        }
      }
    }
  }
}

function validateRun(item: Scenario, mode: Mode, lastOff: number, outageDemand: number, capacity: number) {
  const run = item.conditions[mode]
  keys(run, ['held_hours', 'held_to_end', 'initial_soc_kwh', 'series', 'totals'], mode)
  requireValue(Array.isArray(run.series) && run.series.length === item.hours, '결과 길이')
  requireValue(run.initial_soc_kwh === (mode === 'A' ? 0 : 2400), '초기 ESS')
  let fuel = item.initial_fuel_l
  let soc = run.initial_soc_kwh
  let firstShortage: number | null = null
  let charged = 0
  let after = 0
  let lost = 0
  for (const [i, flow] of run.series.entries()) {
    const label = mode + ' ' + i + '시'
    const { grid_on, demand_kw } = item.timeline[i]!
    keys(flow, ['hour', 'grid_kwh', 'grid_charge_kwh', 'fuel_used_l', 'fuel_left_l', 'soc_kwh',
      'pv_direct_kwh', 'pv_charge_kwh', 'generator_kwh', 'ess_kwh', 'unserved_kwh'], label)
    requireValue(flow.hour === i, '운전 시각')
    for (const n of Object.values(flow)) quantity(n, label)
    // 복전 중 시설 수요와 ESS 충전은 외부 전력의 서로 다른 용도다.
    balance(flow.grid_kwh, grid_on * demand_kw, label + ' 외부 공급')
    balance(flow.grid_kwh + flow.pv_direct_kwh + flow.generator_kwh + flow.ess_kwh
      + flow.unserved_kwh, demand_kw, label + ' 전력량')
    if (!grid_on || mode !== 'B2') requireValue(flow.grid_charge_kwh === 0, label + ' 외부 충전')
    if (mode === 'A') requireValue(flow.ess_kwh + flow.pv_direct_kwh + flow.pv_charge_kwh + flow.soc_kwh === 0, label)
    const charge = flow.pv_charge_kwh + flow.grid_charge_kwh
    requireValue(charge <= 800 + tolerance && flow.soc_kwh <= capacity + tolerance
      && !(charge > tolerance && flow.ess_kwh > tolerance), label + ' ESS 한도')
    balance(flow.fuel_left_l, fuel - flow.fuel_used_l, label + ' 연료')
    balance(flow.soc_kwh, soc + charge * 0.95 - flow.ess_kwh / 0.95, label + ' ESS')
    if (flow.unserved_kwh > tolerance && firstShortage === null) {
      const backup = flow.generator_kwh + flow.ess_kwh
      firstShortage = i + backup / (backup + flow.unserved_kwh)
    }
    fuel = flow.fuel_left_l
    soc = flow.soc_kwh
    charged += flow.grid_charge_kwh
    if (i > lastOff) after += flow.grid_charge_kwh
    lost += flow.unserved_kwh
  }
  quantity(run.held_hours, '최초 부족 시각')
  balance(run.held_hours, firstShortage ?? item.hours, '최초 부족 시각')
  requireValue(run.held_to_end === (firstShortage === null) && run.held_hours <= item.hours, '종료 여부')

  const expected = {
    fuel_used_l: item.initial_fuel_l - fuel, unserved_kwh: lost, served_share: 1 - lost / outageDemand,
    grid_charge_kwh: charged, post_outage_grid_charge_kwh: after,
  }
  keys(run.totals, Object.keys(expected), '전 기간 요약')
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    quantity(run.totals[key], key)
    balance(run.totals[key], expected[key], key)
  }
}
