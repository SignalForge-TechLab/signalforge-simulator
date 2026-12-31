import { ChoicePicker } from '../components/ChoicePicker'
import { SupplyArt } from '../components/ChoiceArt'
import { Icon } from '../components/Icon'
import { useOperation } from '../components/Operation'
import type { SelectedRun } from '../simulation/selectors'
import { tolerance } from '../simulation/comparison'
import { kw } from './power'
import './order.css'

const battery = { key:'ess', label:'ESS 우선', detail:'태양광 → ESS → 발전기',
  art:<SupplyArt generator={false}/>, tone:'green' } as const
const engine = { key:'engine', label:'발전기 우선', detail:'태양광 → 발전기 → ESS',
  art:<SupplyArt generator/>, tone:'amber' } as const
const fixed = { ...engine, label:'발전기 단독', detail:'정전 시 예비 발전기로 공급' }

// 실제 운전 상태와 사용자가 지정한 순서를 구분한다. OFF 전원은 계산에서 건너뛰되 순서는 기억한다.
export function PowerOrder({ run, target }: {run: SelectedRun; target: string}) {
  const { controls, toggle, hour, setup } = useOperation()
  const control = controls(run.mode)
  const { checked: first, lock } = control('generatorFirst')
  const storage = control('ess').checked
  const generator = control('generator').checked
  const { flow } = run
  const charging = flow.pv_charge_kwh + flow.grid_charge_kwh
  const standalone = run.mode === 'A'
  const state = standalone ? (generator ? '발전기 단독' : '발전기 OFF') :
    !storage ? 'ESS OFF' : charging > tolerance ? 'ESS 충전 ' + kw(charging) + ' kW' :
    flow.ess_kwh > tolerance ? 'ESS 방전 ' + kw(flow.ess_kwh) + ' kW' :
    run.soc >= 3000 - tolerance ? 'ESS 완충' : 'ESS 대기'
  const label = standalone || !storage ? state : !generator ? '발전기 OFF' : first ? engine.label : battery.label
  const hint = standalone ? '발전기 단독' : lock || (setup ? '시작 시 적용' : hour + '시간부터 적용')
  const connection = flow.grid_kwh > tolerance ? '외부망 공급' : '외부망 정전'
  const grid = control('grid')
  const restored = grid.lock === '순환정전 전용' ? '연속 정전 중에는 외부망을 쓸 수 없습니다.' :
    !grid.checked ? '외부망 연결이 꺼져 있습니다.' : run.mode === 'B2'
    ? '복전 시 시설은 외부망으로 공급하고, ESS는 태양광부터 충전한 뒤 외부 전력으로 채웁니다.'
    : '복전 시 시설은 외부망으로 공급하고, ESS는 태양광으로만 충전합니다.'

  return <ChoicePicker kind="order" title="전력 순서" hint={target + ' · ' + hint}
    value={standalone || first ? 'engine' : 'ess'} valueLabel={label}
    items={standalone ? [fixed] : [battery, engine]} readOnly={!!lock}
    onSelect={key => toggle(run.mode, 'generatorFirst', key === 'engine')}
    note={<>
      <strong>{connection} · {state}</strong>
      {standalone ? '지도에서 B를 선택하면 정전 시 사용할 전력 순서를 정할 수 있습니다.' :
        lock ? '시간을 앞당기면 순서를 변경할 수 있습니다.' :
        '꺼진 설비는 건너뜁니다. ' + restored}
    </>}>
    <Icon name="order" size={15}/>전력 순서<b>{label}</b>
  </ChoicePicker>
}
