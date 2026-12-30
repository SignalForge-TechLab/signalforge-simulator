import type { Scenario } from '../simulation/comparison'
import { configuration, gridPeriods, pairs, type Selection } from '../simulation/selectors'
import { axisLimit, linePath, metrics, trend, type Metric } from '../simulation/trends'
import { kw } from '../map/power'

// 상세 분석과 같은 꺾은선·계단 함수를 사용한다. 각 시점 값은 정확한 행을 그대로 읽는다.
type Props = {
  data: Scenario; current: Selection; metric: Metric
  onMetric: (key: Metric) => void; onSeek: (hour: number) => void
}

export function TrendStrip({ data, current, onSeek, metric, onMetric }: Props) {
  const { elapsed, pair } = current
  const { interval, unit } = metrics[metric]
  const { hours } = data
  const cursor = interval ? Math.min(elapsed, hours - 1) : elapsed
  const runs = pairs[pair].map(mode => ({ mode, values: trend(data, mode, metric) }))
  const top = axisLimit(runs.flatMap(run => run.values ?? []))
  const percent = (h: number) => h / hours * 100 + '%'
  return <div className="strip">
    <div className="strip-labels">
      <select aria-label="작은 그래프 지표" value={metric} onChange={e => onMetric(e.target.value as Metric)}>
        {Object.entries(metrics).map(([k, option]) => <option key={k} value={k}>{option.name}</option>)}
      </select>
      {runs.map(({mode, values}) => <span key={mode} className={'trace ' + mode}>
        {configuration(mode)} {values ? kw(values[cursor]!) + ' ' + unit : '미사용'}</span>)}
      <small>정전</small>
    </div>
    <div className="strip-body">
      {gridPeriods(data).filter(p => !p.on).map(p =>
        <i className="strip-outage" key={p.start} style={{left:percent(p.start),width:percent(p.end-p.start)}}/>)}
      {runs.map(({mode,values}) => {
        if (!values) return null
        const y = values[cursor]!
        const delta = interval ? 0 : (values[cursor+1] ?? y) - y
        const d = linePath(values, interval, top)
        return <div className={'trace ' + mode} key={mode}>
          <svg viewBox={'0 0 ' + hours + ' 100'} preserveAspectRatio="none" aria-hidden="true">
            <path d={d} opacity=".25"/><path d={d} className="strip-played"/>
          </svg>
          <i className="strip-dot" style={{
            bottom:'calc(' + y/top*100 + '% + var(--fraction) * ' + delta/top*100 + '%)',
          }}/>
        </div>
      })}
      <i className="strip-time"/>
      <input type="range" min="0" max={hours} step="1" value={elapsed} aria-label="작은 그래프 경과 시간"
        aria-valuetext={elapsed + '시간 경과'} onChange={e => onSeek(e.currentTarget.valueAsNumber)}/>
    </div>
  </div>
}
