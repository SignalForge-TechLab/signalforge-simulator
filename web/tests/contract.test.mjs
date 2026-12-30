import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

const schema = JSON.parse(readFileSync(new URL('../../contracts/simulation.v1.schema.json', import.meta.url), 'utf8'))
const cases = schema.properties.cases

test('v1의 다섯 사례와 공통 시간표 및 운전 결과의 길이가 일치한다', () => {
  assert.equal(schema.properties.schema_version.const, '1.0')
  const expected = { CONT168_FULL: 168, CONT168_FIRST72: 72, DEC2024: 96, MAR2026: 96, APR2026: 96 }
  assert.deepEqual([...cases.required].sort(), Object.keys(expected).sort())
  for (const [id, hours] of Object.entries(expected)) {
    const entry = cases.properties[id].properties
    assert.equal(entry.hours.const, hours)
    assert.deepEqual([...entry.conditions.required].sort(), ['A', 'B1', 'B2'])
    const rows = Object.values(entry.conditions.properties).map(c => c.properties.series)
    for (const row of [entry.timeline, ...rows]) {
      assert.equal(row.minItems, hours)
      assert.equal(row.maxItems, hours)
    }
  }
})

test('발전기 단독, 태양광 충전, 복전 시 외부 충전을 구분한다', () => {
  for (const item of Object.values(cases.properties)) {
    const options = item.properties.conditions.properties
    for (const model of ['A', 'B1', 'B2']) {
      const fields = options[model].properties
      assert.equal(fields.ess_enabled.const, model !== 'A')
      assert.equal(fields.grid_charge_allowed.const, model === 'B2')
    }
  }
})

test('공개 검토 전인 파일은 정적 자산에 포함하지 않는다', () => {
  const assets = new URL('../public/', import.meta.url)
  const files = readdirSync(assets, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory() && entry.name !== '.gitkeep')
    .map(entry => entry.name)
  // 최초 자산 승인을 받는 PR에서 실제 허용 목록과 파일 검증으로 교체한다.
  assert.deepEqual(files, [])
})
