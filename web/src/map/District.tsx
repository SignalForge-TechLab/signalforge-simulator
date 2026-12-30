import type { Demand } from '../simulation/comparison'
import { Icon } from '../components/Icon'

// 시안의 가상 배치와 동일한 그림 좌표다. 실세계 위·경도를 사용하지 않는다.
const sites = [
  { id: 'military', name: '군부대', x: -66, y: -150 },
  { id: 'hospital', name: '종합병원', x: 191, y: -103 },
  { id: 'high_school', name: '고등학교', x: -158, y: 0 },
  { id: 'energy', name: '에너지 센터', x: 43, y: 90 },
] as const

export function District({ loads }: { loads: Demand['facilities_kw'] }) {
  return (
    <section className="district" aria-label="가상 구역의 시설별 필수 수요">
      <div className="plan">
        {sites.map(site => (
          <div key={site.id} className={`pin ${site.id}`}
            style={{ left: `${50 + site.x / 6.9}%`, top: `${50 + site.y / 4.6}%` }}>
            <i><Icon name={site.id} size={16} /></i>
            <b>{site.name}</b>
            {site.id !== 'energy' && <span>{loads[site.id].toFixed(1)} kW</span>}
          </div>
        ))}
      </div>
      <div className="caption"><Icon name="pin" size={15} />가상 구역 · 모의 배치</div>
    </section>
  )
}
