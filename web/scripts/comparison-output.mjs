import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { caseIds, sources, validateComparison } from '../src/simulation/comparison.ts'
import { validateSimulation } from './validate-simulation.mjs'
import { verifyPublished } from './verify-comparison.mjs'

// 허용한 키만 새 객체로 옮긴다. 전체 결과의 부가 정보나 다른 조건은 복사하지 않는다.
function project(run) {
  const { fuel_used_l, unserved_kwh, served_share, grid_charge_kwh, post_outage_grid_charge_kwh } = run.summary
  return {
    totals: { fuel_used_l, unserved_kwh, served_share, grid_charge_kwh, post_outage_grid_charge_kwh },
    initial_soc_kwh: run.initial_soc_kwh,
    held_hours: run.summary.held_hours,
    held_to_end: run.summary.held_to_end,
    series: run.series.map(row => {
      const { hour, grid_kwh, grid_charge_kwh, fuel_used_l, fuel_left_l, soc_kwh, pv_direct_kwh, pv_charge_kwh,
        generator_kwh, ess_kwh, unserved_kwh } = row
      return { hour, grid_kwh, grid_charge_kwh, fuel_used_l, fuel_left_l, soc_kwh, pv_direct_kwh, pv_charge_kwh,
        generator_kwh, ess_kwh, unserved_kwh }
    }),
  }
}

function projectCase(base) {
  return {
    hours: base.hours, outage_hours: base.outage_hours, fuel_hours: base.fuel_hours,
    initial_fuel_l: base.initial_fuel_l,
    timeline: base.timeline.map(({ hour, grid_on, demand_kw, facilities_kw }) => {
      const { military, hospital, high_school } = facilities_kw
      return { hour, grid_on, demand_kw, facilities_kw: { military, hospital, high_school } }
    }),
    conditions: { A: project(base.conditions.A), B1: project(base.conditions.B1), B2: project(base.conditions.B2) },
  }
}

function buildComparison(full) {
  validateSimulation(full)
  const output = {
    schema_version: 'comparison-2.0', ess_capacity_kwh: full.settings.ess_capacity_kwh,
    sources, cases: Object.fromEntries(caseIds.map(id => [id, projectCase(full.cases[id])])),
  }
  validateComparison(output)
  return output
}

export function renderComparison(full) {
  const output = buildComparison(full)
  // 수치를 반올림하지 않고 행 단위로 남겨 PR에서 변경한 부분을 비교할 수 있게 한다.
  const body = JSON.stringify(output, null, 2).replace(/\{\n\s+"hour": [^{}]+?(?:"facilities_kw": \{[^{}]+\}\s*)?\}/g,
    row => JSON.stringify(JSON.parse(row)))
  validateComparison(JSON.parse(body))
  return body + '\n'
}

// 전체 입력과 웹 결과가 모두 검증된 뒤에만 같은 폴더에서 파일을 교체한다.
// 검증 전용 모드에서는 임시 파일도 만들지 않는다.
export function updateComparison(full, target, checkOnly) {
  let current
  try {
    current = readFileSync(target, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (checkOnly) {
    verifyPublished(current, buildComparison(full))
    return '공개본 일치'
  }

  // 명시적으로 갱신할 때는 계산한 원래 정밀도와 기존 저장 형식을 유지한다.
  const body = renderComparison(full)
  if (current?.replaceAll('\r\n', '\n') === body) return '공개본 일치'

  const temp = target + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, body, { flag: 'wx' })
    renameSync(temp, target)
  } catch (error) {
    if (error.code !== 'EEXIST') {
      try { unlinkSync(temp) } catch { /* 임시 파일 생성 자체가 실패했을 수 있다. */ }
    }
    throw error
  }
  return '공개본 갱신'
}
