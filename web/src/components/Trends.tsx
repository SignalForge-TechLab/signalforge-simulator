import { useRef, useState } from 'react'
import { experiments, type CaseId, type Scenario } from '../simulation/comparison'
import { modeLabel, chargingRule, gridPeriods, modeTitles, type HourView } from '../simulation/selectors'
import { axisLimit, linePath, metrics, trend, type Metric } from '../simulation/trends'
import { Icon } from './Icon'
import '../styles/trends.css'

type Props = { data: Scenario; id: CaseId; view: HourView; onSeek: (t: number) => void }
const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2, minimumFractionDigits: 2 })

export function Trends(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState(false)
  return <>
    <button className="trend-open" aria-label="상세 분석" title="상세 분석" aria-haspopup="dialog"
      onClick={() => { setOpened(true); dialog.current?.showModal() }}>
      <Icon name="chart" size={17} /><span>상세 분석</span>
    </button>
    <dialog ref={dialog} className="trends" aria-labelledby="trends-title" onClose={() => setOpened(false)}>
      <div className="line">
        <h2 id="trends-title">시간별 운전 비교</h2>
        <button aria-label="상세 분석 닫기" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </div>
      {opened && <Plot {...props} />}
    </dialog>
  </>
}

function Plot({ data, id, view, onSeek }: Props) {
  const [metric, setMetric] = useState<Metric>('fuel')
  const { hours } = data
  const { elapsed, index, left, right } = view
  const { unit, interval } = metrics[metric]
  const cursor = interval ? index : elapsed
  const position = (t: number) => t * 100 / hours + '%'
  const runs = [left, right].map(({ mode }) => ({ mode, values: trend(data, mode, metric) }))
  const values = runs.flatMap(run => run.values || [])
  const limit = axisLimit(values)
  const zeros = values.every(value => value === 0)
  const overlap = runs[0]!.values?.every((v, i) => v === runs[1]!.values?.[i])
  const current = interval ? index + '~' + (index + 1) + 'h' : elapsed + 'h'
  return <>
    <div className="trend-desc">{experiments[id].name} · 초기 연료 {data.fuel_hours}시간분 · 총 정전 {data.outage_hours}시간{left.mode === 'B1' ? ' · B 충전 방식 비교' : right.mode !== 'A' && ' · B 충전 ' + chargingRule[right.mode]}</div>
    <div className="metric-buttons" role="group" aria-label="비교 지표">
      {(Object.keys(metrics) as Metric[]).map(key =>
        <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
          {metrics[key].name}
        </button>)}
    </div>
    <div className="trend-values">
      {runs.map(({ mode, values }) => <div className={'series ' + mode} key={mode}>
        <span><i />{modeLabel(mode, left.mode === 'B1')} · {left.mode === 'B1' && mode !== 'A' ? chargingRule[mode] + ' 충전' : modeTitles[mode]}</span>
        <strong>{values ? number.format(values[cursor]!) : '미사용'} {values && <small>{unit}</small>}</strong>
      </div>)}
    </div>
    <div className="line plot-heading">
      <b>{current} · {view.gridOn ? '외부망 연결' : '외부망 정전'}</b>
      <span><i />정전 구간</span>
    </div>
    <div className="plot">
      <div className="chart-body" aria-hidden="true">
        {gridPeriods(data).filter(p => !p.on).map(p =>
          <span className="band" key={p.start} style={{ left: position(p.start), width: position(p.end - p.start) }} />)}
        {[0, 0.25, 0.5, 0.75, 1].map(y => <div key={y} className="tick-y" style={{ bottom: y * 100 + '%' }}>
          <span>{(limit * y).toLocaleString('ko-KR')}</span>
        </div>)}
        {Array.from({ length: hours / 24 + 1 }, (_, day) => <span className="tick-x" key={day}
          style={{ left: position(day * 24) }}>{day * 24}h</span>)}
        <svg viewBox={'0 0 ' + hours + ' 100'} preserveAspectRatio="none">
          {runs.map(({ mode, values }, i) => values && <path key={mode} className={mode}
            d={linePath(values, interval, limit)} fill="none" stroke="var(--series)"
            strokeWidth={i ? 2.6 : 3} strokeDasharray={i ? '7 4' : undefined} vectorEffect="non-scaling-stroke" />)}
        </svg>
        <span className="cursor" style={{ left: position(interval ? index + .5 : elapsed) }} />
        {runs.map(({ mode, values }) => values && <i key={mode} className={'point ' + mode} style={{
          left: position(interval ? index + .5 : elapsed), bottom: values[cursor]! * 100 / limit + '%',
        }} />)}
      </div>
      <input type="range" min={0} max={hours} value={elapsed} step={1} aria-label="상세 분석 경과 시간"
        aria-valuetext={elapsed + '시간 경과'} onChange={e => onSeek(e.target.valueAsNumber)} />
    </div>
    <div className="plot-control">
      <button disabled={!elapsed} aria-label="그래프 1시간 전" onClick={() => onSeek(elapsed - 1)}><Icon name="left" /></button>
      <strong>{elapsed} / {hours}h</strong>
      <button disabled={elapsed === hours} aria-label="그래프 1시간 후" onClick={() => onSeek(elapsed + 1)}><Icon name="right" /></button>
    </div>
    <p className="plot-note">{zeros ? '두 조건 모두 이 기간에 해당 전력량이 없습니다. ' :
      overlap ? '두 조건의 값이 같아 선이 겹칩니다. ' : ''}
      {interval ? '각 구간의 한 시간 합계이며 종료 시에는 직전 구간을 표시합니다.' : '각 시점의 잔량을 한 시간 간격으로 연결했습니다.'}
      {' '}그래프를 누르거나 끌어 선택한 시각은 지도에도 적용됩니다.</p>
  </>
}
