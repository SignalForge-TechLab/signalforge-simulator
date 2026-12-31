import * as Switch from '@radix-ui/react-switch'
import { useLayoutEffect, useRef } from 'react'
import { animate } from 'motion/mini'
import { modeLabel, type SelectedRun } from '../simulation/selectors'
import { Icon } from '../components/Icon'
import { tolerance } from '../simulation/comparison'
import { levels, seasons, type ProfileKey } from '../simulation/dispatch'
import { useOperation } from '../components/Operation'
import { kw, powerSources, type PowerFlow, type PowerSource } from './power'
import { FoldButton, FoldBody, type useDisclosure } from '../components/Disclosure'
import { ChoicePicker } from '../components/ChoicePicker'
import { SolarArt } from '../components/ChoiceArt'
import { profiles } from '../simulation/solarProfiles'
import { PowerOrder } from './PowerOrder'
import './mix.css'

type Props = { panel: ReturnType<typeof useDisclosure>; chargingPair: boolean; run: SelectedRun; power: PowerFlow; open: () => void }
type ToggleProps = { label: string; checked: boolean; lock: string; hint: string; onChange: (on: boolean) => void }

function Toggle({ label, checked, lock, hint, onChange }: ToggleProps) {
  const thumb = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = thumb.current!
    const transform = checked ? 'translateX(140%)' : 'translateX(0%)'
    if (!el.style.transform || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.transform = transform
      return
    }
    // 도중에 반대쪽을 눌러도 현재 위치에서 다시 이어 간다. 지도 재렌더링과 분리한 합성 애니메이션이다.
    const slide = animate(el, { transform }, { duration: .23, ease: [.22, 1, .36, 1] })
    return () => slide.stop()
  }, [checked])
  return <Switch.Root className="feed-switch" aria-label={label + ' 사용'} disabled={!!lock}
    checked={checked} onCheckedChange={onChange} title={lock || hint} aria-description={lock || hint}>
    <span aria-hidden="true" className="switch-word">{checked ? 'ON' : 'OFF'}</span>
    <Switch.Thumb className="switch-thumb" ref={thumb} />
  </Switch.Root>
}

type Level = keyof typeof levels
function Weather({ hour }: { hour: number }) {
  const { solar, choose } = useOperation()
  const format = (n: number) => Math.round(n).toLocaleString('ko-KR')
  return <div className="solar-options" role="group" aria-label="태양광 대표일">
    <span className="sun-mark"><Icon name="sun" size={15}/></span>
    <ChoicePicker<Level> kind="level" title="발전 조건" value={solar.level as Level}
      hint={seasons[solar.season as keyof typeof seasons] + ' 대표일 발전량'}
      onSelect={key => choose((solar.season + '_' + key) as ProfileKey)}
      items={(Object.keys(levels) as Level[]).map(key => {
        const day = profiles[(solar.season + '_' + key) as ProfileKey]
        return {key, label:levels[key], art:<SolarArt low={key === 'low'}/>, detail:day.date,
          tone:key === 'low' ? 'blue' : 'amber', energy:day.kwh}
      })}>
      <span>{levels[solar.level as Level]}</span>
    </ChoicePicker>
    <span className="solar-bars" aria-hidden="true" title={'발전 가능 출력 ' + hour + '시 · ' + kw(solar.kw[hour]!) + ' kW'}>
      {solar.kw.map((value, h) => <i key={h} data-now={h === hour} style={{height: Math.max(2, value / 1500 * 23)}} />)}
    </span>
    <span className="solar-fact" title={solar.date + ' 대표일 · 유효 ' + solar.count + '일 · 평균 ' + format(solar.mean) + ' kWh · 하위 10% 지점 ' + format(solar.q10) + ' kWh'}>
      <time>{solar.date}</time><b>{format(solar.kwh)} kWh/일</b>
    </span>
  </div>
}

// 지도 위 전선과 동일한 운전 조건을 사용한다. ESS가 충전 중일 때는 부하로 가는 전력과 구분한다.
export function EnergyMix({ panel, chargingPair, run, power, open }: Props) {
  const t = run.flow.hour
  const { battery, charge, loads, delivered, percent, state } = power
  const { controls, toggle, modified, reset, solar, setup } = useOperation()
  const control = controls(run.mode)
  const clock = (n: number) => String(n % 24).padStart(2, '0')
  const storageState = battery === '대기' && run.soc >= 3000 - tolerance ? '완충' : battery
  const target = modeLabel(run.mode, chargingPair)
  const hours = solar.kw.flatMap((v,h) => v > tolerance ? [h] : [])
  const windowText = hours[0] + '~' + (hours.at(-1)! + 1) + '시'
  return (
    <section className="mix" data-compact={!panel.expanded} aria-label="시설 전력 흐름 및 운전 설정">
      <div className="mix-heading">
        <div className="mix-tools">
          <button className="mix-open" onClick={open}>
            <Icon name="flow" size={15} />{setup ? '시작 설정' : '시설 전력 흐름'} · {target}<Icon name="right" size={13}/>
          </button>
          <PowerOrder run={run} target={target} />
          {modified && <button className="undo-devices" onClick={reset} title={setup ? '초기 전원 설정을 기본값으로 복원' : '시작 후의 조작만 취소'} aria-label="전원 조작 초기화">
            <Icon name="reset" size={13}/><span>조작 초기화</span>
          </button>}
        </div>
        <Weather hour={t % 24} />
        {!panel.expanded && <strong className="compact-supply">{kw(delivered)} kW · {percent}</strong>}
        <span className="mix-clock">{t}~{t + 1}시간 <span>({clock(t)}~{clock(t+1)}시 평균)</span></span>
        <FoldButton panel={panel} bottom/>
      </div>
      <FoldBody panel={panel}>
      <div className="mix-cells">
        {(Object.keys(powerSources) as PowerSource[]).map(key => {
          const { checked, lock } = control(key)
          const storage = key === 'ess'
          const value = storage && battery === '충전' ? charge : loads[key]
          const label = storage ? (run.mode === 'A' ? 'ESS 미사용' : checked ? 'ESS ' + storageState : 'ESS 정지') :
            key === 'grid' && checked && !loads.grid ? '외부망 대기' : powerSources[key]
          const hint = setup ? '시작 시 사용 여부를 설정합니다' : key === 'grid' ? '두 조건 공통 · 복전 시간에만 외부 전력 사용' :
            key === 'solar' ? '태양광 발전 가능 ' + windowText : target + ' 조건 · 현재 시간부터 적용'
          const detail = lock === '발전 시간 전용' ? lock + ' · ' + windowText : lock
          return <div key={key} data-source={key} data-active={value > tolerance}
            className="mix-cell" title={label + ' ' + value.toFixed(2) + ' kW · ' + (detail || hint)}>
            <span className="feed-name">{label}</span>
            <strong>{kw(value)} <small>kW</small></strong>
            <Toggle label={powerSources[key]} checked={checked} lock={detail} hint={hint}
              onChange={on => toggle(run.mode, key, on)} />
          </div>
        })}
        <Icon name="right" size={17} />
        <button className="mix-total" data-state={state} onClick={open}
          aria-label={target + ' 시설 공급 ' + kw(delivered) + ' kW · ' + percent + ' · 공급원과 충전량 상세 열기'}>
          <span>시설에 공급{state === 'partial' && <span className="deficit"> · {kw(run.flow.unserved_kwh)} kW 부족</span>}</span>
          <strong>{kw(delivered)} <small>kW</small> <em>· {percent}</em></strong>
        </button>
      </div>
      </FoldBody>
    </section>
  )
}
