import { createContext, useContext, useMemo, useState } from 'react'
import type { Mode, Scenario } from '../simulation/comparison'
import { calculate, change, prepare, controlState, type Control, type Edit, type ProfileKey } from '../simulation/dispatch'
import { profiles } from '../simulation/solarProfiles'

export function useExperiment(base: Scenario | null, hour: number, setup: boolean, pause: (at?: number) => void) {
  const [profile, setProfile] = useState<ProfileKey>('annual_mean')
  const [edits, setEdits] = useState<Edit[]>([])
  const presets = edits.filter(e => e.preset)
  const modified = edits.some(e => Boolean(e.preset) === setup)
  // 재생 프레임과 시점 이동은 이미 계산한 시간표를 읽는다.
  const data = useMemo(() => base && calculate(base, profile, edits), [base, profile, edits])
  function clear() { setEdits(previous => previous.filter(e => e.preset)) }
  function choose(next: ProfileKey) {
    pause()
    if (next !== profile) {
      setProfile(next)
      clear()
    }
  }
  return {
    data, hour, profile, setup, presets, modified, solar: profiles[profile], edits, choose, clear,
    clearAll: () => setEdits([]),
    reset: () => { pause(); if (setup) setEdits([]); else clear() },
    controls: (mode: Mode) => controlState(base!, profile, edits, mode, hour, setup),
    toggle(mode: Mode, key: Control, on: boolean) {
      // 선택을 확정한 화면의 시각을 정지와 변경 이력에 함께 사용한다.
      pause(hour)
      if (base) setEdits(previous => setup ? prepare(base, profile, previous, mode, key, on) :
        change(base, profile, previous, { mode, key, on, at: hour }))
    },
  }
}
export const Operation = createContext<ReturnType<typeof useExperiment> | null>(null)
export function useOperation() {
  const op = useContext(Operation)
  if (!op) throw Error('운전 조건이 없습니다.')
  return op
}
