import { useOperation } from '../components/Operation'
import { modeLabel } from '../simulation/selectors'
import type { Scenario } from '../simulation/comparison'
import type { HourView, SelectedRun } from '../simulation/selectors'
import { supplyMix, percentLabel } from '../simulation/mix'
import { Icon } from '../components/Icon'
import { detail, sites, type SiteId } from './sites'

type Props = { data: Scenario; view: HourView; id: SiteId; close: () => void; onSeek: (hour: number) => void }

export function SiteDetail({ data, view, id, close, onSeek }: Props) {
  const { setup } = useOperation()
  const { name, description } = sites[id]
  const stats = id === 'energy' ? null : detail(data.timeline, view.index, id)
  return (
    <section className={'site-detail ' + id} aria-label={name + ' 상세정보'}>
      <div className="line">
        <h3><i><Icon name={id} /></i>{name}</h3>
        <button onClick={close} aria-label="시설 상세 닫기"><Icon name="close" /></button>
      </div>
      <p>{description}</p>
      {stats ? <>
        <div className="line current-value">
          <span>{view.index}~{view.index + 1}시간 필수 수요</span>
          <strong>{stats.kw.toFixed(2)} kW</strong>
        </div>
        <div className="line">
          <span>구역 수요 중 비중</span>
          <b>{stats.share === null ? '계산 불가' : stats.share.toFixed(1) + '%'}</b>
        </div>
        <div className="line">
          <span>{stats.first / 24 + 1}일차 필수 전력량</span>
          <b>{stats.dailyKwh.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} kWh</b>
        </div>
        <div className="profile" role="group" aria-label="시간별 필수 수요와 시각 선택">
          {stats.values.map((kw, i) => {
            const hour = stats.first + i
            const label = hour + '~' + (hour + 1) + '시간 · ' + kw.toFixed(2) + ' kW'
            return <button disabled={setup} key={i} aria-label={label} title={label} aria-pressed={hour === view.index}
              onClick={() => onSeek(hour)}>
              <span style={{ height: stats.peak ? (kw / stats.peak * 100) + '%' : '0' }} />
            </button>
          })}
        </div>
        <div className="line scale">
          <span>{stats.first}h</span><span>일 최대 {stats.peak.toFixed(2)} kW</span><span>{stats.first + 24}h</span>
        </div>
        <p>막대를 선택하면 해당 시각으로 이동합니다. 공급 부족은 구역 전체 기준입니다.</p>
      </> : <Supply view={view} />}
    </section>
  )
}

function Supply({ view }: { view: HourView }) {
  const { left, right, index } = view
  const rows: [string, (run: SelectedRun) => number][] = [
    ['총 공급량', r => supplyMix(r.flow).delivered],
    ['외부망 공급', r => r.flow.grid_kwh],
    ['발전기', r => r.flow.generator_kwh],
    ['태양광 직접 공급', r => r.flow.pv_direct_kwh],
    ['ESS 방전', r => r.flow.ess_kwh],
    ['미공급량', r => r.flow.unserved_kwh],
    ['태양광 충전', r => r.flow.pv_charge_kwh],
    ['외부 충전', r => r.flow.grid_charge_kwh],
  ]
  return <>
    <table>
      <thead><tr><th scope="col">{index}~{index + 1}h · kWh</th>
        <th scope="col">{modeLabel(left.mode, left.mode === 'B1')}</th><th scope="col">{modeLabel(right.mode, left.mode === 'B1')}</th></tr></thead>
      <tbody><tr><th scope="row">구역 공급률</th>
        <td>{percentLabel(left.flow)}</td><td>{percentLabel(right.flow)}</td></tr>{rows.map(([name, read]) =>
        <tr key={name}><th scope="row">{name}</th>
          <td>{read(left).toFixed(2)}</td><td>{read(right).toFixed(2)}</td></tr>)}</tbody>
    </table>
    <p>총 공급량은 세 시설에 전달한 전력량입니다. ESS 충전량은 따로 표시합니다. 빨간 경고등은 구역 수요가 있으나 시설에 공급한 전력이 0일 때 켜집니다.</p>
  </>
}
