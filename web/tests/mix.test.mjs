import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gridState, supplyMix, percentLabel } from '../src/simulation/mix.ts'

const { cases } = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))

test('1,584개 구간에서 공급원과 미공급의 합이 수요와 일치하고 충전은 이중 집계하지 않는다', () => {
  let total = 0
  for (const data of Object.values(cases)) for (const mode of Object.values(data.conditions)) {
    for (const row of mode.series) {
      const { delivered, segments } = supplyMix(row)
      assert.ok(Math.abs(delivered + row.unserved_kwh - data.timeline[row.hour].demand_kw) < 1e-6)
      assert.ok(Math.abs(segments.reduce((s, x) => s + x.percent, 0) - 100) < 1e-6)
      total++
    }
  }
  assert.equal(total, 1584)
  assert.equal(percentLabel(cases.CONT168_FULL.conditions.A.series[24]), '0%')
  const grid = cases.MAR2026.conditions.B2.series[24]
  assert.equal(grid.grid_charge_kwh, 800)
  assert.equal(percentLabel(grid), '100%')
  assert.equal(percentLabel({ ...grid, unserved_kwh: 0.0001 }), '>99.9%')
  assert.equal(percentLabel({ ...grid, grid_kwh: 0, pv_direct_kwh: 0, generator_kwh: 0, ess_kwh: 0 }), '—')
})

test('최초 연결과 복전을 구분하고 매 구간에서 첫 외부망 전환만 가리킨다', () => {
  for (const data of Object.values(cases)) {
    for (const row of data.timeline) {
      const { current, restored, next } = gridState(data, row.hour)
      assert.equal(current.on, Boolean(row.grid_on))
      assert.equal(restored, Boolean(row.grid_on) && current.start !== 0)
      const change = data.timeline.find(r => r.hour > row.hour && row.grid_on !== r.grid_on)
      assert.equal(next?.start, change?.hour)
    }
    assert.throws(() => gridState(data, data.hours), RangeError)
  }
})
