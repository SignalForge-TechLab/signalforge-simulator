import { configuration } from '../simulation/selectors'
import { Icon } from '../components/Icon'
import type { HourView } from '../simulation/selectors'
import type { PowerFlow, MapClock } from './power'

type Props = {
  view: HourView; clock: MapClock; power: PowerFlow
  side: 'left' | 'right'; chooseSide: (value: 'left' | 'right') => void
}

// 현재 비교 중인 둘 중 하나만 지도에 표시한다. 비교표와 경과 시간은 건드리지 않는다.
export function MapControls({ view, clock, side, power, chooseSide }: Props) {
  return <div className="map-controls">
    <div className="map-options" title="실험 시각과 지도 스타일 · 상단에서 자동, 주간, 야간을 선택하세요">
      <span className="sim-clock">
        <Icon name={clock.theme === 'night' ? 'moon' : 'sun'} size={16}/>
        {clock.label}
      </span>
      <b className="map-style">{clock.name}</b>
    </div>
    <div className="map-mode">
      <span>구역 공급</span>
      <div role="group" aria-label="지도에 표시할 운전 조건">
        {(['left', 'right'] as const).map(key => <button key={key} aria-pressed={side === key} title={configuration(view[key].mode) + ' 조건을 지도에 표시'}
          onClick={() => chooseSide(key)}>{configuration(view[key].mode)}</button>)}
      </div>
      <strong title="시설별 실제 배분을 알 수 없어 구역 전체 상태를 공통 표시합니다.">
        <i/>{power.label} {power.percent}
      </strong>
    </div>
  </div>
}
