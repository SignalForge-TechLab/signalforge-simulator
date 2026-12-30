import { useEffect, useReducer, useState } from 'react'
import resultUrl from '../public/data/comparison.v2.json?url&no-inline'
import type { Comparison } from './simulation/comparison'
import { loadComparison } from './simulation/load'
import { ExperimentControls } from './components/ExperimentControls'
import { initialSelection, selection, selectHour, type Selection } from './simulation/selectors'
import { ComparisonPanel } from './components/ComparisonPanel'
import { Timeline } from './components/Timeline'
import { Header } from './components/Header'
import type { Theme } from './map/sites'
import { District } from './map/District'

type Status =
  | { phase: 'loading' }
  | { phase: 'failed'; reason: string }
  | { phase: 'ready'; data: Comparison }

type ScreenProps = { results: Comparison; theme: Theme; current: Selection; setElapsed: (hour: number) => void }

function Screen({ results, theme, current, setElapsed }: ScreenProps) {
  // 지도, 카드, 시간 막대 모두 하나의 사례와 구간을 사용한다.
  const { id, elapsed, pair } = current
  const data = results.cases[id]
  const view = selectHour(data, elapsed, pair)
  return (
    <>
      <div className="scene">
        <District data={data} view={view} theme={theme} />
        <ComparisonPanel id={id} data={data} view={view} />
      </div>
      <Timeline elapsed={elapsed} data={data} setElapsed={setElapsed} />
    </>
  )
}

export default function App() {
  const [current, dispatch] = useReducer(selection, initialSelection)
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
  return (
    <main data-theme={theme}>
      <Header night={theme === 'night'} toggle={toggleTheme}>
        <ExperimentControls current={current} changeCase={id => dispatch({ type: 'case', id })}
          changePair={pair => dispatch({ type: 'pair', pair })} />
      </Header>
      {status.phase === 'ready' ? <Screen results={status.data} theme={theme}
        current={current} setElapsed={elapsed => dispatch({ type: 'time', elapsed })} /> :
        <div className="notice">
          {status.phase === 'loading' ? <p role="status">운전 결과를 확인하고 있습니다.</p> :
            <div role="alert">
              <h2>비교 결과를 표시할 수 없습니다.</h2>
              <p>{status.reason}</p>
              <button onClick={() => { setStatus({ phase: 'loading' }); setAttempt(n => n + 1) }}>다시 시도</button>
            </div>}
        </div>}
    </main>
  )
}
