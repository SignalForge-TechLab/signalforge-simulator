import { tolerance, type Mode, type Scenario, type Run, type Flow } from './comparison.ts'
import { profiles } from './solarProfiles.ts'

export type ProfileKey = keyof typeof profiles
export type Device = 'grid' | 'solar' | 'ess' | 'generator'
export type Control = Device | 'generatorFirst'
export type Edit = { preset?: boolean; at: number; mode: Mode; key: Control; on: boolean }
export const seasons = { annual: '연간', summer: '여름', winter: '겨울' }
export const levels = { mean: '평균', low: '저발전' }
export const title = (key: ProfileKey) => {
  const [season, level] = key.split('_') as [keyof typeof seasons, keyof typeof levels]
  return seasons[season] + ' · ' + levels[level]
}

// 설정은 시간 순서로 기록한다. 외부망 접속은 구역 공통이며 다른 스위치는 선택 조건만 바꾼다.
function enabled(edits: Edit[], mode: Mode, t: number) {
  const switches = { grid: true, solar: mode !== 'A', ess: mode !== 'A', generator: true, generatorFirst: false }
  for (const edit of edits) {
    if (edit.at > t) break
    if (edit.key === 'grid' || mode === edit.mode) switches[edit.key] = edit.on
  }
  return switches
}
export function controlState(base: Scenario, key: ProfileKey, edits: Edit[], mode: Mode, t: number, setup = false) {
  const settings = enabled(edits, mode, t)
  const ended = t >= base.hours
  const cycle = base.outage_hours !== base.hours
  const sun = profiles[key].kw[t % 24]! > tolerance
  // 설정 화면의 ON은 사용 예약이다. 실제 출력은 calculate에서 해당 시각의 발전량만 쓴다.
  const solar = (setup || sun) && settings.solar
  // ESS 조작 가능 여부는 스위치의 ON/OFF를 따른다. 실제 외부 전력은 복전 시간에만 흐른다.
  const grid = cycle && settings.grid
  const noB = mode === 'A' ? 'B 조건 전용' : ''
  const locks = {
    generator: '',
    generatorFirst: noB,
    grid: cycle ? '' : '순환정전 전용',
    solar: noB || (setup || sun ? '' : '발전 시간 전용'),
    ess: noB || (setup || solar || grid ? '' : '태양광 또는 외부망 ON 필요'),
  }
  return (device: Control) => ({
    // 외부망 ON은 복전 시 접속을 허용한다. 야간 태양광은 직전 설정을 보존하되 OFF로 표시한다.
    checked: device === 'solar' ? solar : device === 'grid' ? grid : settings[device],
    lock: ended ? '관찰 종료' : locks[device],
  })
}
// 초기 설정은 정전 시점보다 앞선 사용자 선택이다. B1/B2의 비교 기준을 같게 유지하고
// 시작 뒤의 조작과 별도로 저장하여 되감기·계절 변경으로 OFF가 해제되지 않게 한다.
export function prepare(base: Scenario, key: ProfileKey, presets: Edit[], mode: Mode, device: Control, on: boolean) {
  const state = controlState(base, key, presets, mode, 0, true)(device)
  if (state.lock || state.checked === on) return presets
  const affected: Mode[] = device === 'grid' || mode === 'A' ? ['A'] : ['B1', 'B2']
  const keep = presets.filter(e => e.key !== device || !affected.includes(e.mode))
  const defaults = controlState(base, key, [], mode, 0, true)(device)
  return on === defaults.checked ? keep :
    [...keep, ...affected.map(m => ({ at: 0, mode: m, key: device, on, preset: true }))]
}
export function change(base: Scenario, key: ProfileKey, edits: Edit[], next: Edit): Edit[] {
  if (!Number.isInteger(next.at) || next.at < 0) return edits
  const state = controlState(base, key, edits, next.mode, next.at)(next.key)
  if (state.lock || state.checked === next.on) return edits
  // 과거로 돌아가 조건을 다시 정하면 그 뒤의 조작은 취소한다. 같은 시간의 마지막 선택만 기록한다.
  return [...edits.filter(e => e.preset || e.at < next.at || (e.at === next.at &&
    (e.key !== next.key || (e.key !== 'grid' && e.mode !== next.mode)))), next]
}

// MD400 대당 100, 200, 300, 400 kW의 L/h. 25% 미만에서는 첫 관측점을 유지한다.
function liters(kw: number) {
  if (kw <= tolerance) return 0
  const n = Math.ceil(kw / 400)
  const x = Math.max(100, kw / n)
  const rates = [37.1, 63.2, 87.4, 105.4]
  const i = Math.min(2, Math.floor(x / 100) - 1)
  return n * (rates[i]! + (x - 100 * (i + 1)) * (rates[i + 1]! - rates[i]!) / 100)
}

// 분석 저장소 ess_dispatch.simulate의 한 시간 계산을 브라우저에서도 같은 순서로 수행한다.
// 입력표는 불변이다. 일중 전력(kW)을 한 시간 동안 공급한 에너지(kWh)로 누적한다.
export function calculate(base: Scenario, key: ProfileKey, edits: Edit[]): Scenario {
  const timeline = base.timeline.map(row => ({
    ...row, grid_on: enabled(edits, 'A', row.hour).grid ? row.grid_on : 0 as const,
  }))
  const off = timeline.filter(row => !row.grid_on)
  const needed = off.reduce((a, row) => a + row.demand_kw, 0)
  const lastOff = off.at(-1)?.hour ?? -1
  function run(mode: Mode): Run {
    const initial_soc_kwh = base.conditions[mode].initial_soc_kwh
    let soc = initial_soc_kwh
    let fuel = base.initial_fuel_l
    let held = base.hours
    const totals = { fuel_used_l: 0, unserved_kwh: 0, served_share: 1, grid_charge_kwh: 0, post_outage_grid_charge_kwh: 0 }
    const series = timeline.map(({hour, demand_kw: demand, grid_on: grid}): Flow => {
      const s = enabled(edits, mode, hour)
      const pv = s.solar ? profiles[key].kw[hour % 24]! : 0
      const room = s.ess ? Math.min(800, Math.max(0, (3000 - soc) / .95)) : 0
      const direct = grid ? 0 : Math.min(demand, pv)
      const charge = Math.min(pv - direct, room)
      const external = grid && mode === 'B2' ? room - charge : 0
      soc += (charge + external) * .95
      const short = grid ? 0 : demand - direct
      // ESS 조작 잠금은 이미 저장한 전력의 방전을 막지 않는다. OFF는 잔량을 그대로 보존한다.
      const available = s.ess ? Math.min(800, Math.max(0, soc) * .95) : 0
      // 기본 순서는 태양광 → ESS → 발전기다. 발전기 우선은 같은 시간의 실제 연료 한도를
      // 먼저 계산하고 남은 수요만 ESS로 보충한다. 외부망 사용 시 short는 0이다.
      const first = s.generatorFirst ? 0 : Math.min(short, available)
      const wanted = s.generator ? Math.min(short - first, 800) : 0
      const required = liters(wanted)
      const fraction = required ? Math.min(1, fuel / required) : 0
      const gen = wanted * fraction
      const used = required * fraction
      fuel = Math.max(0, fuel - used)
      const discharge = s.generatorFirst ? Math.min(Math.max(0, short - gen), available) : first
      soc = Math.max(0, soc - discharge / .95)
      const gap = short - discharge - gen
      const missed = gap > tolerance ? gap : 0
      if (missed && held === base.hours) {
        const backed = short - discharge > 800 + tolerance ? 0 : gen + discharge
        held = hour + backed / (backed + missed)
      }
      totals.fuel_used_l += used
      totals.unserved_kwh += missed
      totals.grid_charge_kwh += external
      if (hour > lastOff) totals.post_outage_grid_charge_kwh += external
      return { hour, grid_kwh: grid ? demand : 0, grid_charge_kwh: external,
        pv_direct_kwh: direct, pv_charge_kwh: charge, ess_kwh: discharge,
        generator_kwh: gen, unserved_kwh: missed, fuel_used_l: used, fuel_left_l: fuel, soc_kwh: soc }
    })
    totals.served_share = needed ? 1 - totals.unserved_kwh / needed : 1
    return { initial_soc_kwh, held_hours: held, held_to_end: held === base.hours, series, totals }
  }
  return { ...base, timeline, outage_hours: off.length, conditions: { A: run('A'), B1: run('B1'), B2: run('B2') } }
}
