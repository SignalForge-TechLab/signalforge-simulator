import { caseIds, experiments, type CaseId } from '../simulation/comparison'
import { type ActivePair, type Selection } from '../simulation/selectors'
import { Icon } from './Icon'

type Props = {
  current: Selection
  changeCase: (id: CaseId) => void
  changePair: (pair: ActivePair) => void
}

export function ExperimentControls({ current, changeCase, changePair }: Props) {
  const { hours, off } = experiments[current.id]
  const continuous = hours === off
  return (
    <div className="experiments">
      <label className="scenario">
        <Icon name="layers" size={17} />
        <select aria-label="정전 시나리오" value={current.id}
          onChange={event => changeCase(event.currentTarget.value as CaseId)}>
          {caseIds.map(id => <option key={id} value={id}>{experiments[id].name}</option>)}
        </select>
        <Icon name="down" size={15} />
      </label>
      <label className="pairs" title={continuous ? '연속 정전에서는 외부 충전이 불가능합니다.' : 'B의 ESS 충전 방식을 선택합니다.'}>
        <b>B 충전</b>
        <select aria-label="B의 ESS 충전 방식" disabled={continuous} value={current.pair}
          onChange={event => changePair(event.currentTarget.value as ActivePair)}>
          <option value="A-B1">태양광만</option>
          {!continuous && <option value="A-B2">태양광 + 복전 전력</option>}
        </select>
      </label>
    </div>
  )
}
