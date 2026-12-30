import { useEffect, useState } from 'react'
import resultUrl from '../public/data/comparison.v1.json?url&no-inline'
import type { Comparison } from './simulation/comparison'
import { loadComparison } from './simulation/load'
import { selectHour } from './simulation/selectors'
import { ComparisonPanel } from './components/ComparisonPanel'
import { Timeline } from './components/Timeline'
import { Header } from './components/Header'
import type { Theme } from './map/sites'
import { District } from './map/District'

type Status =
  | { phase: 'loading' }
  | { phase: 'failed'; reason: string }
  | { phase: 'ready'; data: Comparison }

function Screen({ data, theme }: { data: Comparison; theme: Theme }) {
  // 좌우 결과와 시설 레이블은 모두 같은 경과 시각을 조회한다.
  const [elapsed, setElapsed] = useState(24)
  const view = selectHour(data, elapsed)
  return (
    <>
      <div className="scene">
        <District data={data} view={view} theme={theme} />
        <ComparisonPanel data={data} view={view} />
      </div>
      <Timeline elapsed={elapsed} total={data.hours} setElapsed={setElapsed} />
    </>
  )
}

export default function App() {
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
      <Header night={theme === 'night'} toggle={toggleTheme} />
      {status.phase === 'ready' ? <Screen data={status.data} theme={theme} /> :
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
