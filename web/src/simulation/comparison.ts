// 웹 전용 부분집합이다. 다섯 사례를 가진 분석 환경의 v1 원본과 버전을 구분한다.
export type Mode = 'A' | 'B1'
export type Facility = 'military' | 'hospital' | 'high_school'
export type Demand = {
  hour: number
  demand_kw: number
  facilities_kw: Record<Facility, number>
}
export type Flow = {
  hour: number
  pv_direct_kwh: number
  pv_charge_kwh: number
  generator_kwh: number
  ess_kwh: number
  unserved_kwh: number
  fuel_used_l: number
  fuel_left_l: number
  soc_kwh: number
}
export type Run = { initial_soc_kwh: number; held_hours: number; held_to_end: boolean; series: Flow[] }
export type Comparison = {
  schema_version: 'comparison-1.0'
  case_id: 'CONT168_FULL'
  hours: number
  initial_fuel_l: number
  ess_capacity_kwh: number
  sources: typeof sources
  timeline: Demand[]
  conditions: Record<Mode, Run>
}

// 가공된 시각별 수요표에 대한 표시다. 웹 코드의 라이선스와 구분한다.
export const sources = {
  demand: 'Miller et al. (2020) · Building Data Genome Project 2 · https://doi.org/10.1038/s41597-020-00712-x',
  changes: '병원·학교 시각별 수요를 선별·정규화하고 가상 평균에 맞춰 환산',
  demand_license: 'CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/',
  solar: '한국서부발전 2023-06-30 · 2017-08-09 발전량 환산 · https://www.data.go.kr/data/15025486/fileData.do',
  scenario: '가상 구역 · 168시간 연속 정전 가정',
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
  keys(value, ['schema_version', 'case_id', 'hours', 'initial_fuel_l', 'ess_capacity_kwh',
    'sources', 'timeline', 'conditions'], '자료 구조')
  const data = value as Comparison
  requireValue(data.schema_version === 'comparison-1.0' && data.case_id === 'CONT168_FULL', '자료 버전')
  keys(data.sources, Object.keys(sources), '출처')
  for (const key of Object.keys(sources) as (keyof typeof sources)[]) {
    requireValue(data.sources[key] === sources[key], '출처')
  }
  const hours = data.hours
  requireValue(hours === 168 && data.ess_capacity_kwh === 3000, '운전 조건')
  quantity(data.initial_fuel_l, '초기 연료')
  requireValue(data.initial_fuel_l > 0, '초기 연료')
  requireValue(Array.isArray(data.timeline) && data.timeline.length === hours, '수요표 길이')
  keys(data.conditions, ['A', 'B1'], '비교 조건')
  for (const [i, row] of data.timeline.entries()) {
    keys(row, ['hour', 'demand_kw', 'facilities_kw'], '공통 수요표')
    requireValue(row.hour === i, '수요 시각')
    quantity(row.demand_kw, '필수 수요')
    keys(row.facilities_kw, ['military', 'hospital', 'high_school'], '시설 구분')
    const loads = Object.values(row.facilities_kw)
    for (const kw of loads) quantity(kw, '시설 수요')
    balance(loads.reduce((a, b) => a + b, 0), row.demand_kw, '시설 합계')
  }
  for (const mode of ['A', 'B1'] as const) {
    const run = data.conditions[mode]
    keys(run, ['held_hours', 'held_to_end', 'initial_soc_kwh', 'series'], mode)
    requireValue(Array.isArray(run.series) && run.series.length === hours, '결과 길이')
    requireValue(run.initial_soc_kwh === (mode === 'A' ? 0 : 2400), '초기 ESS')
    let fuel = data.initial_fuel_l
    let soc = run.initial_soc_kwh
    let firstShortage: number = hours
    let expectedHeld: number = hours
    for (const [i, flow] of run.series.entries()) {
      const label = `${mode} ${i}시`
      keys(flow, ['hour', 'fuel_used_l', 'fuel_left_l', 'soc_kwh', 'pv_direct_kwh',
        'pv_charge_kwh', 'generator_kwh', 'ess_kwh', 'unserved_kwh'], label)
      requireValue(flow.hour === i, '운전 시각')
      for (const n of Object.values(flow)) quantity(n, label)
      // 1시간 간격이므로 평균 수요(kW) × 1h와 공급·미공급 합계(kWh)가 같다.
      balance(flow.pv_direct_kwh + flow.generator_kwh + flow.ess_kwh + flow.unserved_kwh,
        data.timeline[i]!.demand_kw, `${label} 전력량`)
      balance(flow.fuel_left_l, fuel - flow.fuel_used_l, `${label} 연료`)
      balance(flow.soc_kwh, soc + flow.pv_charge_kwh * 0.95 - flow.ess_kwh / 0.95, `${label} ESS`)
      requireValue(flow.soc_kwh <= data.ess_capacity_kwh + tolerance, label)
      if (mode === 'A') requireValue(flow.ess_kwh + flow.pv_direct_kwh + flow.pv_charge_kwh + flow.soc_kwh === 0, label)
      if (flow.unserved_kwh > tolerance && firstShortage === hours) {
        firstShortage = i
        // 공급 시간 추정 규칙은 기본 수요가 발전기 합산 800kW 이내인 이 사례에만 적용한다.
        const backup = flow.generator_kwh + flow.ess_kwh
        expectedHeld = i + (backup + flow.unserved_kwh > 800 + tolerance
          ? 0 : backup / (backup + flow.unserved_kwh))
      }
      fuel = flow.fuel_left_l
      soc = flow.soc_kwh
    }
    quantity(run.held_hours, '최초 부족 시각')
    balance(run.held_hours, expectedHeld, '최초 부족 시각')
    requireValue(run.held_to_end === (firstShortage === hours) && run.held_hours <= hours
      && run.held_hours >= firstShortage && run.held_hours < firstShortage + 1, '최초 부족 구간')
  }
}
