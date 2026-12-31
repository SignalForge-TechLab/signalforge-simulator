import { useMemo } from 'react'
import type { Mode, Scenario } from '../simulation/comparison'
import { modeLabel, gridPeriods, pairs, type Selection } from '../simulation/selectors'
import { axisLimit, linePath, metrics, trend, supplyBands, type Metric } from '../simulation/trends'
import { kw } from '../map/power'

type Props = {
  data: Scenario; current: Selection; metric: Metric; mode: Mode; dual: boolean
  onMetric: (key: Metric) => void; onSeek: (hour: number) => void
}

export function TrendStrip({ data, current, onSeek, metric, onMetric, dual, mode: selected }: Props) {
  const { elapsed, pair } = current
  const { interval, unit } = metrics[metric]
  const { hours } = data
  const cursor = interval ? Math.min(elapsed, hours - 1) : elapsed
  const demand = data.timeline[Math.min(elapsed, hours - 1)]!.demand_kw
  // 그래프 경로는 실험·지표를 바꿀 때만 다시 만들고 재생 중에는 공통 시계로 위치만 바꾼다.
  const { runs, top } = useMemo(() => {
    const series = pairs[pair].map(mode => ({ mode, values: trend(data, mode, metric) }))
    const top = axisLimit(series.flatMap(run => run.values ?? []))
    return { top, runs: series.map(r => ({ ...r, path: r.values && linePath(r.values, interval, top) })) }
  }, [data, pair, metric, interval])
  const layers = useMemo(() => dual ? supplyBands(data, selected) : null, [dual, data, selected])
  const percent = (h: number) => h / hours * 100 + '%'
  const outage = gridPeriods(data).filter(p => !p.on).map(p =>
    <i className="strip-outage" key={p.start} style={{left:percent(p.start),width:percent(p.end-p.start)}}/>)
  function scrubber(name: string) {
    return <>
      <i className="strip-time"/>
      <input type="range" min="0" max={hours} step="1" value={elapsed} aria-label={name + ' 경과 시간'}
        aria-valuetext={elapsed + '시간 경과'} onChange={e => onSeek(e.currentTarget.valueAsNumber)}/>
    </>
  }
  const box = '0 0 ' + hours + ' 100'
  return <div className={dual ? 'strip dual' : 'strip'}>
    <div className="strip-labels">
      {dual ? <b>연료 잔량</b> : <select aria-label="작은 그래프 지표" value={metric} onChange={e => onMetric(e.target.value as Metric)}>
        {Object.entries(metrics).map(([k, option]) => <option key={k} value={k}>{option.name}</option>)}
      </select>}
      {runs.map(({mode, values}) => <span key={mode} className={'trace ' + mode}>
        {modeLabel(mode, pair === 'B1-B2')} {values ? kw(values[cursor]!) + ' ' + unit : '미사용'}</span>)}
      {layers ? <div className="band-key">
        <b>{modeLabel(selected, pair === 'B1-B2')} 공급원</b>
        {layers.bands.map(b => <span key={b.key}><i style={{background:b.color}}/>{b.name}</span>)}
        <strong>수요 {kw(demand)} kW</strong>
      </div> : <small>정전</small>}
    </div>
    <div className="strip-body">
      {outage}
      {runs.map(({mode,values,path}) => {
        if (!values || !path) return null
        const y = values[cursor]!
        const delta = interval ? 0 : (values[cursor+1] ?? y) - y
        return <div className={'trace ' + mode} key={mode}>
          <svg viewBox={box} preserveAspectRatio="none" aria-hidden="true">
            <path d={path} opacity=".25"/><path d={path} className="strip-played"/>
          </svg>
          <i className="strip-dot" style={{
            bottom:'calc(' + y/top*100 + '% + var(--fraction) * ' + delta/top*100 + '%)',
          }}/>
        </div>
      })}
      {scrubber('작은 그래프')}
    </div>
    {layers && <div className="strip-body demand-band" data-mode={selected}>
      {outage}
      {[false,true].map(played => <svg key={String(played)} className={played ? 'strip-played' : 'upcoming'}
        viewBox={box} preserveAspectRatio="none" aria-hidden="true">
        {layers.bands.map(b => <path key={b.key} d={b.path} style={{ fill:b.color }} />)}
        <path d={layers.demandPath} className="demand-line"/>
      </svg>)}
      {scrubber('수요 그래프')}
    </div>}
  </div>
}
