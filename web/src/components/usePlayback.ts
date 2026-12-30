import { useEffect, type Dispatch } from 'react'
import type { Action, Player } from '../simulation/playback'

export function usePlayback({ playing, speed }: Player, dispatch: Dispatch<Action>) {
  useEffect(() => {
    if (!playing) return
    function pause() { dispatch({ type: 'pause' }) }
    const id = window.setInterval(() => {
      if (document.hidden || document.querySelector('dialog[open]')) pause()
      else dispatch({ type: 'tick' })
    }, 1000 / speed)
    document.addEventListener('visibilitychange', pause)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, speed, dispatch])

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
}
