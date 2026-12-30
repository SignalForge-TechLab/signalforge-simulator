import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { axisLimit, linePath, metrics, trend } from '../src/simulation/trends.ts'
import { selectHour } from '../src/simulation/selectors.ts'

const { cases } = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))

test('각 경과 시점에서 상세 분석의 잔량과 한 시간 합계가 지도 카드와 같다', () => {
  for (const data of Object.values(cases)) for (const mode of ['A', 'B1', 'B2']) {
    for (const [key, def] of Object.entries(metrics)) {
      const values = trend(data, mode, key)
      if (mode === 'A' && ['soc', 'charging'].includes(key)) {
        assert.equal(values, null)
        continue
      }
      assert.equal(values.length, data.hours + (def.interval ? 0 : 1))
      for (let elapsed = 0; elapsed <= data.hours; elapsed++) {
        const view = selectHour(data, elapsed)
        const { fuel, soc, flow } = view[mode]
        const actual = values[def.interval ? view.index : elapsed]
        assert.equal(actual, { fuel, soc, unserved: flow.unserved_kwh, charging: flow.grid_charge_kwh }[key])
      }
    }
  }
})

test('전 구간 0인 지표도 표시하고, 시간 합계만 계단으로 그린다', () => {
  assert.ok(axisLimit([0, 0]) > 0)
  assert.equal(linePath([0, 10], true, 10), 'M0 100.0000H1V0.0000H2')
  assert.equal(linePath([0, 10], false, 10), 'M0 100.0000L1 0.0000')
})
