import { useEffect, useReducer, useState, type Dispatch } from 'react'
import resultUrl from '../public/data/comparison.v2.json?url&no-inline'
import type { Comparison, Scenario } from './simulation/comparison'
import { loadComparison } from './simulation/load'
import { ExperimentControls } from './components/ExperimentControls'
import { selectHour, type HourView } from './simulation/selectors'
import { initialPlayer, playback, type Action, type Player } from './simulation/playback'
import { usePlayback } from './components/usePlayback'
import { ComparisonPanel } from './components/ComparisonPanel'
import { Timeline } from './components/Timeline'
import { Trends } from './components/Trends'
import { Header } from './components/Header'
import type { Theme } from './map/sites'
import { District } from './map/District'

type Status =
  | { phase: 'loading' }
  | { phase: 'failed'; reason: string }
  | { phase: 'ready'; data: Comparison }

type ScreenProps = { data: Scenario; view: HourView; theme: Theme; current: Player; dispatch: Dispatch<Action> }

function Screen({ data, view, theme, current, dispatch }: ScreenProps) {
  // 지도, 카드, 시간 막대 모두 하나의 사례와 구간을 사용한다.
  usePlayback(current, dispatch)
  const { id } = current
  function seek(elapsed: number) { dispatch({ type: 'time', elapsed }) }
  return (
    <>
      <div className="scene">
        <District onSeek={seek} data={data} view={view} theme={theme} />
        <ComparisonPanel id={id} data={data} view={view} onSeek={seek} playing={current.playing} />
      </div>
      <Timeline current={current} data={data} dispatch={dispatch} />
    </>
  )
}

export default function App() {
  const [current, dispatch] = useReducer(playback, initialPlayer)
  const [theme, setTheme] = useState<Theme>(() => {
    try { return localStorage.getItem('signalforge.theme') === 'night' ? 'night' : 'day' }
    catch { return 'day' }
  })
  function toggleTheme() {
    const next = theme === 'day' ? 'night' : 'day'
    setTheme(next)
    try { localStorage.setItem('signalforge.theme', next) }
    catch { /* 저장을 제한한 브라우저에서도 탭을 닫을 때까지 선택을 유지한다. */ }
  }
  const [status, setStatus] = useState<Status>({ phase: 'loading' })
  const [displayKey, setDisplayKey] = useState(0)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadComparison(resultUrl, controller.signal).then(data => {
      if (!controller.signal.aborted) setStatus({ phase: 'ready', data })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const reason = error instanceof SyntaxError ? '파일을 읽을 수 없습니다.'
        : error instanceof TypeError ? '파일 연결을 확인해 주세요.'
        : error instanceof Error ? error.message : '운전 자료를 확인해 주세요.'
      setStatus({ phase: 'failed', reason })
    })
    return () => controller.abort()
  }, [attempt])
  const data = status.phase === 'ready' ? status.data.cases[current.id] : null
  const view = data && selectHour(data, current.elapsed, current.pair)
  function reset() {
    dispatch({ type: 'reset' })
    // 지도와 시설 선택도 초기화하되 사용자가 선택한 주야간 테마는 유지한다.
    setDisplayKey(n => n + 1)
  }
  return (
    <main data-theme={theme} onClickCapture={event => {
      if ((event.target as Element).closest('[aria-haspopup="dialog"]')) dispatch({ type: 'pause' })
    }}>
      <Header reset={reset} night={theme === 'night'} toggle={toggleTheme}>
        <ExperimentControls current={current} changeCase={id => dispatch({ type: 'case', id })}
          changePair={pair => dispatch({ type: 'pair', pair })} />
        {data && view && <Trends id={current.id} data={data} view={view}
          onSeek={elapsed => dispatch({ type: 'time', elapsed })} />}
      </Header>
      {data && view ? <Screen key={displayKey} view={view} data={data} theme={theme}
        current={current} dispatch={dispatch} /> :
        <div className="notice">
          {status.phase !== 'failed' ? <p role="status">운전 결과를 확인하고 있습니다.</p> :
            <div role="alert">
              <h2>비교 결과를 표시할 수 없습니다.</h2>
              <p>{status.reason}</p>
              <button onClick={() => { setStatus({ phase: 'loading' }); setAttempt(n => n + 1) }}>다시 시도</button>
            </div>}
        </div>}
    </main>
  )
}
