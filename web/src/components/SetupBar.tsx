import type { HourView } from '../simulation/selectors'
import { modeLabel } from '../simulation/selectors'
import { useOperation } from './Operation'
import { FoldButton, useDisclosure } from './Disclosure'
import { Icon } from './Icon'
import './setup.css'

export function SetupBar({ view, side, begin }: {view: HourView; side: 'left'|'right'; begin: () => void}) {
  const panel = useDisclosure('시작 안내')
  const mode = view[side].mode
  const { controls } = useOperation()
  const power = controls(mode)
  const chosen = [power('grid').checked && '외부망', power('generator').checked && '발전기',
    power('solar').checked && '태양광', power('ess').checked && 'ESS'].filter(Boolean).join(' + ')
  return <footer className="setup-bar" data-compact={!panel.expanded}>
    <div className="setup-copy">
      <strong>시작 전 설비 설정</strong>
      <p>지도 아래 스위치로 사용할 설비를 정하세요. 태양광은 켜 둬도 해가 뜬 뒤에만 발전합니다.</p>
    </div>
    <div className="setup-choice" id={panel.id} aria-live="polite">
      <b>{modeLabel(mode,view.left.mode==='B1')}</b>{chosen || '모든 전원 OFF'}
    </div>
    <button className="begin" onClick={begin}><Icon name="play" size={18}/>시뮬레이션 시작</button>
    <FoldButton panel={panel} bottom/>
  </footer>
}
