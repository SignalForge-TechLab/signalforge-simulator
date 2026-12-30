import { caseIds, experiments, type CaseId } from '../simulation/comparison'
import { modeTitles, pairs, type Pair, type Selection } from '../simulation/selectors'
import { Icon } from './Icon'

type Props = {
  current: Selection
  changeCase: (id: CaseId) => void
  changePair: (pair: Pair) => void
}

export function ExperimentControls({ current, changeCase, changePair }: Props) {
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
      <div className="pairs" role="group" aria-label="운전 조건 비교">
        {(Object.keys(pairs) as Pair[]).map(key => {
          const [left, right] = pairs[key]
          return <button key={key} aria-pressed={current.pair === key}
            aria-label={left + '와 ' + right + ' 비교'} onClick={() => changePair(key)}
            title={left + ' ' + modeTitles[left] + ' / ' + right + ' ' + modeTitles[right]}>
            {left}<Icon name="versus" size={14} />{right}
          </button>
        })}
      </div>
    </div>
  )
}
