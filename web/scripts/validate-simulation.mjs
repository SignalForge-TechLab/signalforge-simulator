import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { tolerance } from '../src/simulation/comparison.ts'

const schema = JSON.parse(readFileSync(new URL('../../contracts/simulation.v1.schema.json', import.meta.url), 'utf8'))
const matchesSchema = new Ajv2020({ strict: true, ownProperties: true }).compile(schema)

function requireThat(ok, field) {
  if (!ok) throw new Error(field + ' 검증에 실패했습니다.')
}

function close(a, b, field) {
  requireThat(Math.abs(a - b) <= tolerance, field)
}

// 운전 로직은 Python이 담당한다. 여기서는 각 행에 남아 있는 전력량과 잔량이
// 서로 맞는지, 시간별 결과로부터 같은 요약을 얻을 수 있는지만 검사한다.
function checkRun(label, scenario, mode, settings, lastOff, solar) {
  const run = scenario.conditions[mode]
  const summary = run.summary
  let fuel = scenario.initial_fuel_l
  let soc = run.initial_soc_kwh
  let firstShortage = null
  const totals = {
    fuel_used_l: 0, outage_demand_kwh: 0, unserved_kwh: 0, grid_charge_kwh: 0,
    pv_unused_kwh: 0, post_outage_grid_charge_kwh: 0,
  }

  for (const [i, flow] of run.series.entries()) {
    const place = label + ' ' + mode + ' ' + i + 'h '
    const { demand_kw, grid_on } = scenario.timeline[i]
    const demand = demand_kw * settings.step_hours
    const pv = flow.pv_direct_kwh + flow.pv_charge_kwh + flow.pv_unused_kwh
    const charge = flow.pv_charge_kwh + flow.grid_charge_kwh
    requireThat(flow.hour === i, place + '운전 순서')
    close(flow.grid_kwh, grid_on ? demand : 0, place + '외부 공급')
    close(flow.grid_kwh + flow.pv_direct_kwh + flow.ess_kwh + flow.generator_kwh
      + flow.unserved_kwh, demand, place + '공급·미공급 합계')

    // 충전량은 부하에 직접 전달한 양에 더하지 않는다. B2도 복전 중에만 외부 충전한다.
    if (!grid_on || !run.grid_charge_allowed) requireThat(flow.grid_charge_kwh === 0, place + '외부 충전')
    if (!run.ess_enabled) requireThat(pv + flow.ess_kwh + flow.soc_kwh === 0, place + '발전기 단독')
    else close(pv, solar[i % 24], place + '태양광 배분')
    requireThat(charge <= settings.ess_power_kw + tolerance && flow.ess_kwh <= settings.ess_power_kw + tolerance
      && flow.soc_kwh <= settings.ess_capacity_kwh + tolerance && !(charge > tolerance && flow.ess_kwh > tolerance),
      place + 'ESS 한도')
    close(flow.soc_kwh, soc + charge * settings.charge_efficiency
      - flow.ess_kwh / settings.discharge_efficiency, place + 'ESS 잔량')
    close(flow.fuel_left_l, fuel - flow.fuel_used_l, place + '연료 잔량')
    requireThat(flow.generator_kwh <= flow.units * 400 + tolerance
      && (flow.units > 0) === (flow.generator_kwh > 0)
      && (flow.generator_kwh > 0) === (flow.fuel_used_l > 0), place + '발전기 가동')
    if (grid_on) requireThat(flow.units === 0, place + '복전 중 발전기')
    fuel = flow.fuel_left_l
    soc = flow.soc_kwh

    if (flow.unserved_kwh > tolerance) {
      requireThat(fuel <= tolerance, place + '공급 부족 시 잔여 연료')
    }
    if (firstShortage === null && flow.unserved_kwh > tolerance) {
      // 기본 수요는 두 발전기의 한도 이내다. 복전 구간도 경과 시각에 포함한다.
      const backup = flow.generator_kwh + flow.ess_kwh
      firstShortage = i + backup / (backup + flow.unserved_kwh)
    }
    if (!grid_on) totals.outage_demand_kwh += demand
    if (i > lastOff) totals.post_outage_grid_charge_kwh += flow.grid_charge_kwh
    for (const key of ['fuel_used_l', 'unserved_kwh', 'grid_charge_kwh', 'pv_unused_kwh']) {
      totals[key] += flow[key]
    }
  }

  const prefix = label + ' ' + mode + ' 요약 '
  for (const [key, total] of Object.entries(totals)) close(summary[key], total, prefix + key)
  close(summary.served_share, 1 - totals.unserved_kwh / totals.outage_demand_kwh, prefix + '정전 중 전력량 공급률')
  requireThat(summary.held_to_end === (firstShortage === null), prefix + '종료 판정')
  close(summary.held_hours, firstShortage ?? scenario.hours, prefix + '최초 부족 시각')
}

export function validateSimulation(data) {
  // 검사 오류에 원본 행이나 임의 필드 값을 노출하지 않는다.
  if (!matchesSchema(data)) {
    const { instancePath, keyword } = matchesSchema.errors[0]
    throw new Error('전체 v1 명세 불일치 ' + (instancePath || '/') + ' (' + keyword + ')')
  }
  const base = data.cases.CONT168_FULL
  const solar = base.conditions.B1.series.slice(0, 24).map(
    row => row.pv_direct_kwh + row.pv_charge_kwh + row.pv_unused_kwh)
  requireThat(solar.every(kw => kw <= data.settings.pv_capacity_kw + tolerance), '태양광 용량')

  for (const [label, scenario] of Object.entries(data.cases)) {
    // 기본 수요가 매일 반복되므로 72시간 연료 실험은 24시간 재고의 세 배로 시작한다.
    close(scenario.initial_fuel_l, base.initial_fuel_l * scenario.fuel_hours / 24, label + ' 초기 연료')
    let count = 0
    let lastOff = -1
    for (const [i, row] of scenario.timeline.entries()) {
      const place = label + ' ' + i + 'h '
      requireThat(row.hour === i && row.clock_hour === i % 24, place + '공통 시간표')
      const loads = Object.entries(row.facilities_kw)
      close(loads.reduce((sum, [, kw]) => sum + kw, 0), row.demand_kw, place + '시설 합계')
      requireThat(row.demand_kw > 0 && row.demand_kw <= 800, place + '기본 수요 범위')
      for (const [id, kw] of loads) close(kw, base.timeline[i % 24].facilities_kw[id], place + id)
      if (!row.grid_on) { count++; lastOff = i }
    }
    requireThat(count === scenario.outage_hours, label + ' 차단 시간')
    for (const mode of ['A', 'B1', 'B2']) checkRun(label, scenario, mode, data.settings, lastOff, solar)
    if (scenario.scenario_id === 'CONT168') {
      const a = scenario.conditions.A
      close(a.summary.held_hours, scenario.fuel_hours, label + ' 발전기 단독 유지 시간')
      close(a.series[scenario.fuel_hours - 1].fuel_left_l, 0, label + ' 초기 재고 소진')
      // 복전이 없으므로 외부 충전 허용 여부만 다른 B1, B2의 시간별 값은 같다.
      const { B1, B2 } = scenario.conditions
      for (const [i, row] of B1.series.entries()) {
        for (const [key, value] of Object.entries(row)) {
          close(value, B2.series[i][key], label + ' B1·B2 ' + i + 'h ' + key)
        }
      }
    }
  }
}
