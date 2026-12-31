import { caseIds, experiments, type CaseId } from '../simulation/comparison'
import { type ActivePair, type Selection } from '../simulation/selectors'
import { Icon } from './Icon'
import { ChoicePicker } from './ChoicePicker'
import { ChargeArt, OutageArt } from './ChoiceArt'

type Props = {
  current: Selection
  changeCase: (id: CaseId) => void
  changePair: (pair: ActivePair) => void
}

// 원래 시간표를 먼저 안내한다. 실행 중 외부망을 끄더라도 시나리오의 기준 시간은 같다.
const scenarios = caseIds.map(key => {
  const { name, hours, off, stock } = experiments[key]
  const continuous = hours === off
  return {
    key, label:name, art:<OutageArt id={key}/>,
    tone: continuous ? 'coral' as const : 'blue' as const,
    detail:continuous ? '초기 연료 ' + stock + '시간분' : hours + '시간 중 ' + off + '시간 정전',
  }
})
const charges = [
  {key:'A-B1', label:'태양광만', detail:'A와 B1 비교 · 남는 태양광으로 충전', tone:'amber'},
  {key:'A-B2', label:'태양광 + 복전 전력', detail:'A와 B2 비교 · 복전 시 외부 전력도 사용', tone:'green'},
  {key:'B1-B2', label:'B1·B2 비교', detail:'외부 전력 충전에 따른 차이 비교', tone:'blue'},
] as const
const chargeOptions = charges.map(item => ({...item, art:<ChargeArt mode={item.key}/> }))

export function ExperimentControls({ current, changeCase, changePair }: Props) {
  const { hours, off, name } = experiments[current.id]
  const continuous = hours === off
  const active = chargeOptions.find(item => item.key === current.pair)!
  return (
    <div className="experiments">
      <ChoicePicker kind="scenario" title="정전 시나리오" hint="변경 시 0시간부터"
        value={current.id} onSelect={changeCase} items={scenarios}>
        <Icon name="layers" size={17} /><span>{name}</span>
      </ChoicePicker>
      <ChoicePicker kind="charge" title="B 충전" hint="ESS 충전 방식" value={current.pair}
        items={continuous ? chargeOptions.slice(0,1) : chargeOptions} onSelect={changePair}
        disabledReason={continuous ? '연속 정전에서는 태양광으로만 충전합니다. 반복 정전을 선택하면 충전 방식을 바꿀 수 있습니다.' : undefined}>
        <b>B 충전</b><span>{active.label}</span>
      </ChoicePicker>
    </div>
  )
}
