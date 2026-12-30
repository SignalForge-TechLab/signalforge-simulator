import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateComparison } from '../src/simulation/comparison.ts'
import { selectHour } from '../src/simulation/selectors.ts'
import { loadComparison } from '../src/simulation/load.ts'

const input = readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url), 'utf8')
const archive = JSON.parse(input)
const data = archive.cases.CONT168_FULL
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`)

test('내보낸 실제 자료가 형식과 연료·ESS·공급량 수지를 충족한다', () => {
  validateComparison(archive)
  assert.equal(input.includes('source_commit'), false)
  assert.deepEqual(Object.keys(data.conditions), ['A', 'B1', 'B2'])
})

test('0시간은 첫 구간의 종료값 대신 공통 초기 연료와 초기 충전량을 쓴다', () => {
  const v = selectHour(data, 0)
  close(v.A.fuel, 3822.329534649073)
  close(v.B1.fuel, v.A.fuel)
  assert.equal(v.B1.soc, 2400)
  assert.equal(v.A.soc, 0)
  assert.equal(v.B1.flow.hour, 0)
})

test('24시간 경과 시 23번 종료 잔량과 24번 수요·공급을 비교한다', () => {
  const v = selectHour(data, 24)
  assert.equal(v.ended, false)
  assert.equal(v.index, 24)
  close(v.A.fuel, 0)
  close(v.B1.fuel, 2317.93091446479)
  close(v.B1.soc, 0)
  close(v.demand.demand_kw, 487.2667438216944)
  close(v.A.flow.unserved_kwh, v.demand.demand_kw)
  close(v.B1.flow.unserved_kwh, 0)
  assert.ok(v.A.short && !v.B1.short)
  close(v.B1.held - v.A.held, 24.86262983237583)
})

test('첫 부족 뒤에도 해당 구간의 미공급량으로 공급 회복을 표시한다', () => {
  const partial = selectHour(data, 48).B1
  const recovered = selectHour(data, 58).B1
  assert.ok(partial.short && partial.flow.generator_kwh > 0)
  assert.ok(!recovered.short && recovered.flow.pv_direct_kwh > 0)
  close(recovered.fuel, 0)
  close(partial.held, recovered.held)
})

test('종료 시각엔 167번 구간을 직전 한 시간으로 읽으며 범위 밖을 거부한다', () => {
  const end = selectHour(data, 168)
  assert.equal(end.ended, true)
  assert.equal(end.index, 167)
  assert.equal(end.demand.hour, 167)
  assert.equal(end.B1.fuel, data.conditions.B1.series.at(-1).fuel_left_l)
  for (const invalid of [-1, 169, 1.5, NaN]) assert.throws(() => selectHour(data, invalid), RangeError)
})

test('경과 시각 169개 모두에서 두 조건의 시간축이 같다', () => {
  for (let hour = 0; hour <= 168; hour++) {
    const view = selectHour(data, hour)
    for (const mode of ['A', 'B1', 'B2']) {
      assert.equal(view[mode].flow.hour, view.demand.hour)
      if (hour) close(view[mode].fuel, data.conditions[mode].series[hour - 1].fuel_left_l)
    }
  }
})

test('누락·중복·조건 혼입·단위 오류를 0으로 보정하지 않는다', () => {
  for (const damage of [
    d => { d.schema_version = '1.0' },
    d => { delete d.conditions.B2 },
    d => { d.timeline[9].hour = 8 },
    d => { d.timeline[11].facilities_kw.hospital = null },
    d => { d.timeline[13].demand_kw += 1 },
    d => { d.conditions.A.series.pop() },
    d => { d.conditions.A.held_hours += 0.4 },
    d => { d.conditions.A.series[5].generator_kwh = NaN },
    d => { d.conditions.B1.series[10].soc_kwh = -1 },
    d => { d.conditions.B1.series[24].unserved_kwh += 1000 },
    d => { d.conditions.B1.series[23].fuel_left_l -= 5 },
    d => { d.conditions.B1.series[24].notes = 'unexpected' },
  ]) {
    const changed = structuredClone(archive)
    damage(changed.cases.CONT168_FULL)
    assert.throws(() => validateComparison(changed))
  }
})

test('HTTP 오류와 깨진 파일을 거부하고 올바른 응답으로 다시 시작할 수 있다', async t => {
  const fake = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }))
  await assert.rejects(loadComparison('/results'), /404/)
  fake.mock.mockImplementation(async () => new Response('{'))
  await assert.rejects(loadComparison('/results'), SyntaxError)
  fake.mock.mockImplementation(async () => new Response(input))
  assert.equal((await loadComparison('/results')).cases.CONT168_FULL.hours, 168)
})
