import { Icon } from '../components/Icon'
import type { HourView } from '../simulation/selectors'
import { mapClock, mapSupply, type Skin } from './power'
import type { Theme } from './sites'

type Props = {
  view: HourView; theme: Theme; skin: Skin; chooseSkin: (value: Skin) => void
  side: 'left' | 'right'; chooseSide: (value: 'left' | 'right') => void
}

// 현재 비교 중인 둘 중 하나만 지도에 표시한다. 비교표와 경과 시간은 건드리지 않는다.
export function MapControls({ view, theme, skin, chooseSkin, side, chooseSide }: Props) {
  const power = mapSupply(view[side].flow)
  return <div className="map-controls">
    <div className="map-options">
      <span className="sim-clock">
        <Icon name={theme === 'night' ? 'moon' : 'sun'} size={16}/>
        {mapClock(view.elapsed, 'auto').label}
      </span>
      <div role="group" aria-label="지도 스타일">
        <button aria-pressed={skin === 'campus'} onClick={() => chooseSkin('campus')}>캠퍼스</button>
        <button aria-pressed={skin === 'neon'} onClick={() => chooseSkin('neon')}>네온</button>
      </div>
    </div>
    <div className="map-mode">
      <span>구역 공급</span>
      <div role="group" aria-label="지도에 표시할 운전 조건">
        {(['left', 'right'] as const).map(key => <button key={key} aria-pressed={side === key} title={view[key].mode + ' 조건을 지도에 표시'}
          onClick={() => chooseSide(key)}>{view[key].mode}</button>)}
      </div>
      <strong title="시설별 실제 배분을 알 수 없어 구역 전체 상태를 공통 표시합니다.">
        <i/>{power.label} {power.percent}
      </strong>
    </div>
  </div>
}
