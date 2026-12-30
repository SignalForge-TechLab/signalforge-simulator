import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { advancePosition, playback, initialPlayer, speeds } from '../src/simulation/playback.ts'
import { selectHour } from '../src/simulation/selectors.ts'

const { cases } = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))
const tick = state => playback(state, { type: 'tick' })
const toggle = state => playback(state, { type: 'toggle' })

test('다섯 사례를 0부터 모두 재생하고 종료 시 멈춘 뒤 다시 시작한다', () => {
  for (const [id, data] of Object.entries(cases)) {
    let state = toggle(playback(initialPlayer, { type: 'case', id }))
    for (let elapsed = 0; elapsed <= data.hours; elapsed++) {
      assert.equal(state.elapsed, elapsed)
      assert.equal(state.playing, elapsed < data.hours)
      state = tick(state)
    }
    assert.equal(toggle(state).elapsed, 0)
    assert.equal(toggle(state).playing, true)
  }
})

test('배속은 한 번에 한 행씩 진행하고 수동 조작 이후 늦은 타이머가 시간을 바꾸지 않는다', () => {
  for (const speed of speeds) {
    const player = playback(toggle(initialPlayer), { type: 'speed', speed })
    assert.equal(tick(player).elapsed, 25)
    for (const action of [{ type: 'time', elapsed: 58 }, { type: 'pair', pair: 'A-B2' },
      { type: 'case', id: 'MAR2026' }, { type: 'pause' }, { type: 'reset' }]) {
      const paused = playback(player, action)
      assert.equal(paused.playing, false)
      assert.equal(tick(paused), paused)
    }
  }
  assert.throws(() => playback(initialPlayer, { type: 'speed', speed: 0 }), RangeError)
})

test('첫 부족으로 이동할 때 소수 유지시간을 반올림하지 않고 실제 미공급 행을 찾는다', () => {
  for (const data of Object.values(cases)) {
    const view = selectHour(data, 0)
    for (const mode of ['A', 'B1', 'B2']) {
      const first = view[mode].firstShortage
      if (first < 0) assert.equal(view[mode].held, null)
      else {
        assert.equal(selectHour(data, first)[mode].short, true)
        if (first > 0) assert.equal(selectHour(data, first - 1)[mode].short, false)
      }
    }
  }
})

test('모든 배속에서 재생 헤드가 시각 사이를 진행하며 마지막 위치와 한 행 제한을 지킨다', () => {
  for (const speed of speeds) {
    const half = advancePosition(24, 500/speed, speed, 168)
    assert.equal(half,24.5)
    assert.equal(advancePosition(half,500/speed,speed,168),25)
    assert.equal(advancePosition(167.9,3000,speed,168),168)
    assert.equal(advancePosition(24,5000,speed,168),25)
    assert.equal(advancePosition(24,-1,speed,168),24)
  }
  const paused=playback(toggle(initialPlayer),{type:'pause'})
  assert.equal(paused.seekVersion,initialPlayer.seekVersion)
  const sought=playback(paused,{type:'time',elapsed:paused.elapsed})
  assert.notEqual(sought.seekVersion,paused.seekVersion)
})
