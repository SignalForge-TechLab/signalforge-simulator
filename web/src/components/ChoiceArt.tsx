import type { CaseId } from '../simulation/comparison'
import type { ActivePair } from '../simulation/selectors'

// 60×44 아이콘은 정전 유형과 충전 방식의 구분용이다. 시간과 발전량은 별도로 실제 입력값을 표시한다.
export function OutageArt({id}: {id:CaseId}) {
  const continuous = id.startsWith('CONT')
  const building = id==='CONT168_FIRST72' || id==='MAR2026'
  const night = id==='DEC2024'
  return <svg viewBox="0 0 60 44" aria-hidden="true" className="choice-art" data-scene={id}>
    {night ? <path d="M9 6a6 6 0 1 0 9 7 7 7 0 0 1-9-7Z" fill="#fff3bc"/> :
      <circle cx={building ? 47:12} cy="12" r="6.5" fill="#fff0ad"/>}
    <path d="M0 25 15 17 26 27 46 15 60 23V44H0Z" fill="#274e69" opacity=".24"/>
    <g fill={continuous?'#7a5360':'#265779'}>
      <path d="M0 44V30h7V19h9v10h5V24h6v20zm34 0V27h6V15h10v13h5v-6h5v22z"/>
      <path opacity=".7" d="M26 44V22h10v22z"/>
    </g>
    <path stroke={continuous?'#bc8f92':'#ffdf8a'} strokeWidth="2.3" strokeDasharray="2 2" d="M9 23h6M9 27h6M9 31h6M42 19h6M42 23h6M42 27h6M42 31h6M56 25h4M18 34h7"/>
    <path d="M0 36 17 33 39 37 60 32V44H0Z" fill={continuous?'#49394c':'#163950'}/>
    <circle cx="29" cy="19" r="11" fill={continuous?'#b54832':'#007d70'} stroke="#fff" strokeWidth="1.5"/>
    {continuous ? <path d="M31 11 23.5 20H28L27 27 35 17H30Z" fill="#fff5cf"/> :
      <path d="M23 19a6 6 0 0 1 10-4l1.5 1.5m0-4v4h-4M35 19a6 6 0 0 1-10 4l-1.5-1.5m0 4v-4h4" stroke="white" strokeWidth="1.75" strokeLinecap="round" fill="none"/>}
  </svg>
}

export function ChargeArt({mode}: {mode: ActivePair}) {
  const grid = mode !== 'A-B1'
  return <svg viewBox="0 0 60 44" className="choice-art" data-scene={mode} aria-hidden="true">
    <circle cx="13" cy="11" r="9" fill="#fff4d0" opacity=".6"/><circle cx="13" cy="11" r="6" fill="#ffbe49"/>
    <path d="M0 26Q15 15 35 23T60 20V44H0Z" fill="#6ab9a1"/>
    <path d="M0 39Q33 21 60 30V44H0Z" fill="#28857e"/>
    {grid && <path d="M39 31 46 4 53 31 41 20H51ZM36 11H56M34 16H58M0 6Q18 16 36 11M56 11L60 12" fill="none" stroke="#345473" strokeWidth="1.6" strokeLinejoin="round"/>}
    <path fill="#16395c" d="M16 26h4v11h-4z"/>
    <path fill="#23649c" stroke="#dcecff" d="M9 17H30L34 31H4Z"/>
    <path d="M7 24H32M16 17L14 31M23 17L24 31" stroke="#dcecff" strokeWidth=".8"/>
    <rect x="36" y="24" width="19" height="13" rx="3" fill="#153d53" stroke="#fff"/>
    <path d="M39 27h3v7h-3zM44 27h3v7h-3zM49 27h3v7h-3z" fill={mode==='B1-B2'?'#ffca69':'#65f2bd'}/>
  </svg>
}

export function SolarArt({low}: {low:boolean}) {
  return <svg viewBox="0 0 60 44" aria-hidden="true" className="choice-art" data-scene={low?'low':'mean'}>
    <circle cx="20" cy="16" r="14" fill="#fff3ca" opacity=".52"/>
    <circle cx="20" cy="16" r="9" fill="#ffb733"/>
    {low && <path d="M16 24a6 6 0 0 1 4-11 12 12 0 0 1 23-1 8 8 0 1 1 4 15H20Z" fill="#829eb3"/>}
    <path d={low?'M1 31Q-3 22 8 20a11 11 0 0 1 21 1q11-1 12 10Z':'M31 20q0-6 7-6a8 8 0 0 1 15 1q6-1 6 5Z'} fill="#fff" opacity=".93"/>
    <path d="M0 27Q14 24 32 32T60 32V44H0Z" fill={low?'#628a93':'#62b68b'}/>
    <path d="M0 40Q27 37 39 31T60 28V44H0Z" fill={low?'#42627b':'#157868'}/>
  </svg>
}

// 전력 순서에서는 정전 시 태양광 다음으로 사용하는 설비를 크게 보여 준다.
export function SupplyArt({generator}: {generator:boolean}) {
  return <svg className="choice-art" data-scene={generator?'engine':'battery'} viewBox="0 0 60 44" aria-hidden="true">
    <circle cx="47" cy="10" r="6" fill="#fff6d2"/>
    <path fill="#fff" opacity=".58" d="M0 23 14 13 26 22 43 15 60 24V44H0Z"/>
    <path d="M0 32Q14 25 30 30T60 27V44H0Z" fill={generator?'#de994e':'#4cbd98'}/>
    <path fill="#17364f" opacity=".28" d="M4 38 21 33H55L49 38Z"/>
    {generator ? <>
      <path d="M12 33h36v5H12zM14 16v-6h-3V7h8v9z" fill="#1b364a"/>
      <rect x="9" y="14" width="42" height="21" rx="3" fill="#ffb34c" stroke="#35415a" strokeWidth="1.4"/>
      <rect x="12" y="17" width="15" height="15" rx="2" fill="#253b50"/>
      <path d="M15 20h9m-9 3h9m-9 3h9m-9 3h9" stroke="#90a7b7" strokeWidth="1.3"/>
      <rect x="30" y="17" width="17" height="15" rx="2" fill="#e17729"/>
      <path d="M40 18 34 26h4l-1 5 6-8h-4Z" fill="white"/>
    </> : <>
      <path d="M19 15V9h7v6m8 0V9h7v6" fill="#265369"/>
      <rect x="12" y="13" width="36" height="23" rx="4" fill="#173f53" stroke="#eaffff" strokeWidth="1.6"/>
      <path d="M16 17h8v15h-8zM26 17h8v15h-8zM36 17h8v15h-8z" fill="#45d59d"/>
      <path d="M32 15 24 26h5l-1 8 8-12h-5Z" fill="white" stroke="#138963" strokeWidth=".7"/>
    </>}
  </svg>
}

export function SpeedArt({index,count}: {index:number; count:number}) {
  const angle = (step:number) => -100 + 200 * step / (count - 1)
  return <svg className="choice-art speed-art" viewBox="0 0 60 44" aria-hidden="true">
    <path d="M9 33a22 22 0 1 1 42 0Z" fill="#203f56"/>
    <path d="M12 30a18.3 18.3 0 1 1 36 0" fill="none" stroke="#648198" strokeWidth="2"/>
    {Array.from({length:count},(_,i) => <path key={i} d="M30 8.5v4" strokeWidth="2.5" strokeLinecap="round"
      transform={'rotate('+angle(i)+' 30 27)'} stroke={i <= index ? '#fff' : '#a7bdce'}/>)}
    <path d="M28 27 30 12 32 27Z" fill="#ffb35e" transform={'rotate('+angle(index)+' 30 27)'}/>
    <circle cx="30" cy="27" r="3" fill="white"/>
    <rect x="17" y="35" width="26" height="2.5" rx="1.25" fill="currentColor" opacity=".24"/>
    <rect x="17" y="35" width={26 * (index + 1) / count} height="2.5" rx="1.25" fill="currentColor"/>
  </svg>
}
