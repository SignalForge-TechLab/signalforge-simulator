import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { renderComparison, updateComparison } from '../scripts/comparison-output.mjs'
import { validateComparison } from '../src/simulation/comparison.ts'

const schema = JSON.parse(readFileSync(new URL('../../contracts/simulation.v1.schema.json', import.meta.url)))
const constants = fields => Object.fromEntries(
  Object.entries(fields).filter(([, field]) => 'const' in field).map(([key, field]) => [key, field.const]))

// 원자료 없이 변환 경계를 검사한다. 정전 구간을 앞으로 모으고 수요를 100kW로 고정한
// 합성 자료다. 실제 운전 결과는 verify:simulation으로 따로 대조한다.
function fixture() {
  const cases = {}
  for (const [name, spec] of Object.entries(schema.properties.cases.properties)) {
    const meta = constants(spec.properties)
    const { hours, outage_hours: off, fuel_hours: stock } = meta
    const timeline = Array.from({ length: hours }, (_, hour) => ({
      hour, clock_hour: hour % 24, grid_on: Number(hour >= off), demand_kw: 100,
      facilities_kw: { military: 20, hospital: 70, high_school: 10 },
    }))
    const conditions = {}
    for (const [mode, def] of Object.entries(spec.properties.conditions.properties)) {
      const flags = constants(def.properties)
      const solar = mode !== 'A'
      const series = timeline.map(({ hour, grid_on }) => {
        const used = !grid_on && !solar && hour < stock
        return {
          hour, grid_kwh: grid_on * 100, pv_direct_kwh: !grid_on && solar ? 100 : 0,
          generator_kwh: used ? 100 : 0, units: Number(used), fuel_used_l: used ? 30 : 0,
          fuel_left_l: 30 * (stock - (solar ? 0 : Math.min(off, hour + 1, stock))),
          unserved_kwh: !grid_on && !solar && !used ? 100 : 0,
          soc_kwh: flags.initial_soc_kwh, pv_unused_kwh: solar && grid_on ? 100 : 0,
          grid_charge_kwh: 0, pv_charge_kwh: 0, ess_kwh: 0,
        }
      })
      const lost = solar ? 0 : Math.max(0, off - stock)
      const summary = {
        held_hours: lost ? stock : hours, held_to_end: !lost,
        fuel_used_l: solar ? 0 : 30 * Math.min(off, stock), outage_demand_kwh: 100 * off,
        unserved_kwh: 100 * lost, served_share: 1 - lost / off,
        grid_charge_kwh: 0, post_outage_grid_charge_kwh: 0, pv_unused_kwh: solar ? 100 * (hours - off) : 0,
      }
      conditions[mode] = { ...flags, series, summary }
    }
    cases[name] = { ...meta, initial_fuel_l: stock * 30, timeline, conditions }
  }
  return { schema_version: '1.0', source_commit: 'a'.repeat(40), settings: constants(schema.properties.settings.properties), cases }
}

test('전체 v1에서 다섯 시간표와 A·B1·B2의 웹 항목만 내보내고 내부 식별자를 제외한다', () => {
  const full = fixture()
  const text = renderComparison(full)
  const result = JSON.parse(text)
  validateComparison(result)
  assert.equal(Object.keys(result.cases).length, 5)
  assert.equal(result.cases.CONT168_FULL.timeline.length, 168)
  assert.deepEqual(Object.keys(result.cases.MAR2026.conditions), ['A', 'B1', 'B2'])
  assert.doesNotMatch(text, /source_commit|pv_unused_kwh|clock_hour|grid_charge_allowed|outage_demand_kwh|settings|units/)
  full.source_commit = 'b'.repeat(40)
  assert.equal(renderComparison(full), text)
})

test('전체 사례에서 v1 형식, 열 추가, 행 누락, 설정 변경을 확인한다', () => {
  for (const damage of [
    x => { x.settings.ess_power_kw = 799 },
    x => { x.cases.DEC2024.timeline[2].notes = 'private' },
    x => { delete x.cases.MAR2026.conditions.B2 },
    x => { x.cases.CONT168_FIRST72.conditions.A.series.pop() },
    x => { x.cases.APR2026.conditions.B2.series[3].soc_kwh = Infinity },
  ]) {
    const data = fixture()
    damage(data)
    assert.throws(() => renderComparison(data), /명세 불일치/)
  }
})

test('숫자 형식은 맞아도 시간·시설 합계·수지·요약이 다르면 내보내지 않는다', () => {
  for (const [damage, error] of [
    [x => { x.timeline[2].hour = 1 }, /공통 시간표/],
    [x => { x.timeline[0].facilities_kw.hospital++ }, /시설 합계/],
    [x => { x.timeline[0].grid_on = 1 }, /차단 시간/],
    [x => { x.initial_fuel_l++ }, /초기 연료/],
    [x => { x.conditions.A.series[2].fuel_left_l++ }, /연료 잔량/],
    [x => { x.conditions.B2.series[2].hour = 3 }, /운전 순서/],
    [x => { x.conditions.B1.series[0].pv_direct_kwh-- }, /공급·미공급/],
    [x => { x.conditions.B2.series[0].grid_charge_kwh++ }, /외부 충전/],
    [x => { x.conditions.B1.series[0].pv_unused_kwh++ }, /태양광 배분/],
    [x => { x.conditions.B2.series[0].soc_kwh++ }, /ESS 잔량/],
    [x => { x.conditions.B2.summary.served_share = 0.5 }, /공급률/],
    [x => { x.conditions.A.summary.held_hours++ }, /최초 부족 시각/],
  ]) {
    const data = fixture()
    damage(data.cases.MAR2026)
    assert.throws(() => renderComparison(data), error)
  }
})

test('복전 후 B2 외부 충전량은 충전 효율과 마지막 정전 이후 합계에 반영한다', () => {
  const data = fixture()
  const { series, summary } = data.cases.APR2026.conditions.B2
  series.at(-1).grid_charge_kwh = 100
  series.at(-1).soc_kwh += 95
  summary.grid_charge_kwh = 100
  assert.throws(() => renderComparison(data), /post_outage_grid_charge_kwh/)
  summary.post_outage_grid_charge_kwh = 100
  assert.doesNotThrow(() => renderComparison(data))
})

test('검증 전용 모드와 입력 오류는 기존 파일을 보존하고 동일한 결과는 다시 쓰지 않는다', t => {
  const dir = mkdtempSync(join(tmpdir(), 'comparison-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const target = join(dir, 'comparison.v2.json')
  const full = fixture()
  assert.throws(() => updateComparison(full, target, true), /공개본/)
  assert.deepEqual(readdirSync(dir), [])
  writeFileSync(target, 'stale')
  assert.throws(() => updateComparison(full, target, true), /공개본/)
  assert.equal(readFileSync(target, 'utf8'), 'stale')
  updateComparison(full, target, false)
  const expected = renderComparison(full)
  const inode = statSync(target).ino
  updateComparison(full, target, true)
  updateComparison(full, target, false)
  assert.equal(statSync(target).ino, inode)
  full.cases.APR2026.conditions.B2.summary.held_to_end = false
  assert.throws(() => updateComparison(full, target, false), /종료 판정/)
  assert.equal(readFileSync(target, 'utf8'), expected)
  assert.deepEqual(readdirSync(dir), ['comparison.v2.json'])
})
