import { usePlayback } from './usePlayback'
import { TrendStrip } from './TrendStrip'
import type { Metric } from '../simulation/trends'
import './strip.css'
import { useState, type Dispatch } from 'react'
import { speeds, type Action, type Player } from '../simulation/playback'
import type { Scenario, Mode } from '../simulation/comparison'
import { gridPeriods } from '../simulation/selectors'
import { useDisclosure, FoldButton } from './Disclosure'
import { Icon } from './Icon'
import { ChoicePicker } from './ChoicePicker'
import { SpeedArt } from './ChoiceArt'

// 목표 재생 속도를 표시한다. 실제 시간 진행은 기존 재생 시계에서 한 번만 계산한다.
const speedItems = speeds.map((rate, index) => ({
  key: String(rate),
  label: rate + '배속' + (rate === 1 ? ' · 기본' : ''),
  detail: '1초에 ' + (rate < 1 ? rate * 60 + '분' : rate + '시간'),
  art: <SpeedArt index={index} count={speeds.length}/>,
  tone: rate <= 1 ? 'blue' as const : rate <= 2 ? 'green' as const : 'amber' as const,
}))

type Graph = 'none' | 'single' | 'dual'
type Props = { mode: Mode; current: Player; data: Scenario; dispatch: Dispatch<Action> }

export function Timeline({ current, data, mode, dispatch }: Props) {
  const [graph, setGraph] = useState<Graph>('none')
  const panel = useDisclosure('재생 바')
  const expand = panel.expanded && graph !== 'none'
  const [metric, setMetric] = useState<Metric>('fuel')
  const { playing, speed, elapsed } = current
  function setElapsed(elapsed: number) { dispatch({ type: 'time', elapsed }) }
  const total = data.hours
  const slider = usePlayback(current, total, dispatch)
  const playLabel = playing ? '일시정지' : elapsed === total ? '처음부터 다시 재생' : '재생'
  const ticks = Array.from({ length: total / 24 + 1 }, (_, i) => i * 24)
  const periods = gridPeriods(data)
  return (
    <footer data-compact={!panel.expanded} data-graph={graph} className={expand ? 'expanded' : ''}>
      <div className="transport">
        <button className="play" aria-label={playLabel} title={playLabel + ' (Space)'}
          onClick={() => dispatch({ type: 'toggle' })}>
          <Icon name={playing ? 'pause' : elapsed === total ? 'reset' : 'play'} size={22} />
        </button>
        <ChoicePicker kind="speed" title="재생 배속" hint="시뮬레이션 시간" value={String(speed)}
          items={speedItems} onSelect={key => dispatch({ type:'speed', speed:Number(key) as Player['speed'] })}>
          <span>{speed}×</span>
        </ChoicePicker>
      </div>
      <div className="elapsed">
        <label htmlFor="elapsed">{elapsed === total ? '관찰 종료' : '경과 시간'}</label>
        <output htmlFor="elapsed">{elapsed}<small> / {total} h</small></output>
      </div>
      <div className="slider" ref={slider} id={panel.id}>
        {expand && <TrendStrip current={current} data={data} mode={mode} dual={graph === 'dual'}
          metric={graph === 'dual' ? 'fuel' : metric} onMetric={setMetric} onSeek={setElapsed}/>}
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
        <label className="strip-switch" title="시간 막대 위 그래프 선택">
          <Icon name="chart" size={15}/>
          <select aria-label="그래프 표시" value={graph} onChange={e => setGraph(e.target.value as Graph)}>
            <option value="none">그래프 없음</option>
            <option value="single">한 줄</option>
            <option value="dual">두 줄</option>
          </select>
          <Icon name="down" size={12}/>
        </label>
        {periods.length > 1 && <div className="legend"><span className="outage">정전</span><span className="connected">연결</span></div>}
        <button aria-label="시작 시점" title="0시간" disabled={!elapsed} onClick={() => setElapsed(0)}><Icon name="first" /></button>
        <button aria-label="1시간 전" disabled={!elapsed} onClick={() => setElapsed(elapsed - 1)}><Icon name="left" /></button>
        <button className="jump" aria-label="24시간 경과로 이동" onClick={() => setElapsed(24)}><Icon name="clock" />24시간</button>
        <button aria-label="1시간 후" disabled={elapsed === total} onClick={() => setElapsed(elapsed + 1)}><Icon name="right" /></button>
        <button aria-label="종료 시점" title="관찰 종료" disabled={elapsed === total} onClick={() => setElapsed(total)}><Icon name="last" /></button>
      </nav>
      <FoldButton panel={panel} bottom/>
    </footer>
  )
}
