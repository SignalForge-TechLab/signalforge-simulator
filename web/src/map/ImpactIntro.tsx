import type { Map } from 'maplibre-gl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { createImpactRenderer } from './impact'
import { damageStage, introSeconds, waves } from './scenePlan'
import { showDamage } from './style'
import './intro.css'

type Props = {
  map: Map
  awaitingIntro: boolean
  onIntroEnd: (completed: boolean) => void
  onReplay: () => void
  overview: boolean
  onOverview: () => void
  running: boolean
}

export function ImpactIntro({ map, awaitingIntro, onIntroEnd, onReplay, overview, onOverview, running }: Props) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [motion,setMotion]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  // 첫 장면은 모의 재생기로, 다시 보기는 지도 안에서만 관리한다.
  const [replaying,setReplaying]=useState(false)
  const playing = motion && (awaitingIntro || replaying)
  const finish = useCallback((completed: boolean) => {
    if (replaying) {
      setReplaying(false)
    } else if (awaitingIntro) {
      onIntroEnd(completed && !document.hidden && !document.querySelector('dialog[open]'))
    }
  }, [awaitingIntro, replaying, onIntroEnd])
  const [damage,setDamage]=useState(true)
  const [stage,setStage]=useState(0)
  const visible = playing ? stage : damage ? waves.length : 0
  const flight=useRef(0)
  const fire=useRef(0)
  useEffect(()=>{ showDamage(map,visible) },[map,visible])

  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)')
    const change=()=>setMotion(!query.matches)
    query.addEventListener('change',change)
    return ()=>query.removeEventListener('change',change)
  },[])

  useEffect(()=>{
    // 화면을 벗어나거나 직접 조작한 경우에는 자동으로 시계를 켜지 않는다.
    if (!motion || document.hidden || document.querySelector('dialog[open]')) {
      finish(false)
      return
    }
    if (!playing) return
    const stop=()=>finish(false)
    const key=(e:KeyboardEvent)=>{
      if ((e.key===' ' || e.key==='Enter') && (e.target as Element)?.closest?.('.impact-caption,.fold-toggle')) return
      if (['Escape',' ','Enter','ArrowLeft','ArrowRight'].includes(e.key)) stop()
    }
    const skip=(e:Event)=>{ if (!(e.target as Element)?.closest?.('.impact-caption,.fold-toggle')) stop() }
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
  },[playing,motion,finish])

  // 도입부와 모의 시계는 독립이다. 일시정지하면 불씨만 남기고 후속 장면은 멈춘다.
  useEffect(()=>{
    if (!motion || !damage || !canvas.current) return
    const renderer=createImpactRenderer(canvas.current,map)
    if (!renderer) { finish(false); return }
    const start=performance.now()
    let last=start, frame=0, landed=0
    const next=(now:number)=>{
      if(!canvas.current) return
      const elapsed=(now-start)/1000
      // 실제 애니메이션이 끝난 다음 프레임부터 모의 시계를 새로 시작한다.
      if(playing && elapsed>=introSeconds) { finish(true); return }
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
  },[playing,running,motion,damage,map,finish])

  function replay(){
    onReplay()
    setDamage(true)
    setStage(0)
    flight.current=0
    setReplaying(true)
  }
  return <>
    {motion && damage && <canvas aria-hidden="true" ref={canvas} className="impact-canvas"
      data-stage={visible} data-scene={playing?'intro':running?'flight':'embers'}/>}
    {playing && <button className="impact-caption" onClick={()=>finish(true)}
      title={awaitingIntro ? '건너뛰면 0시간부터 재생합니다. Esc를 누르면 멈춥니다.' : '현재 시각에서 멈춥니다.'}
      aria-label={awaitingIntro ? '가상 피격 장면 건너뛰고 재생' : '가상 피격 장면 건너뛰기'}>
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
