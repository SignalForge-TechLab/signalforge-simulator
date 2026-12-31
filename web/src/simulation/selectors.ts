import { experiments, tolerance, type CaseId, type Mode, type Scenario } from './comparison.ts'

export const pairs = {
  'A-B1': ['A', 'B1'],
  'A-B2': ['A', 'B2'],
  'B1-B2': ['B1', 'B2'],
} as const
export type Pair = keyof typeof pairs
// 화면의 A/B는 설비 구성이다. 원본의 B1/B2는 같은 B 설비의 충전 방식으로만 구분한다.
export const configuration = (mode: Mode) => mode === 'A' ? 'A' : 'B'
export const equipment = { A: '정전 + 예비 발전기', B: '정전 + 예비 발전기 + 태양광 + ESS' }
export const modeTitles = { A: '예비 발전기', B1: '예비 발전기 + 태양광 + ESS', B2: '예비 발전기 + 태양광 + ESS' }
export const chargingRule = { B1: '태양광만', B2: '태양광 + 복전 시 외부 전력' }
// 반복 정전에서만 동일 설비 두 가지의 충전 방식끼리 직접 비교한다.
export type ActivePair = Pair
export const modeLabel = (mode: Mode, compareCharging: boolean) => compareCharging ? mode : configuration(mode)
export const modeDetail = (mode: Mode, compareCharging: boolean) =>
  compareCharging && mode !== 'A' ? chargingRule[mode] + ' 충전' : equipment[configuration(mode)]
export type Selection = { id: CaseId; pair: ActivePair; elapsed: number }
export type SelectionAction = { type: 'case'; id: CaseId } | { type: 'pair'; pair: ActivePair } | { type: 'time'; elapsed: number }
export const initialSelection: Selection = { id: 'CONT168_FULL', pair: 'A-B1', elapsed: 0 }

// 첫 화면과 새 실험 모두 0시의 초기 재고부터 비교한다.
export function selection(state: Selection, action: SelectionAction): Selection {
  switch (action.type) {
    case 'case': {
      // 순환정전에서는 복전 전력을 쓰는 B2를 먼저 보여준다.
      const { hours, off } = experiments[action.id]
      return { id: action.id, pair: hours > off ? 'A-B2' : 'A-B1', elapsed: 0 }
    }
    case 'pair': {
      const { hours, off } = experiments[state.id]
      // 연속 정전 중에는 복전 구간이 없으므로 외부 충전은 선택할 수 없다.
      const pair = hours > off ? action.pair : 'A-B1'
      return { ...state, pair }
    }
    case 'time': {
      if (!Number.isInteger(action.elapsed) || action.elapsed < 0 || action.elapsed > experiments[state.id].hours) {
        throw new RangeError('경과 시간 범위를 확인하세요.')
      }
      return { ...state, elapsed: action.elapsed }
    }
  }
}

// t는 완료한 구간 수다. 24시간 경과 시 23번 행의 종료 잔량과 24번 행의 공급량을 나란히 읽는다.
export function selectHour(data: Scenario, elapsed: number, pair: Pair = 'A-B1') {
  if (!Number.isInteger(elapsed) || elapsed < 0 || elapsed > data.hours) {
    throw new RangeError('선택한 시간이 관찰 범위를 벗어났습니다.')
  }
  const ended = elapsed === data.hours
  const index = ended ? elapsed - 1 : elapsed
  function selectRun(mode: Mode) {
    const run = data.conditions[mode]
    const last = elapsed ? run.series[elapsed - 1] : undefined
    const flow = run.series[index]!
    return {
      mode, flow, totals: run.totals, finalSoc: run.series.at(-1)!.soc_kwh,
      fuel: last?.fuel_left_l ?? data.initial_fuel_l,
      soc: last?.soc_kwh ?? run.initial_soc_kwh,
      short: flow.unserved_kwh > tolerance,
      // 소수 시간 반올림과 무관하게 미공급량이 처음 발생한 행으로 이동한다.
      firstShortage: run.series.findIndex(row => row.unserved_kwh > tolerance),
      held: run.held_to_end ? null : run.held_hours,
    }
  }
  const [left, right] = pairs[pair]
  const runs = { A: selectRun('A'), B1: selectRun('B1'), B2: selectRun('B2') }
  const demand = data.timeline[index]!
  return {
    elapsed, ended, index, demand, gridOn: demand.grid_on === 1, ...runs,
    left: runs[left], right: runs[right],
  }
}
export type HourView = ReturnType<typeof selectHour>
export type SelectedRun = HourView['left']

// 같은 관찰 구간에서 양쪽 모두 부족을 겪었을 때만 시간 차이를 표시할 수 있다.
export function periodComparison(view: HourView) {
  const { left, right } = view
  const heldDelta = left.held === null || right.held === null ? null : right.held - left.held
  const fuelSaved = left.totals.fuel_used_l - right.totals.fuel_used_l
  const shareDelta = (right.totals.served_share - left.totals.served_share) * 100
  return { heldDelta, fuelSaved, shareDelta }
}

export function gridPeriods(data: Scenario) {
  const periods: { start: number; end: number; on: boolean }[] = []
  for (const row of data.timeline) {
    const last = periods.at(-1)
    const on = Boolean(row.grid_on)
    if (last?.on === on) last.end++
    else periods.push({ start: row.hour, end: row.hour + 1, on })
  }
  return periods
}
