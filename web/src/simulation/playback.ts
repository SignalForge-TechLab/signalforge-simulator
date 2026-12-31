import { experiments } from './comparison.ts'
import { initialSelection, selection, type Selection, type SelectionAction } from './selectors.ts'

export const speeds = [0.5, 1, 2, 4, 8] as const
type Speed = typeof speeds[number]
export type Player = Selection & { playing: boolean; awaitingIntro: boolean; speed: Speed; seekVersion: number }
export type Action = SelectionAction
  | { type: 'toggle' | 'tick' | 'reset' }
  | { type: 'pause'; at?: number }
  | { type: 'begin'; skipIntro: boolean }
  | { type: 'introEnd'; completed: boolean }
  | { type: 'speed'; speed: Speed }

export const initialPlayer: Player = {
  ...initialSelection, playing: false, awaitingIntro: true, speed: 1, seekVersion: 0,
}

// 1배속은 실제 1초에 모의 1시간이다. 느린 기기에서도 행을 건너뛰지 않는다.
export function playback(state: Player, action: Action): Player {
  const end = experiments[state.id].hours
  switch (action.type) {
    case 'reset': return initialPlayer
    case 'begin':
      return { ...state, elapsed: 0, awaitingIntro: !action.skipIntro, playing: action.skipIntro, seekVersion: state.seekVersion + 1 }
    // 첫 진입과 명시적인 초기화에서만 한 번 허용한다. 0시간으로 직접
    // 이동하거나 다시 보기를 마쳐도 지연된 완료 이벤트가 재생을 켜면 안 된다.
    case 'introEnd':
      return state.awaitingIntro ? { ...state, awaitingIntro: false, playing: action.completed } : state
    case 'pause':
      // 선택 직전에 예약된 tick이 먼저 처리돼도 운전 변경과 같은 시간에 멈춘다.
      // 실제로 시간이 넘어간 경우에만 재생 헤드를 되돌려 일반 정지의 소수부는 유지한다.
      if (action.at !== undefined && state.elapsed !== action.at) {
        return playback(state, { type: 'time', elapsed: action.at })
      }
      return state.playing || state.awaitingIntro ? { ...state, awaitingIntro: false, playing: false } : state
    case 'toggle':
      return { ...state, awaitingIntro: false, playing: !state.playing, elapsed: state.elapsed === end ? 0 : state.elapsed }
    case 'speed':
      if (!speeds.includes(action.speed)) throw new RangeError('지원하지 않는 배속입니다.')
      return { ...state, speed: action.speed }
    case 'tick': {
      // 사용자가 수동 조작한 직후 늦게 도착한 타이머는 무시한다.
      if (!state.playing) return state
      const elapsed = Math.min(end, state.elapsed + 1)
      return { ...state, elapsed, playing: elapsed < end }
    }
    case 'pair':
    case 'case':
    case 'time':
      return { ...state, ...selection(state, action), awaitingIntro: false, playing: false, seekVersion: state.seekVersion + 1 }
  }
}

// 프레임 간격이 길어져도 한 번에 한 행까지만 전진한다. 소수부는 재생 헤드 전용이다.
export function advancePosition(position: number, deltaMs: number, speed: Speed, hours: number) {
  return Math.min(hours, position + Math.min(1, Math.max(0, deltaMs) * speed / 1000))
}
