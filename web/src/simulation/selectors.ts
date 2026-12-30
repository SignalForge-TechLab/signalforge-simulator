import { tolerance, type Comparison, type Mode } from './comparison.ts'

// t는 완료한 구간 수다. 24시간 경과 시 23번 행의 종료 잔량과 24번 행의 공급량을 나란히 읽는다.
export function selectHour(data: Comparison, elapsed: number) {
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
      mode,
      flow,
      fuel: last?.fuel_left_l ?? data.initial_fuel_l,
      soc: last?.soc_kwh ?? run.initial_soc_kwh,
      short: flow.unserved_kwh > tolerance,
      held: run.held_to_end ? null : run.held_hours,
    }
  }
  return {
    elapsed, ended, index, demand: data.timeline[index]!,
    A: selectRun('A'), B1: selectRun('B1'),
  }
}
export type HourView = ReturnType<typeof selectHour>
