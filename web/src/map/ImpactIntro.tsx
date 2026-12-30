import type { Map } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { createImpactRenderer } from './impact'
import { damageStage, introSeconds, waves } from './scenePlan'
import { showDamage } from './style'
import './intro.css'

type Props = { map:Map; onReplay:()=>void; overview:boolean; onOverview:()=>void; running:boolean }

export function ImpactIntro({ map, onReplay, overview, onOverview, running }: Props) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [motion,setMotion]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  // 지도를 기다리는 동안 이미 재생을 시작했다면 도입부로 덮지 않는다.
  const [playing,setPlaying]=useState(motion && !running)
  const [damage,setDamage]=useState(true)
  const [stage,setStage]=useState(0)
  const visible = playing ? stage : damage ? waves.length : 0
  const flight=useRef(0)
  const fire=useRef(0)
  useEffect(()=>{ showDamage(map,visible) },[map,visible])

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
    const stop=()=>setPlaying(false)
    const key=(e:KeyboardEvent)=>{ if (['Escape',' ','Enter','ArrowLeft','ArrowRight'].includes(e.key)) stop() }
    const skip=(e:Event)=>{ if (!(e.target as Element)?.closest?.('.impact-caption')) stop() }
    document.addEventListener('keydown',key)
    document.addEventListener('pointerdown',skip,true)
    document.addEventListener('wheel',skip)
    document.addEventListener('visibilitychange',stop)
    return ()=>{
      document.removeEventListener('keydown',key)
      document.removeEventListener('pointerdown',skip,true)
      document.removeEventListener('wheel',skip)
      document.removeEventListener('visibilitychange',stop)
    }
  },[playing])

  // 도입부와 모의 시계는 독립이다. 일시정지하면 불씨만 남기고 후속 장면은 멈춘다.
  useEffect(()=>{
    if (!motion || !damage || !canvas.current) return
    const renderer=createImpactRenderer(canvas.current,map)
    if (!renderer) return
    const start=performance.now()
    let last=start, frame=0, landed=0
    const next=(now:number)=>{
      if(!canvas.current) return
      const elapsed=(now-start)/1000
      if(playing && elapsed>=introSeconds) { setPlaying(false); return }
      frame=requestAnimationFrame(next)
      const delta=now-last
      if(!map.isMoving() && delta < (playing || running ? 15 : 48)) return
      last=now
      if (playing && damageStage(elapsed)!==landed) {
        landed=damageStage(elapsed)
        setStage(landed)
      }
      const dt=Math.min(delta,120)/1000
      fire.current+=dt
      if (!playing && running) flight.current+=dt
      renderer.draw({
        intro:playing?elapsed:null, flight:running?flight.current:null, fire:fire.current,
      })
    }
    frame=requestAnimationFrame(next)
    return ()=>{ cancelAnimationFrame(frame); renderer.dispose() }
  },[playing,running,motion,damage,map])

  function replay(){
    onReplay()
    setDamage(true)
    setStage(0)
    flight.current=0
    setPlaying(true)
  }
  return <>
    {motion && damage && <canvas aria-hidden="true" ref={canvas} className="impact-canvas"
      data-stage={visible} data-scene={playing?'intro':running?'flight':'embers'}/>}
    {playing && <button className="impact-caption" onClick={()=>setPlaying(false)} aria-label="가상 피격 장면 건너뛰기">
      <i/> 가상 피격 장면 <span>건너뛰기</span><Icon name="last" size={14}/>
    </button>}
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
