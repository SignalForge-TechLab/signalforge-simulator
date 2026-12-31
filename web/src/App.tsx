import { useCallback, useEffect, useReducer, useState, type Dispatch } from 'react'
import resultUrl from '../public/data/comparison.v2.json?url&no-inline'
import type { Comparison, Scenario } from './simulation/comparison'
import { loadComparison } from './simulation/load'
import { ExperimentControls } from './components/ExperimentControls'
import { selectHour, type HourView } from './simulation/selectors'
import { initialPlayer, playback, type Action, type Player } from './simulation/playback'
import { ComparisonPanel } from './components/ComparisonPanel'
import { Timeline } from './components/Timeline'
import { Trends } from './components/Trends'
import { Header } from './components/Header'
import type { Lighting } from './map/power'
import { District } from './map/District'

type Status =
  | { phase: 'loading' }
  | { phase: 'failed'; reason: string }
  | { phase: 'ready'; data: Comparison }

type ScreenProps = { data: Scenario; view: HourView; capacity: number; lighting: Lighting; current: Player; dispatch: Dispatch<Action> }

function Screen({ data, view, capacity, lighting, current, dispatch }: ScreenProps) {
  // 지도, 카드, 시간 막대 모두 하나의 사례와 구간을 사용한다.
  const { id } = current
  // 지도 테마나 패널이 바뀌어도 도입부의 애니메이션을 처음부터 다시 만들지 않는다.
  const onIntroEnd = useCallback((completed: boolean) => {
    dispatch({ type: 'introEnd', completed })
  }, [dispatch])
  function seek(elapsed: number) { dispatch({ type: 'time', elapsed }) }
  return (
    <>
      <div className="scene">
        <District running={current.playing} awaitingIntro={current.awaitingIntro} onIntroEnd={onIntroEnd}
          onPause={() => dispatch({ type: 'pause' })}
          frameMs={current.playing ? 1000 / current.speed : 300} onSeek={seek} data={data} view={view} lighting={lighting} />
        <ComparisonPanel capacity={capacity} id={id} data={data} view={view} onSeek={seek} playing={current.playing} />
      </div>
      <Timeline current={current} data={data} dispatch={dispatch} />
    </>
  )
}

export default function App() {
  const [current, dispatch] = useReducer(playback, initialPlayer)
  const [lighting, setLighting] = useState<Lighting>('auto')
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
  const capacity = status.phase === 'ready' ? status.data.ess_capacity_kwh : 0
  const data = status.phase === 'ready' ? status.data.cases[current.id] : null
  const view = data && selectHour(data, current.elapsed, current.pair)
  function reset() {
    dispatch({ type: 'reset' })
    setLighting('auto')
    setDisplayKey(n => n + 1)
  }
  return (
    <main onClickCapture={event => {
      if ((event.target as Element).closest('[aria-haspopup="dialog"]')) dispatch({ type: 'pause' })
    }}>
      <Header reset={reset} lighting={lighting} onLighting={setLighting}>
        <ExperimentControls current={current} changeCase={id => dispatch({ type: 'case', id })}
          changePair={pair => dispatch({ type: 'pair', pair })} />
        {data && view && <Trends id={current.id} data={data} view={view}
          onSeek={elapsed => dispatch({ type: 'time', elapsed })} />}
      </Header>
      {data && view ? <Screen capacity={capacity} key={displayKey} view={view} data={data} lighting={lighting}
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
