import { supplyBands } from '../src/simulation/trends.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { caseIds, validateComparison } from '../src/simulation/comparison.ts'
import { gridPeriods, initialSelection, pairs, periodComparison, selection, selectHour } from '../src/simulation/selectors.ts'

const raw = readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url), 'utf8')
const data = JSON.parse(raw)
const { CONT168_FULL: full, CONT168_FIRST72: short, MAR2026: march } = data.cases
const close = (x, y) => assert.ok(Math.abs(x - y) < 0.005, x + ' ≠ ' + y)

test('다섯 사례의 세 비교 조합이 시작·종료 포함 모든 경과 시각에서 같은 행을 조회한다', () => {
  validateComparison(data)
  let count = 0
  for (const id of caseIds) {
    const s = data.cases[id]
    for (const [pair, [a, b]] of Object.entries(pairs)) {
      assert.notEqual(a, b)
      for (let t = 0; t <= s.hours; t++) {
        const view = selectHour(s, t, pair)
        const index = Math.min(t, s.hours - 1)
        assert.equal(view.index, index)
        assert.equal(view.ended, t === s.hours)
        assert.equal(view.gridOn, Boolean(s.timeline[index].grid_on))
        assert.equal(view.left.mode, a)
        assert.equal(view.right.mode, b)
        for (const run of [view.left, view.right]) {
          const source = s.conditions[run.mode]
          assert.equal(run.flow, source.series[index])
          assert.equal(run.fuel, t ? source.series[t - 1].fuel_left_l : s.initial_fuel_l)
          assert.equal(run.soc, t ? source.series[t - 1].soc_kwh : source.initial_soc_kwh)
          assert.equal(run.finalSoc, source.series.at(-1).soc_kwh)
        }
        count++
      }
    }
    assert.throws(() => selectHour(s, s.hours + 1), RangeError)
  }
  assert.equal(count, 1599)
})

test('A·B 두 설비 비교에서 복전 충전 선택은 반복 정전에서만 가능하고 시각을 유지한다', () => {
  assert.deepEqual(initialSelection, { id: 'CONT168_FULL', pair: 'A-B1', elapsed: 0 })
  let state = selection(initialSelection, { type: 'time', elapsed: 168 })
  state = selection(state, { type: 'case', id: 'MAR2026' })
  assert.deepEqual(state, { id: 'MAR2026', pair: 'A-B2', elapsed: 0 })
  state = selection(state, { type: 'time', elapsed: 45 })
  state = selection(state, { type: 'pair', pair: 'A-B2' })
  assert.deepEqual(state, { id: 'MAR2026', pair: 'A-B2', elapsed: 45 })
  state = selection(state, { type: 'case', id: 'CONT168_FIRST72' })
  assert.deepEqual(state, { id: 'CONT168_FIRST72', pair: 'A-B1', elapsed: 0 })
  state = selection(state, { type: 'time', elapsed: 72 })
  state = selection(state, { type: 'pair', pair: 'A-B2' })
  assert.deepEqual(state, { id: 'CONT168_FIRST72', pair: 'A-B1', elapsed: 72 })
  assert.equal(selection(initialSelection, { type: 'case', id: 'DEC2024' }).elapsed, 0)
})

test('72시간 비교는 별도 재고를 사용하고 끝까지 유지한 시간을 부족 시각으로 처리하지 않는다', () => {
  close(short.initial_fuel_l, 11466.99)
  close(short.initial_fuel_l, full.initial_fuel_l * 3)
  const shortView = selectHour(short, 72, 'A-B2')
  assert.equal(shortView.left.held, null)
  assert.equal(shortView.right.held, null)
  assert.equal(periodComparison(shortView).heldDelta, null)
  close(periodComparison(shortView).fuelSaved, 5581.24)
  close(periodComparison(selectHour(full, 0, 'A-B2')).heldDelta, 24.86263)
  for (const experiment of [short, full]) {
    assert.deepEqual(experiment.conditions.B1, experiment.conditions.B2)
  }
})

test('반복 정전의 4·4·5회 차단을 모두 보존하고 외부 충전과 공급·저장 전력을 구분한다', () => {
  for (const [id, count, hours] of [['DEC2024', 4, 42], ['MAR2026', 4, 53], ['APR2026', 5, 46]]) {
    const segments = gridPeriods(data.cases[id])
    const off = segments.filter(p => !p.on)
    assert.equal(off.length, count)
    assert.equal(off.reduce((sum, p) => sum + p.end - p.start, 0), hours)
    assert.equal(segments.at(-1).end, 96)
  }
  assert.equal(selectHour(march, 23).gridOn, false)
  const now = selectHour(march, 24, 'B1-B2')
  assert.equal(now.gridOn, true)
  assert.equal(now.B2.flow.grid_kwh, now.demand.demand_kw)
  assert.equal(now.B1.flow.grid_charge_kwh, 0)
  close(now.B2.flow.grid_charge_kwh, 800)
  close(now.B2.soc, 0)
  close(selectHour(march, 25).B2.soc, 760)
  close(now.B2.finalSoc, 1599.12)
  close(now.B2.totals.grid_charge_kwh, 10972.04)
  close(now.B2.totals.post_outage_grid_charge_kwh, 1600)
  close(periodComparison(now).fuelSaved, 2002.07)
  close(periodComparison(selectHour(march, 0, 'A-B2')).shareDelta, 56.90)
})

test('공개본에서 B2 충전 시점·합계, 원자료 추가, 외부 공급, 초기 재고 및 출처 오류를 거부한다', () => {
  for (const damage of [
    d => { delete d.sources.outages },
    d => { d.source_commit = 'hidden' },
    d => { d.cases.DEC2024.timeline[0].date = 'private' },
    d => { d.cases.CONT168_FIRST72.fuel_hours = 24 },
    d => { d.cases.APR2026.timeline[0].grid_on = 0 },
    d => { d.cases.MAR2026.conditions.B2.series[12].grid_charge_kwh++ },
    d => { d.cases.MAR2026.conditions.B2.series[24].grid_kwh += 800 },
    d => { d.cases.MAR2026.conditions.B1.totals.served_share = 0.1 },
    d => { d.cases.MAR2026.conditions.B2.totals.post_outage_grid_charge_kwh++ },
    d => { d.cases.DEC2024.conditions.B2.series[33].fuel_left_l = -1 },
    d => { d.cases.CONT168_FULL.conditions.B2.series.pop() },
  ]) {
    const altered = structuredClone(data)
    damage(altered)
    assert.throws(() => validateComparison(altered))
  }
})

test('수요 그래프는 1,584개 구간에서 ESS 충전과 구역 부하를 섞지 않는다', () => {
  let checked = 0
  for (const s of Object.values(data.cases)) {
    for (const mode of ['A','B1','B2']) {
      const {bands} = supplyBands(s, mode)
      assert.deepEqual(bands.map(b=>b.key),['grid_kwh','generator_kwh','pv_direct_kwh','ess_kwh','unserved_kwh'])
      for (const [hour,row] of s.conditions[mode].series.entries()) {
        close(bands.at(-1).edge[hour],s.timeline[hour].demand_kw)
        close(bands.at(-2).edge[hour],s.timeline[hour].demand_kw-row.unserved_kwh)
        for (const [index, band] of bands.entries()) {
          close(band.edge[hour]-(bands[index-1]?.edge[hour]??0),row[band.key])
          assert.ok(band.path.endsWith('Z') && !band.path.includes('NaN'))
        }
        checked++
      }
    }
  }
  assert.equal(checked,1584)
})
