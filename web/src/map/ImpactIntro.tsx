import type { Map } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { drawImpact, introSeconds, strikeAt } from './impact'
import { showDamage } from './style'
import './intro.css'

// 자료 로딩 후 한 번, 이후에는 사용자가 명시적으로 요청할 때만 재생한다.
// 장면 전환은 시각화 전용이다. 운전 조건, 초기 연료, 재생 위치를 쓰지 않는다.
type Props = { map:Map; home:()=>void; overview:boolean; onOverview:()=>void }
export function ImpactIntro({ map, home, overview, onOverview }: Props) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [motion,setMotion]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [playing,setPlaying]=useState(motion)
  const [damage,setDamage]=useState(true)
  const [landed,setLanded]=useState(false)
  const visible = playing ? landed : damage
  const last=useRef(true)
  useEffect(()=>{
    if (last.current !== visible) showDamage(map,visible)
    last.current=visible
  },[map,visible])

  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)')
    const change=()=>{
      setMotion(!query.matches)
      if(query.matches) setPlaying(false)
    }
    query.addEventListener('change',change)
    return ()=>query.removeEventListener('change',change)
  },[])

  useEffect(()=>{
    if (!playing) return
    const start=performance.now()
    let frame=0
    let struck=false
    function stop() { setPlaying(false) }
    function next(now:number) {
      const t=(now-start)/1000
      if(t>=introSeconds || !canvas.current) return stop()
      if(!struck && t>=strikeAt) { struck=true;setLanded(true) }
      drawImpact(canvas.current,map,t)
      frame=requestAnimationFrame(next)
    }
    frame=requestAnimationFrame(next)
    const key=(e:KeyboardEvent)=>{ if (['Escape',' ','Enter','ArrowLeft','ArrowRight'].includes(e.key)) stop() }
    // 지도와 슬라이더를 조작하면 도입부를 바로 끝낸다. 별도의 팝업은 열지 않는다.
    const skip=(e:Event)=>{ if (!(e.target as Element)?.closest?.('.impact-caption')) stop() }
    document.addEventListener('keydown',key)
    document.addEventListener('pointerdown',skip,true)
    document.addEventListener('wheel',skip)
    document.addEventListener('visibilitychange',stop)
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown',key)
      document.removeEventListener('pointerdown',skip,true)
      document.removeEventListener('wheel',skip)
      document.removeEventListener('visibilitychange',stop)
    }
  },[playing,map])

  function replay(){
    home()
    setDamage(true)
    setLanded(false)
    setPlaying(true)
  }
  return <>
    {playing && <>
      <canvas aria-hidden="true" ref={canvas} className="impact-canvas"/>
      <button className="impact-caption" onClick={()=>setPlaying(false)} aria-label="가상 피격 장면 건너뛰기">
        <i/> 가상 피격 장면 <span>건너뛰기</span><Icon name="last" size={14}/>
      </button>
    </>}
    {!playing && <div className="impact-actions" role="group" aria-label="장면 설정">
      <button onClick={onOverview} aria-pressed={overview} aria-label="3D 전경" title={overview?'비교 화면으로 돌아가기':'3D 전경'}>
        <Icon name={overview?'close':'frame'} size={16}/><span>{overview?'비교 화면':'3D 전경'}</span></button>
      {motion && <button onClick={replay} title="가상 피격 장면 다시 보기" aria-label="가상 피격 장면 다시 보기">
        <Icon name="replay" size={16}/><span>피격 장면</span></button>}
      <button aria-pressed={damage} title={damage?'피해 흔적 숨기기':'피해 흔적 표시'} aria-label="피해 흔적"
        onClick={()=>setDamage(v=>!v)}><Icon name="layers" size={16}/><span>피해 흔적</span></button>
    </div>}
  </>
}
