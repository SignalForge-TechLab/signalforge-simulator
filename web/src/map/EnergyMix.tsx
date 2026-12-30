import { configuration } from '../simulation/selectors'
import { Icon } from '../components/Icon'
import { tolerance } from '../simulation/comparison'
import type { SelectedRun } from '../simulation/selectors'
import { kw, powerSources, type PowerFlow, type PowerSource } from './power'

type Props = { run: SelectedRun; power: PowerFlow; open: () => void }

// 지도 위 전선과 동일한 운전 조건을 사용한다. ESS가 충전 중일 때는 부하로 가는 전력과 구분한다.
export function EnergyMix({ run, power, open }: Props) {
  const t = run.flow.hour
  const { battery, charge, loads, delivered, percent, state } = power
  const clock = (n: number) => String(n % 24).padStart(2, '0')
  return (
    <button className="mix" onClick={open}
      aria-label={configuration(run.mode) + ' 시설 공급 ' + kw(delivered) + ' kW · ' + percent + ' · 공급원과 충전량 상세 열기'}>
      <span className="mix-heading">
        <b><Icon name="flow" size={15} />시설 전력 흐름 · {configuration(run.mode)}<Icon name="right" size={13}/></b>
        <span>{t}~{t + 1}시간 <span>({clock(t)}~{clock(t+1)}시 평균)</span></span>
      </span>
      <span className="mix-cells">
        {(Object.keys(powerSources) as PowerSource[]).map(key => {
          const storage = key === 'ess'
          const value = storage && battery === '충전' ? charge : loads[key]
          const label = storage ? (run.mode === 'A' ? 'ESS 미사용' : 'ESS ' + battery) : powerSources[key]
          return <span key={key} data-source={key} data-active={value > tolerance}
            className="mix-cell" title={label + ' ' + value.toFixed(2) + ' kW'}>
            <span>{label}</span>
            <strong>{storage && run.mode === 'A' ? '—' : <>{kw(value)} <small>kW</small></>}</strong>
          </span>
        })}
        <Icon name="right" size={17} />
        <span className="mix-total" data-state={state}>
          <span>시설 공급{state === 'partial' && <span className="deficit"> · {kw(run.flow.unserved_kwh)} kW 부족</span>}</span>
          <strong>{kw(delivered)} <small>kW</small> <em>· {percent}</em></strong>
        </span>
      </span>
    </button>
  )
}
