import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { advancePosition, playback, initialPlayer, speeds } from '../src/simulation/playback.ts'
import { selectHour } from '../src/simulation/selectors.ts'

const { cases } = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))
const tick = state => playback(state, { type: 'tick' })
const toggle = state => playback(state, { type: 'toggle' })
const finish = (state, completed = true) => playback(state, { type: 'introEnd', completed })

test('도입부는 0시간에서 대기하고 종료 후 1배속으로 한 번만 시작한다', () => {
  assert.equal(initialPlayer.elapsed, 0)
  assert.equal(initialPlayer.playing, false)
  assert.equal(tick(initialPlayer), initialPlayer)
  let state = finish(initialPlayer)
  assert.equal(state.playing, true)
  assert.equal(state.elapsed, 0)
  assert.equal(state.speed, 1)
  assert.equal(finish(state), state)
  const data = cases[state.id]
  // A와 B가 모두 공급하다가 A만 먼저 중단되는 과정을 실제 시계 순서대로 확인한다.
  for (let t = 0; t <= 24; t++) {
    const view = selectHour(data, state.elapsed, state.pair)
    assert.equal(state.elapsed, t)
    assert.equal(view.left.short, t === 24)
    assert.equal(view.right.short, false)
    state = tick(state)
  }
  const paused = playback(state, { type: 'pause' })
  assert.equal(finish(paused), paused)
  assert.deepEqual(playback(paused, { type: 'reset' }), initialPlayer)
})

test('지도 로딩 중 직접 조작했다면 늦은 도입부 종료 이벤트가 선택을 바꾸지 않는다', () => {
  for (const action of [{ type: 'time', elapsed: 0 }, { type: 'time', elapsed: 24 },
    { type: 'case', id: 'MAR2026' }, { type: 'pair', pair: 'A-B1' }, { type: 'pause' }]) {
    const picked = playback(initialPlayer, action)
    assert.equal(finish(picked), picked)
    assert.equal(picked.playing, false)
  }
  const running = toggle(initialPlayer)
  assert.equal(finish(running, false), running)
  const cancelled = finish(initialPlayer, false)
  assert.equal(cancelled.playing, false)
  assert.equal(finish(cancelled), cancelled)
  const stopped = toggle(running)
  assert.equal(finish(stopped), stopped)
  assert.equal(stopped.playing, false)
})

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
    assert.equal(tick(player).elapsed, 1)
    for (const action of [{ type: 'time', elapsed: 58 }, { type: 'pair', pair: 'A-B2' },
      { type: 'case', id: 'MAR2026' }, { type: 'pause' }, { type: 'reset' }]) {
      const paused = playback(player, action)
      assert.equal(paused.playing, false)
      assert.equal(tick(paused), paused)
    }
  }
  assert.throws(() => playback(initialPlayer, { type: 'speed', speed: 0 }), RangeError)
})

test('8배속에서 시간 갱신과 운전 변경이 겹쳐도 선택한 시각부터 멈춘다', () => {
  const march = playback(initialPlayer, { type: 'case', id: 'MAR2026' })
  const fast = playback(march, { type: 'speed', speed: 8 })
  // 마지막 구간에서도 96시간 종료 처리가 사용자가 고른 시각을 덮으면 안 된다.
  for (const at of [0, 30, 56, 95]) {
    const visible = toggle(playback(fast, { type: 'time', elapsed: at }))
    const edit = { type: 'pause', at }
    const pauseFirst = playback(visible, edit)
    const tickFirst = playback(tick(visible), edit)
    for (const stopped of [tick(pauseFirst), tickFirst]) {
      assert.equal(stopped.elapsed, at)
      assert.equal(stopped.playing, false)
      assert.equal(stopped.speed, 8)
      assert.equal(tick(stopped), stopped)
      assert.equal(tick(toggle(stopped)).elapsed, at + 1)
    }
    // 이미 같은 시간에 멈췄으면 재생 막대의 소수부를 유지한다.
    assert.equal(pauseFirst.seekVersion, visible.seekVersion)
    assert.equal(playback(pauseFirst, edit), pauseFirst)
  }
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
