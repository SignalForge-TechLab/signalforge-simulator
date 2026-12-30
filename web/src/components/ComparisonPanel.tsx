import { useRef } from 'react'
import { experiments, type CaseId, type Scenario } from '../simulation/comparison'
import { gridPeriods, modeTitles, periodComparison, type HourView, type SelectedRun } from '../simulation/selectors'
import { gridState } from '../simulation/mix'
import { kw, powerFlow } from '../map/power'
import './reserves.css'
import { Icon } from './Icon'

const two = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const one = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signed = (n: number) => (n > 0 ? '+' : '') + one.format(n)
const held = (run: SelectedRun) => run.held === null ? '종료까지 유지' : one.format(run.held) + '시간'
const ess = (run: SelectedRun, amount: number) => run.mode === 'A' ? '미사용' : two.format(amount) + ' kWh'
type Props = { data: Scenario; view: HourView; id: CaseId }

type Seek = { onSeek: (hour: number) => void }
type ResultProps = Seek & { run: SelectedRun; initial: number; capacity: number }

function Result({ run, initial, capacity, onSeek }: ResultProps) {
  const { state, label, charge, battery, loads } = powerFlow(run.flow)
  const fuelPct = Math.min(100, 100 * run.fuel / initial)
  const socPct = capacity > 0 ? Math.min(100, 100 * run.soc / capacity) : 0
  const noESS = run.mode === 'A'
  const action = battery === '충전' ? '▲ 충전 ' + kw(charge) + ' kW'
    : battery === '방전' ? '▼ 방전 ' + kw(loads.ess) + ' kW' : '대기'
  return (
    <section className={'result ' + run.mode} data-state={state}>
      <div className="line">
        <h3><span className="mode">{run.mode}</span>{modeTitles[run.mode]}</h3>
        <span className="status">{label}</span>
      </div>
      <div className="reserves">
        <div className="fuel" data-empty={run.fuel <= 1e-6}>
          <div className="meter-title"><b>연료</b><span>{Math.round(fuelPct)}%</span></div>
          <strong title={two.format(run.fuel) + ' L'}>{kw(run.fuel)} <small>L</small></strong>
          <div className="track" aria-hidden="true"><div style={{ transform: 'scaleX(' + fuelPct / 100 + ')' }} /></div>
        </div>
        <div className="storage">
          <div className="meter-title"><b>ESS</b>
            {!noESS && <span data-action={battery}>{action}</span>}
          </div>
          <strong title={noESS ? 'ESS 미사용' : ess(run, run.soc) + ' / ' + capacity + ' kWh'}>
            {noESS ? '없음' : <>{kw(run.soc)} <small>kWh</small></>}
          </strong>
          <div className="track" aria-hidden="true"><div style={{ transform: 'scaleX(' + socPct / 100 + ')' }} /></div>
        </div>
      </div>
      <dl>
        <div><dt>첫 공급 부족까지</dt><dd>{run.firstShortage < 0 ? held(run) :
          <button className="shortage" aria-label={run.mode + ' 첫 공급 부족 구간으로 이동'}
            title={run.firstShortage + '시간 구간으로 이동'} onClick={() => onSeek(run.firstShortage)}>
            {held(run)}<Icon name="right" size={13} />
          </button>}</dd></div>
        {run.short && <div className="missing"><dt>지금 못 보내는 전력</dt>
          <dd title={two.format(run.flow.unserved_kwh) + ' kWh'}>{kw(run.flow.unserved_kwh)} kW</dd></div>}
      </dl>
    </section>
  )
}

function Summary({ data, view, id }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { left, right } = view
  const { heldDelta, fuelSaved, shareDelta } = periodComparison(view)
  const hasGridCharge = right.mode === 'B2' && data.outage_hours < data.hours
  const same = left.mode === 'B1' && data.outage_hours === data.hours
  // 첫 부족 시각이 한쪽에서만 관찰되면 공급률 차이, 양쪽 모두 없으면 연료 차이를 쓴다.
  const [label, metric] = same ? ['연속 정전 · 외부 충전 없음', '동일']
    : heldDelta !== null ? ['첫 공급 부족 시점 차이', signed(heldDelta) + '시간']
    : left.held === null && right.held === null
      ? [right.mode + ' 연료 ' + (fuelSaved < 0 ? '추가 사용' : '절감량'), two.format(Math.abs(fuelSaved)) + ' L']
      : ['정전 중 공급률 차이', signed(shareDelta) + '%p']
  const rows: [string, (run: SelectedRun) => string][] = [
    ['첫 공급 부족까지', held],
    ['정전 중 공급률', r => two.format(r.totals.served_share * 100) + '%'],
    ['미공급량', r => two.format(r.totals.unserved_kwh) + ' kWh'],
    ['연료 사용량', r => two.format(r.totals.fuel_used_l) + ' L'],
    ['종료 시 ESS', r => ess(r, r.finalSoc)],
    ['외부 충전량', r => two.format(r.totals.grid_charge_kwh) + ' kWh'],
    ['마지막 정전 이후 외부 충전', r => two.format(r.totals.post_outage_grid_charge_kwh) + ' kWh'],
  ]
  return <>
    <button className="gain" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
      <span><span>{data.hours}시간 전체 결과 <Icon name="right" size={13} /></span>{label}</span>
      <strong>{metric}</strong>
    </button>
    {hasGridCharge && <div className="grid-total">
      <span>전체 B2 외부 충전량</span><b>{two.format(right.totals.grid_charge_kwh)} kWh</b>
    </div>}
    <dialog ref={dialog} className="summary" aria-labelledby="summary-title">
      <div className="line">
        <h2 id="summary-title">{data.hours}시간 전체 결과</h2>
        <button aria-label="전체 결과 닫기" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </div>
      <p>{experiments[id].name} · 총 정전 {data.outage_hours}시간<br />두 조건의 초기 연료는 각각 {two.format(data.initial_fuel_l)} L입니다.</p>
      <table>
        <thead><tr><th scope="col">비교 항목</th>{[left, right].map(r =>
          <th key={r.mode} scope="col">{r.mode}<span>{modeTitles[r.mode]}</span></th>)}</tr></thead>
        <tbody>{rows.map(([name, value]) =>
          <tr key={name}><th scope="row">{name}</th><td>{value(left)}</td><td>{value(right)}</td></tr>)}</tbody>
      </table>
      <p>정전 중 공급률은 외부망이 끊긴 동안 필요한 전력량 중 실제로 공급한 전력량의 비율입니다. 첫 공급 부족까지의 경과 시간에는 외부망이 연결된 구간도 포함합니다.</p>
      <p className="solar-note">태양광은 평균에 가까운 대표일의 시간별 발전량을 매일 반복했습니다.
        {id === 'MAR2026' && (left.mode === 'B1' || right.mode === 'B1') &&
          ' 별도 실험에서 발전량이 하위 10%에 해당하는 하루를 나흘 반복하자 B1의 정전 중 공급률은 100%에서 73.2%로 낮아졌습니다.'}
      </p>
      {hasGridCharge && <p>외부 충전량에는 마지막 정전이 끝난 뒤 관찰 종료 시점까지 충전한 양도 포함됩니다. 두 조건의 종료 잔량과 충전 전력이 달라 연료 절감량만으로 총비용을 비교할 수 없습니다.</p>}
      {same && <p>외부망이 계속 끊겨 있어 B2도 태양광으로만 충전합니다.</p>}
    </dialog>
  </>
}

export function ComparisonPanel({ data, view, id, onSeek, playing, capacity }: Props & Seek & { playing: boolean; capacity: number }) {
  const { next, restored } = gridState(data, view.index)
  const count = gridPeriods(data).filter(p => !p.on).length
  return (
    <aside aria-labelledby="compare-title">
      <div className="line">
        <h2 id="compare-title">구역 현황</h2>
        <span className={'status badge ' + (view.gridOn ? 'ok' : 'warn')}>
          {view.gridOn ? (restored ? '외부망 복전' : '외부망 연결') : '외부망 정전'}
        </span>
      </div>
      <p className="context">정전 {count}회 · 총 {data.outage_hours}시간 <i /> 초기 연료 {data.fuel_hours}시간분
        {next && <button className="next-grid" onClick={() => onSeek(next.start)}>
          {next.start}h {next.on ? '복전' : '정전'}<Icon name="right" size={13} /></button>}</p>
      <div className="line demand">
        <div>필수 전력 수요<strong title={two.format(view.demand.demand_kw) + ' kW'}>{kw(view.demand.demand_kw)} <small>kW</small></strong></div>
        <span className="interval">{view.ended ? '직전' : '다음'} 1시간<br /><b>{view.index}~{view.index + 1}시간</b></span>
      </div>
      <div className="runs" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
        <Result run={view.left} initial={data.initial_fuel_l} capacity={capacity} onSeek={onSeek} />
        <Result run={view.right} initial={data.initial_fuel_l} capacity={capacity} onSeek={onSeek} />
      </div>
      <Summary id={id} data={data} view={view} />
    </aside>
  )
}
