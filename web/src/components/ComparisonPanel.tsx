import { useOperation } from './Operation'
import { title } from '../simulation/dispatch'
import { useRef } from 'react'
import { experiments, type CaseId, type Scenario } from '../simulation/comparison'
import { modeLabel, modeDetail, chargingRule, gridPeriods, periodComparison, type HourView, type SelectedRun } from '../simulation/selectors'
import { gridState } from '../simulation/mix'
import { kw, powerFlow } from '../map/power'
import './reserves.css'
import { useDisclosure, FoldBody, FoldButton } from './Disclosure'
import { Icon } from './Icon'

const two = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const one = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signed = (n: number) => (n > 0 ? '+' : '') + one.format(n)
const held = (run: SelectedRun) => run.held === null ? '종료까지 유지' : one.format(run.held) + '시간'
const ess = (run: SelectedRun, amount: number) => run.mode === 'A' ? '미사용' : two.format(amount) + ' kWh'
type Props = { data: Scenario; view: HourView; id: CaseId }

type Seek = { onSeek: (hour: number) => void }
type ResultProps = Seek & { run: SelectedRun; view: HourView; initial: number; capacity: number }

function Result({ run, view, initial, capacity, onSeek }: ResultProps) {
  const { state, label, charge, battery, loads } = powerFlow(run.flow)
  const fuelPct = Math.min(100, 100 * run.fuel / initial)
  const socPct = capacity > 0 ? Math.min(100, 100 * run.soc / capacity) : 0
  // 48.9시간처럼 한 시간 도중 연료가 떨어지면 48~49시간 구간부터 부족이 관측된다.
  // 이후 복구돼도 과거의 첫 부족은 남고, 그 구간 이전으로 되감으면 다시 숨긴다.
  const reached = !useOperation().setup && (run.firstShortage >= 0 ? view.index >= run.firstShortage : view.ended)
  const name = modeLabel(run.mode, view.left.mode === 'B1')
  const details = useDisclosure(name + ' 조건')
  const noESS = run.mode === 'A'
  const storageDisabled = !useOperation().controls(run.mode)('ess').checked
  const action = storageDisabled ? '정지' : battery === '충전' ? '▲ 충전 ' + kw(charge) + ' kW'
    : battery === '방전' ? '▼ 방전 ' + kw(loads.ess) + ' kW' : run.soc >= capacity - 1e-6 ? '완충' : '대기'
  return (
    <section className={'result ' + run.mode} data-state={state} data-compact={!details.expanded}>
      <div className="line">
        <h3><span className="mode">{name}</span><span className="equipment">{modeDetail(run.mode, view.left.mode === 'B1')}</span></h3>
        <span className="status">{label}</span>
        <FoldButton panel={details}/>
      </div>
      <FoldBody panel={details}>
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
      {reached && <dl>
        <div><dt>첫 공급 부족 시점</dt><dd>{run.firstShortage < 0 ? held(run) :
          <button className="shortage" aria-label={name + ' 첫 공급 부족 구간으로 이동'}
            title={run.firstShortage + '시간 구간으로 이동'} onClick={() => onSeek(run.firstShortage)}>
            {held(run)}<Icon name="right" size={13} />
          </button>}</dd></div>
        {run.short && <div className="missing"><dt>지금 못 보내는 전력</dt>
          <dd title={two.format(run.flow.unserved_kwh) + ' kWh'}>{kw(run.flow.unserved_kwh)} kW</dd></div>}
      </dl>}
      </FoldBody>
    </section>
  )
}

function Summary({ data, view, id }: Props) {
  const { solar, profile, edits, presets } = useOperation()
  const dialog = useRef<HTMLDialogElement>(null)
  const { left, right } = view
  const { heldDelta, fuelSaved, shareDelta } = periodComparison(view)
  const chargingPair = left.mode === 'B1'
  const target = chargingPair ? 'B2' : 'B'
  const hasGridCharge = right.mode === 'B2' && data.outage_hours < data.hours
  // 첫 부족 시각이 한쪽에서만 관찰되면 공급률 차이, 양쪽 모두 없으면 연료 차이를 쓴다.
  const [label, metric] = heldDelta !== null ? ['첫 공급 부족 시점 차이', signed(heldDelta) + '시간']
    : left.held === null && right.held === null
      ? [target + ' 연료 ' + (fuelSaved < 0 ? '추가 사용' : '절감량'), kw(Math.abs(fuelSaved)) + ' L']
      : ['정전 중 공급률 차이', signed(shareDelta) + '%p']
  const rows: [string, (run: SelectedRun) => string][] = [
    ['첫 공급 부족 시점', r => r.held === null ? '종료까지 유지' : two.format(r.held) + '시간'],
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
      <span>전체 {target} 외부 충전량</span><b>{kw(right.totals.grid_charge_kwh)} kWh</b>
    </div>}
    <dialog ref={dialog} className="summary" aria-labelledby="summary-title">
      <div className="line">
        <h2 id="summary-title">{data.hours}시간 전체 결과</h2>
        <button aria-label="전체 결과 닫기" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </div>
      <p>{experiments[id].name} · 총 정전 {data.outage_hours}시간<br />두 조건의 초기 연료는 각각 {two.format(data.initial_fuel_l)} L입니다.</p>
      <table>
        <thead><tr><th scope="col">비교 항목</th>{[left, right].map(r =>
          <th key={r.mode} scope="col">{modeLabel(r.mode, left.mode === 'B1')}<span>{modeDetail(r.mode, left.mode === 'B1')}</span></th>)}</tr></thead>
        <tbody>{rows.map(([name, value]) =>
          <tr key={name}><th scope="row">{name}</th><td>{value(left)}</td><td>{value(right)}</td></tr>)}</tbody>
      </table>
      <p>정전 중 공급률은 외부망이 끊긴 동안 필요한 전력량 중 실제로 공급한 전력량의 비율입니다. 첫 공급 부족 시점까지의 경과 시간에는 외부망이 연결된 구간도 포함합니다.</p>
      <p className="solar-note">태양광은 {title(profile)} 대표일({solar.date})의 시간별 발전량을 매일 반복했습니다. 하루 발전 가능량은 {two.format(solar.kwh)} kWh입니다.
        {edits.length > 0 && ' 수동 조작을 반영한 결과입니다.'}
        {profile === 'annual_mean' && edits.length === 0 && id === 'MAR2026' && (chargingPair || right.mode === 'B1') &&
          ' 별도 실험에서 발전량이 하위 10%에 해당하는 하루를 나흘 반복하자 태양광으로만 충전하는 B의 정전 중 공급률은 100%에서 73.2%로 낮아졌습니다.'}
      </p>
      {presets.some(e => !e.on && e.key !== 'generatorFirst') && <p>시작 전 OFF · {presets.filter(e => !e.on && (e.mode !== 'B2')).map(e =>
        e.key === 'grid' ? '공통 외부망' : (e.mode === 'A' ? 'A ' : 'B ') + (e.key === 'solar' ? '태양광' : e.key === 'ess' ? 'ESS' : '발전기')).join(' · ')}</p>}
      {edits.some(e => e.key === 'generatorFirst') && <p>수동 전력 순서 변경 · {edits.filter(e => e.key === 'generatorFirst').map(e =>
        e.at + '시간부터 ' + e.mode + (e.on ? ' 발전기 우선' : ' ESS 우선')).join(' · ')}</p>}
      {hasGridCharge && <p>외부 충전량에는 마지막 정전이 끝난 뒤 관찰 종료 시점까지 충전한 양도 포함됩니다. 두 조건의 종료 잔량과 충전 전력이 달라 연료 절감량만으로 총비용을 비교할 수 없습니다.</p>}
      {right.mode !== 'A' && <p>{target}의 ESS 충전 방식 · {chargingRule[right.mode]}</p>}
    </dialog>
  </>
}

export function ComparisonPanel({ data, view, id, onSeek, playing, capacity }: Props & Seek & { playing: boolean; capacity: number }) {
  const { setup } = useOperation()
  const panel = useDisclosure('구역 현황')
  const { next, restored } = gridState(data, view.index)
  const count = gridPeriods(data).filter(p => !p.on).length
  return (
    <aside aria-labelledby="compare-title" data-compact={!panel.expanded}>
      <div className="line">
        <h2 id="compare-title">구역 현황</h2>
        <span className={'status badge ' + (view.gridOn ? 'ok' : 'warn')}>
          {view.gridOn ? (restored ? '외부망 복전' : '외부망 연결') : '외부망 정전'}
        </span>
        <FoldButton panel={panel}/>
      </div>
      <FoldBody panel={panel}>
      <p className="context">정전 {count}회 · 총 {data.outage_hours}시간 <i /> 초기 연료 {data.fuel_hours}시간분
        {!setup && next && <button className="next-grid" onClick={() => onSeek(next.start)}>
          {next.start}h {next.on ? '복전' : '정전'}<Icon name="right" size={13} /></button>}</p>
      <div className="line demand">
        <div>필수 전력 수요<strong title={two.format(view.demand.demand_kw) + ' kW'}>{kw(view.demand.demand_kw)} <small>kW</small></strong></div>
        <span className="interval">{view.ended ? '직전' : '다음'} 1시간<br /><b>{view.index}~{view.index + 1}시간</b></span>
      </div>
      <div className="runs" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
        <Result view={view} run={view.left} initial={data.initial_fuel_l} capacity={capacity} onSeek={onSeek} />
        <Result view={view} run={view.right} initial={data.initial_fuel_l} capacity={capacity} onSeek={onSeek} />
      </div>
      {view.ended && <Summary id={id} data={data} view={view} />}
      </FoldBody>
    </aside>
  )
}
