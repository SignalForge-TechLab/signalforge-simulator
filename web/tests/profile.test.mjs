import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { detail } from '../src/map/sites.ts'
import { selectHour } from '../src/simulation/selectors.ts'

const { cases } = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))

test('시작부터 종료까지 533개 시점에서 시설별 24시간 수요의 합이 일별 구역 전력량과 일치한다', () => {
  let checks = 0
  for (const data of Object.values(cases)) {
    for (let t = 0; t <= data.hours; t++) {
      const { index } = selectHour(data, t)
      const start = Math.floor(Math.min(t, data.hours - 1) / 24) * 24
      let all = 0
      for (const site of ['military', 'hospital', 'high_school']) {
        const stats = detail(data.timeline, index, site)
        assert.equal(stats.first, start)
        assert.equal(stats.values.length, 24)
        assert.equal(stats.values[index - start], stats.kw)
        all += stats.dailyKwh
      }
      const sum = data.timeline.slice(start, start + 24).reduce((s, row) => s + row.demand_kw, 0)
      assert.ok(Math.abs(sum - all) < 1e-5)
      checks++
    }
  }
  assert.equal(checks, 533)
})
