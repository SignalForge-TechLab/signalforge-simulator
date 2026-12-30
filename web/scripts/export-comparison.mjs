// 내부 검증을 마친 v1 결과에서 공개 화면에 쓰는 수치만 선택한다.
// 입력 파일을 복사하거나 외부 주소로 전송하지 않는다.
import { readFileSync, writeFileSync } from 'node:fs'
import { sources, validateComparison } from '../src/simulation/comparison.ts'

if (process.argv.length !== 3) throw new Error('검증된 v1 입력 파일의 경로 하나가 필요합니다.')
const full = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const base = full.cases?.CONT168_FULL
if (full.schema_version !== '1.0' || base?.scenario_id !== 'CONT168' ||
    base.source_type !== 'assumption' || base.fuel_hours !== 24 || base.outage_hours !== 168 ||
    full.settings.start_clock_hour !== 0 || full.settings.step_hours !== 1 ||
    full.settings.pv_profile_date !== '2017-08-09' || full.settings.demand_case !== 'base' ||
    full.settings.pv_capacity_kw !== 1500 || full.settings.ess_power_kw !== 800 ||
    full.settings.charge_efficiency !== 0.95 || full.settings.discharge_efficiency !== 0.95 ||
    full.settings.ess_initial_share !== 0.8) {
  throw new Error('설정과 출처가 일치하는 연속 168시간 기본 실험이 필요합니다.')
}

function project(mode) {
  const run = base.conditions[mode]
  if (run.grid_charge_allowed !== false || run.ess_enabled !== (mode === 'B1')) {
    throw new Error('운전 조건이 다릅니다.')
  }
  return {
    initial_soc_kwh: run.initial_soc_kwh,
    held_hours: run.summary.held_hours,
    held_to_end: run.summary.held_to_end,
    series: run.series.map(row => {
      if (row.grid_charge_kwh !== 0 || row.grid_kwh !== 0) throw new Error('연속 차단 조건 오류')
      const { hour, fuel_used_l, fuel_left_l, soc_kwh, pv_direct_kwh, pv_charge_kwh,
        generator_kwh, ess_kwh, unserved_kwh } = row
      return { hour, fuel_used_l, fuel_left_l, soc_kwh, pv_direct_kwh, pv_charge_kwh,
        generator_kwh, ess_kwh, unserved_kwh }
    }),
  }
}
const output = {
  schema_version: 'comparison-1.0', case_id: 'CONT168_FULL', hours: base.hours,
  initial_fuel_l: base.initial_fuel_l, ess_capacity_kwh: full.settings.ess_capacity_kwh,
  sources,
  timeline: base.timeline.map(({ hour, clock_hour, grid_on, demand_kw, facilities_kw }) => {
    if (grid_on !== 0 || clock_hour !== hour % 24) throw new Error('정전 시간표 오류')
    const { military, hospital, high_school } = facilities_kw
    return { hour, demand_kw, facilities_kw: { military, hospital, high_school } }
  }),
  conditions: { A: project('A'), B1: project('B1') },
}
validateComparison(output)
// 수치를 반올림하지 않고 행 단위로 남겨 PR에서 변경한 부분을 비교할 수 있게 한다.
const body = JSON.stringify(output, null, 2).replace(/\{\n\s+"hour": [^{}]+?(?:"facilities_kw": \{[^{}]+\}\s*)?\}/g,
  row => JSON.stringify(JSON.parse(row)))
writeFileSync(new URL('../public/data/comparison.v1.json', import.meta.url), body + '\n')
console.log('CONT168_FULL · 168시간 · 2조건 내보내기 완료')
