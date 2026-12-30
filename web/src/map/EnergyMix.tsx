import { Icon } from '../components/Icon'
import type { HourView } from '../simulation/selectors'
import { percentLabel, sources, supplyMix } from '../simulation/mix'

export function EnergyMix({ view, open }: { view: HourView; open: () => void }) {
  const runs = [view.left, view.right]
  return (
    <button className="mix" onClick={open} aria-label="구역 공급원과 충전량 상세 열기">
      <span className="mix-title">
        <Icon name="flow" size={16}/> 구역 공급률 · {view.index}~{view.index + 1}h
        <Icon name="right" size={14}/>
      </span>
      <span className="mix-legend">
        {sources.map(([key, label, color]) => <span key={key}><i style={{ background: color }} />{label}</span>)}
      </span>
      {runs.map(run => <span key={run.mode} className="mix-line">
        <b>{run.mode}</b>
        <span className="mix-bar">
          {supplyMix(run.flow).segments.map(part => <span key={part.key}
            title={part.name + ' ' + part.amount.toFixed(2) + ' kWh'}
            style={{ width: part.percent + '%', backgroundColor: part.color }} />)}
        </span>
        <b>{percentLabel(run.flow)}</b>
      </span>)}
    </button>
  )
}
