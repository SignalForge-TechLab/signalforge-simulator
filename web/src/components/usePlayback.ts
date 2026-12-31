import { useEffect, useLayoutEffect, useRef, type Dispatch } from 'react'
import { advancePosition, type Action, type Player } from '../simulation/playback'

export function usePlayback(
  { playing, speed, elapsed, seekVersion }: Player, hours: number, dispatch: Dispatch<Action>,
) {
  const slider = useRef<HTMLDivElement>(null)
  const clock = useRef({ position: elapsed, seekVersion, previous: 0 })

  // 지도와 수치는 정수 시각에서만 갱신한다. 매 프레임에는 시간 막대와 작은 그래프만 그린다.
  useLayoutEffect(() => {
    const track = slider.current!
    const c = clock.current
    if (c.seekVersion !== seekVersion || Math.floor(c.position) !== elapsed) {
      c.position = elapsed
      c.seekVersion = seekVersion
      c.previous = 0
    }
    function paint() {
      track.style.setProperty('--ratio', String(c.position / hours))
      track.style.setProperty('--fraction', String(c.position % 1))
    }
    paint()
    if (!playing) {
      c.previous = 0
      return
    }
    let id: number
    c.previous ||= performance.now()
    function pause() { dispatch({ type: 'pause' }) }
    function frame(now: number) {
      if (document.hidden || document.querySelector('dialog[open]')) return pause()
      c.position = advancePosition(c.position, now - c.previous, speed, hours)
      c.previous = now
      // tick 후 다음 layout effect가 새 행과 같은 프레임에 위치를 맞춘다.
      if (Math.floor(c.position) > elapsed) return dispatch({ type: 'tick' })
      paint()
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    document.addEventListener('visibilitychange', pause)
    return () => {
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, speed, elapsed, seekVersion, hours, dispatch])

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey
        || event.defaultPrevented || document.querySelector('dialog[open]')) return
      if ((event.target as Element | null)?.closest('button,input,select,a,textarea,[contenteditable]')) return
      event.preventDefault()
      dispatch({ type: 'toggle' })
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  }, [dispatch])
  return slider
}
