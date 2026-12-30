import type { Comparison } from '../simulation/comparison'
import type { HourView } from '../simulation/selectors'
import { Icon } from '../components/Icon'
import { detail, sites, type SiteId } from './sites'

type Props = { data: Comparison; view: HourView; id: SiteId; close: () => void }

export function SiteDetail({ data, view, id, close }: Props) {
  const { name, description } = sites[id]
  const stats = id === 'energy' ? null : detail(data.timeline, view.index, id)
  const flow = view.B1.flow
  return (
    <section className={'site-detail ' + id} aria-label={name + ' 상세정보'}>
      <div className="line">
        <h3><i><Icon name={id} /></i>{name}</h3>
        <button onClick={close} aria-label="시설 상세 닫기"><Icon name="close" /></button>
      </div>
      <p>{description}</p>
      <div className="line current-value">
        <span>{view.index}~{view.index + 1}시간 {stats ? '필수 수요' : 'B1 공급량'}</span>
        <strong>{stats ? stats.kw.toFixed(2) + ' kW' :
          (flow.pv_direct_kwh + flow.generator_kwh + flow.ess_kwh).toFixed(2) + ' kWh'}</strong>
      </div>
      {stats ? <>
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
      </> : <>
        <dl>
          <div><dt>발전기</dt><dd>{flow.generator_kwh.toFixed(2)} kWh</dd></div>
          <div><dt>태양광 직접 공급</dt><dd>{flow.pv_direct_kwh.toFixed(2)} kWh</dd></div>
          <div><dt>ESS 방전</dt><dd>{flow.ess_kwh.toFixed(2)} kWh</dd></div>
        </dl>
        <p>세 시설에 공급한 전력량입니다.</p>
      </>}
    </section>
  )
}
