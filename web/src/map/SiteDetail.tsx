import type { Scenario } from '../simulation/comparison'
import type { HourView, SelectedRun } from '../simulation/selectors'
import { Icon } from '../components/Icon'
import { detail, sites, type SiteId } from './sites'

type Props = { data: Scenario; view: HourView; id: SiteId; close: () => void }

export function SiteDetail({ data, view, id, close }: Props) {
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
        <div className="profile" aria-hidden="true">
          {stats.values.map((kw, i) => <span key={i} className={stats.first + i === view.index ? 'now' : ''}
            style={{ height: stats.peak ? (kw / stats.peak * 100) + '%' : '0' }} />)}
        </div>
        <div className="line scale">
          <span>{stats.first}h</span><span>일 최대 {stats.peak.toFixed(2)} kW</span><span>{stats.first + 24}h</span>
        </div>
        <p>공급 부족은 구역 전체 기준입니다.</p>
      </> : <Supply view={view} />}
    </section>
  )
}

function Supply({ view }: { view: HourView }) {
  const { left, right, index } = view
  const rows: [string, (run: SelectedRun) => number][] = [
    ['총 공급량', r => r.flow.grid_kwh + r.flow.generator_kwh + r.flow.pv_direct_kwh + r.flow.ess_kwh],
    ['외부망 공급', r => r.flow.grid_kwh],
    ['발전기', r => r.flow.generator_kwh],
    ['태양광 직접 공급', r => r.flow.pv_direct_kwh],
    ['ESS 방전', r => r.flow.ess_kwh],
    ['태양광 충전', r => r.flow.pv_charge_kwh],
    ['외부 충전', r => r.flow.grid_charge_kwh],
  ]
  return <>
    <table>
      <thead><tr><th scope="col">{index}~{index + 1}h · kWh</th>
        <th scope="col">{left.mode}</th><th scope="col">{right.mode}</th></tr></thead>
      <tbody>{rows.map(([name, read]) =>
        <tr key={name}><th scope="row">{name}</th>
          <td>{read(left).toFixed(2)}</td><td>{read(right).toFixed(2)}</td></tr>)}</tbody>
    </table>
    <p>총 공급량은 세 시설에 전달한 전력량입니다. ESS 충전량은 따로 표시합니다.</p>
  </>
}
