import type { Scenario } from '../simulation/comparison'
import { gridPeriods } from '../simulation/selectors'
import { Icon } from './Icon'

type Props = { elapsed: number; data: Scenario; setElapsed: (hour: number) => void }

export function Timeline({ elapsed, data, setElapsed }: Props) {
  const total = data.hours
  const ticks = Array.from({ length: total / 24 + 1 }, (_, i) => i * 24)
  const periods = gridPeriods(data)
  return (
    <footer>
      <div className="elapsed">
        <label htmlFor="elapsed">{elapsed === total ? '관찰 종료' : '경과 시간'}</label>
        <output htmlFor="elapsed">{elapsed}<small> / {total} h</small></output>
      </div>
      <div className="slider">
        {periods.length > 1 && <div className="periods" role="group" aria-label="외부망 구간 시작으로 이동">
          {periods.map(({ start, end, on }) => {
            const title = (on ? '연결' : '정전') + ' ' + start + '~' + end + '시간'
            return <button key={start} className={on ? 'connected' : 'outage'}
              title={title} aria-label={title + ' 시작으로 이동'} onClick={() => setElapsed(start)}
              style={{ flex: end - start }} />
          })}
        </div>}
        <input id="elapsed" type="range" min="0" max={total} step="1" value={elapsed}
          aria-valuetext={elapsed + '시간 경과'}
          style={{ backgroundSize: elapsed / total * 100 + '% 6px, 100% 6px' }}
          onChange={event => setElapsed(event.currentTarget.valueAsNumber)} />
        <div className="ticks" aria-hidden="true">
          {ticks.map(t => <span key={t} className={elapsed === t ? 'active' : ''}
            style={{ left: 100 * t / total + '%' }}>{t}h</span>)}
        </div>
      </div>
      <nav aria-label="시간 이동">
        {periods.length > 1 && <div className="legend"><span className="outage">정전</span><span className="connected">연결</span></div>}
        <button aria-label="1시간 전" disabled={!elapsed} onClick={() => setElapsed(elapsed - 1)}><Icon name="left" /></button>
        <button className="jump" aria-label="24시간 경과로 이동" onClick={() => setElapsed(24)}><Icon name="clock" />24시간</button>
        <button aria-label="1시간 후" disabled={elapsed === total} onClick={() => setElapsed(elapsed + 1)}><Icon name="right" /></button>
      </nav>
    </footer>
  )
}
