import type { Comparison } from '../simulation/comparison'
import type { HourView } from '../simulation/selectors'

const two = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const one = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function Result({ run, initial }: { run: HourView['A']; initial: number }) {
  const hybrid = run.mode === 'B1'
  return (
    <section className={hybrid ? 'result hybrid' : 'result'}>
      <div className="line">
        <h3><span className="mode">{run.mode}</span>{hybrid ? '마이크로그리드' : '발전기 단독'}</h3>
        <span className={run.short ? 'status warn' : 'status ok'}>{run.short ? '공급 부족' : '정상 공급'}</span>
      </div>
      <div className="line fuel"><span>연료 잔량</span><strong>{two.format(run.fuel)} <small>L</small></strong></div>
      <div className="track" aria-hidden="true"><div style={{ width: `${100 * run.fuel / initial}%` }} /></div>
      <dl>
        <div><dt>미공급량</dt><dd className={run.short ? 'warn' : ''}>{two.format(run.flow.unserved_kwh)} kWh</dd></div>
        <div><dt>ESS 잔량</dt><dd>{hybrid ? `${two.format(run.soc)} kWh` : '미사용'}</dd></div>
        <div><dt>첫 공급 부족까지</dt><dd>{run.held === null ? '종료까지 유지' : `${one.format(run.held)}시간`}</dd></div>
      </dl>
    </section>
  )
}

export function ComparisonPanel({ data, view }: { data: Comparison; view: HourView }) {
  const delta = view.A.held === null || view.B1.held === null ? null : view.B1.held - view.A.held
  return (
    <aside aria-labelledby="compare-title">
      <div className="line">
        <h2 id="compare-title">구역 현황</h2>
        <span className="status warn badge">외부망 정전</span>
      </div>
      <div className="line demand">
        <div>필수 전력 수요<strong>{two.format(view.demand.demand_kw)} <small>kW</small></strong></div>
        <span className="interval">{view.ended ? '직전' : '다음'} 1시간<br /><b>{view.index}~{view.index + 1}시간</b></span>
      </div>
      <div className="runs" aria-live="polite" aria-atomic="true">
        <Result run={view.A} initial={data.initial_fuel_l} />
        <Result run={view.B1} initial={data.initial_fuel_l} />
      </div>
      <div className="gain">
        <span>첫 공급 부족 시점 차이</span>
        <strong>{delta === null ? '비교 보류' : `${delta > 0 ? '+' : ''}${one.format(delta)}시간`}</strong>
      </div>
    </aside>
  )
}
