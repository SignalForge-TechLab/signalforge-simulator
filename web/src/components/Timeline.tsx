import { usePlayback } from './usePlayback'
import { TrendStrip } from './TrendStrip'
import type { Metric } from '../simulation/trends'
import './strip.css'
import { useState, type Dispatch } from 'react'
import { speeds, type Action, type Player } from '../simulation/playback'
import type { Scenario } from '../simulation/comparison'
import { gridPeriods } from '../simulation/selectors'
import { Icon } from './Icon'

type Props = { current: Player; data: Scenario; dispatch: Dispatch<Action> }

export function Timeline({ current, data, dispatch }: Props) {
  const [expand, setExpand] = useState(false)
  const [metric, setMetric] = useState<Metric>('fuel')
  const { playing, speed, elapsed } = current
  function setElapsed(elapsed: number) { dispatch({ type: 'time', elapsed }) }
  const total = data.hours
  const slider = usePlayback(current, total, dispatch)
  const playLabel = playing ? '일시정지' : elapsed === total ? '처음부터 다시 재생' : '재생'
  const ticks = Array.from({ length: total / 24 + 1 }, (_, i) => i * 24)
  const periods = gridPeriods(data)
  return (
    <footer className={expand ? 'expanded' : ''}>
      <div className="transport">
        <button className="play" aria-label={playLabel} title={playLabel + ' (Space)'}
          onClick={() => dispatch({ type: 'toggle' })}>
          <Icon name={playing ? 'pause' : elapsed === total ? 'reset' : 'play'} size={22} />
        </button>
        <label className="speed">
          <select aria-label="재생 속도" title="1배속은 1초에 1시간입니다" value={speed}
            onChange={e => dispatch({ type: 'speed', speed: Number(e.currentTarget.value) as Player['speed'] })}>
            {speeds.map(x => <option key={x} value={x}>{x}×</option>)}
          </select>
          <Icon name="down" size={13} />
        </label>
      </div>
      <div className="elapsed">
        <label htmlFor="elapsed">{elapsed === total ? '관찰 종료' : '경과 시간'}</label>
        <output htmlFor="elapsed">{elapsed}<small> / {total} h</small></output>
      </div>
      <div className="slider" ref={slider}>
        {expand && <TrendStrip current={current} data={data} metric={metric} onMetric={setMetric} onSeek={setElapsed}/>}
        {periods.length > 1 && <div className="periods" role="group" aria-label="외부망 구간 시작으로 이동">
          {periods.map(({ start, end, on }) => {
            const title = (on ? '연결' : '정전') + ' ' + start + '~' + end + '시간'
            return <button key={start} className={on ? 'connected' : 'outage'}
              title={title} aria-label={title + ' 시작으로 이동'} onClick={() => setElapsed(start)}
              style={{ flex: end - start }} />
          })}
        </div>}
        <div className="scrubber">
          <div className="rail" aria-hidden="true"><i/><b/></div>
          <input id="elapsed" type="range" min="0" max={total} step="1" value={elapsed}
            aria-valuetext={elapsed + '시간 경과'}
            onChange={event => setElapsed(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="ticks" aria-hidden="true">
          {ticks.map(t => <span key={t} className={elapsed === t ? 'active' : ''}
            style={{ left: 100 * t / total + '%' }}>{t}h</span>)}
        </div>
      </div>
      <nav aria-label="시간 이동">
        <button className="strip-switch" aria-pressed={expand} title="작은 그래프" aria-label="작은 그래프"
          onClick={() => setExpand(!expand)}><Icon name="chart" size={15}/><span>그래프</span></button>
        {periods.length > 1 && <div className="legend"><span className="outage">정전</span><span className="connected">연결</span></div>}
        <button aria-label="시작 시점" title="0시간" disabled={!elapsed} onClick={() => setElapsed(0)}><Icon name="first" /></button>
        <button aria-label="1시간 전" disabled={!elapsed} onClick={() => setElapsed(elapsed - 1)}><Icon name="left" /></button>
        <button className="jump" aria-label="24시간 경과로 이동" onClick={() => setElapsed(24)}><Icon name="clock" />24시간</button>
        <button aria-label="1시간 후" disabled={elapsed === total} onClick={() => setElapsed(elapsed + 1)}><Icon name="right" /></button>
        <button aria-label="종료 시점" title="관찰 종료" disabled={elapsed === total} onClick={() => setElapsed(total)}><Icon name="last" /></button>
      </nav>
    </footer>
  )
}
