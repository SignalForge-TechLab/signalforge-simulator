import { experiments, tolerance, type CaseId, type Mode, type Scenario } from './comparison.ts'

export const pairs = {
  'A-B1': ['A', 'B1'],
  'A-B2': ['A', 'B2'],
  'B1-B2': ['B1', 'B2'],
} as const
export type Pair = keyof typeof pairs
export const modeTitles = { A: '발전기 단독', B1: '태양광 충전', B2: '태양광 + 외부 충전' }
export type Selection = { id: CaseId; pair: Pair; elapsed: number }
type Action = { type: 'case'; id: CaseId } | { type: 'pair'; pair: Pair } | { type: 'time'; elapsed: number }
export const initialSelection: Selection = { id: 'CONT168_FULL', pair: 'A-B1', elapsed: 24 }

// 일정과 표시 구간을 한 번에 바꿔 짧은 사례에 이전의 긴 시각이 넘어가는 렌더를 막는다.
export function selection(state: Selection, action: Action): Selection {
  switch (action.type) {
    case 'case': {
      const { hours, off } = experiments[action.id]
      const pair = hours === off ? 'A-B1' : 'B1-B2'
      return { id: action.id, pair, elapsed: Math.min(state.elapsed, hours) }
    }
    case 'pair': return { ...state, pair: action.pair }
    case 'time': return { ...state, elapsed: action.elapsed }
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
