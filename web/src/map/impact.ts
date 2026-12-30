import type { Map } from 'maplibre-gl'
import { lngLat } from './sites.ts'
import { impactSites } from './neighborhood.ts'

// 한 번만 재생하는 무음 도입부다. 진행 시간은 모의 정전 시간과 독립적이다.
export const strikeAt = 1.25
export const introSeconds = 5.4
const clamp = (p:number) => Math.min(1,Math.max(0,p))
const noise = (i:number) => Math.sin(i*337 + 93) * .5 + .5
type Brush = CanvasRenderingContext2D

function glow(ctx:Brush, x:number, y:number, r:number, rgb:string, opacity:number) {
  if (opacity <= 0 || r < .1) return
  const gradient=ctx.createRadialGradient(x,y,0,x,y,r)
  gradient.addColorStop(0, 'rgba('+rgb+','+opacity+')')
  gradient.addColorStop(.47,'rgba('+rgb+','+opacity*.65+')')
  gradient.addColorStop(1,'rgba('+rgb+',0)')
  ctx.fillStyle=gradient
  ctx.fillRect(x-r,y-r,r*2,r*2)
}

function trail(ctx:Brush, time:number, direction:number) {
  const end=clamp(1+time)
  const fade=clamp(1-time*2)
  if (!end || !fade) return
  ctx.save()
  ctx.scale(direction,1)
  // 방향을 따라 가늘어지는 꼬리와 바람에 남는 연무.
  const x=(t:number)=> (t-1)*325
  const y=(t:number)=> (t-1)*(255+t*110)
  for (let j=0;j<=50;j++) {
    const t=end-j/68
    const age=j/50+Math.max(0,time)
    glow(ctx,x(t)+age*noise(j)*18,y(t),3+age*16,'217,224,231',.48*(1-j/50)*fade)
  }
  ctx.lineCap='round'
  const tail=end-.2
  const grad=ctx.createLinearGradient(x(tail),y(tail),x(end),y(end))
  grad.addColorStop(0,'#ffa75300'); grad.addColorStop(.82,'#ffb047'); grad.addColorStop(1,'#fffde7')
  ctx.strokeStyle=grad; ctx.lineWidth=3.2;ctx.globalAlpha=fade
  ctx.beginPath();ctx.moveTo(x(tail),y(tail));ctx.lineTo(x(end),y(end));ctx.stroke()
  glow(ctx,x(end),y(end),16,'255,153,55',.83)
  glow(ctx,x(end),y(end),6,'255,255,240',1)
  ctx.restore()
}

// 겹치는 원의 경계가 보이지 않도록 여러 크기의 노이즈를 조합한 열 분포를 그린다.
// 작은 텍스처 한 장만 두 지점에서 재사용하며 종료하면 추가 프레임을 요청하지 않는다.
const side=144
const heights=Float32Array.from({length:256*256},(_,i)=>Math.sin(i*172.17+Math.cos(i*572.3)*37))
let flame:CanvasRenderingContext2D | null = null
function sample(x:number,y:number) {
  const i=Math.floor(x), j=Math.floor(y)
  const u=x-i, v=y-j, a=i&255, b=(i+1)&255, c=(j&255)*256, d=((j+1)&255)*256
  return (heights[c+a]!*(1-u)+heights[c+b]!*u)*(1-v)+(heights[d+a]!*(1-u)+heights[d+b]!*u)*v
}
function fire(ctx:Brush,t:number,seed:number,radius:number) {
  if (!flame) {
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=side
    flame=canvas.getContext('2d')
  }
  if (!flame) return
  const pixels=flame.createImageData(side,side)
  const half=side/2
  for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
    const x=i/half-1,y=j/half-1
    const a=x*3.5+seed, b=y*3.5+t*3
    const v=sample(a,b)*.32+sample(a*2,b*2+t)*.19+sample(a*5,b*5)*.11+sample(a*12,b*12-t)*.06
    const f=.88-x*x-y*y+v-t*.47
    const at=4*(i+j*side)
    pixels.data[at]=92+f*500
    pixels.data[at+1]=30+f*268
    pixels.data[at+2]=12+Math.max(f-.42,0)*300
    pixels.data[at+3]=clamp((f+.14)*4)*clamp(1.7-t)*235
  }
  flame.putImageData(pixels,0,0)
  const r=radius*71
  ctx.drawImage(flame.canvas,-r+t*6,-r*1.16-49*t,2*r,1.78*r)
}

function plume(ctx:Brush, t:number, seed:number) {
  if (t < 0) return
  const heat=Math.exp(-1.8*t)
  const radius=1-Math.exp(-5*t)
  ctx.save()
  // 충격파와 먼지의 타원은 지면을 따르고 파편은 포물선을 그린다.
  ctx.scale(1,.58)
  if(t<1.35) {
    ctx.strokeStyle='rgba(255,204,144,' + .69*(1-t/1.35)**2 + ')'
    ctx.lineWidth=1+t*5
    ctx.beginPath();ctx.arc(0,0,165*(1-Math.exp(-2.6*t)),0,Math.PI*2);ctx.stroke()
  }
  glow(ctx,0,0,171,'255,106,24',Math.min(.87,1.5*heat))
  for (let i=0;i<24;i++) {
    const a=i*2.4
    const d=radius*(28+noise(i)*37)
    glow(ctx,Math.cos(a)*d,Math.sin(a)*d,8+25*radius,'156,132,114',.56*clamp(1-t/2))
  }
  ctx.restore()
  // 불기둥 뒤로 흙먼지가 먼저 퍼진 뒤 가장자리부터 식어 가는 작은 연기 덩어리.
  for(let i=0;i<32;i++) {
    const a=i*2.399+seed
    const d=(22+noise(i)*37)*radius
    const x=Math.cos(a)*d+t*6
    const y=Math.sin(a)*d*.64-t*(34+noise(i)*28)
    const r=(8+noise(i+14)*14)*radius+6*t
    const pct=clamp(1-t/2.7)
    const fill=ctx.createRadialGradient(x*.85,y+4,0,x,y,r)
    fill.addColorStop(0,'rgba(154,112,78,'+pct*.9+')')
    fill.addColorStop(.75,'rgba(65,59,56,'+pct*.75+')')
    fill.addColorStop(1,'rgba(47,44,41,0)')
    ctx.fillStyle=fill;ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  for(let i=0;i<38;i++) {
    const age=t-.037*i
    if (age<0) break
    const drift=age*13
    const life=clamp(age*3)*clamp(1-age/3.3)
    const spread=(noise(seed+i)-.5)*2
    const r=12+14*noise(i+17)+Math.sqrt(age)*19
    const x=spread*r*.81+drift+Math.sin(age*3+i)*6
    const y=-age*(34+noise(i+200)*25)-11
    glow(ctx,x,y,r*1.45,i%2?'48,48,53':'79,76,73',life*.71)
    glow(ctx,x-5,y-6,r*.91,'146,130,115',life*.34)
  }
  if(t < 2.7) {
    for(let i=0;i<44;i++) {
      const a=7.3*i+seed
      const life=clamp(1-t/(.25+noise(i+24)*1.2))
      if(!life) continue
      const x=Math.sin(a)*(37+138*noise(i))*t
      const y=-t*(48+164*noise(i+9))+167*t*t
      ctx.strokeStyle='rgba(255,207,117,'+life+')'
      ctx.lineWidth=1+noise(i)
      ctx.beginPath();ctx.moveTo(x*.91,y+.1*t*(90-160*t));ctx.lineTo(x,y);ctx.stroke()
      glow(ctx,x,y,5,'255,123,25',life)
    }
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    for(let i=0;i<19;i++) {
      const size=1-Math.exp(-12*t)
      const r=(10+noise(i+33)*26)*size
      const x=Math.sin(i+seed)*r*.83
      const y=-(8+noise(i)*40)*size-t*12
      glow(ctx,x,y,r*1.3,'255,66,6',.55*Math.exp(-1.95*t))
      glow(ctx,x,y+6,r*.65,'255,185,59',.84*Math.exp(-3*t))
    }
    glow(ctx,0,-9,90,'255,132,19',heat*.9)
    glow(ctx,0,-12,39,'255,251,214',Math.exp(-3.4*t))
    ctx.restore()
    if (t<1.9) fire(ctx,t,seed,radius)
    glow(ctx,0,-9,55,'255,236,163',Math.exp(-2.5*t))
  }
}

export function drawImpact(canvas:HTMLCanvasElement, map:Map, t:number) {
  const {clientWidth:w,clientHeight:h}=canvas
  const ratio=Math.min(devicePixelRatio,2)
  const ctx=canvas.getContext('2d')
  if (!ctx) return
  if (canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)) {
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,w,h)
  const scale=Math.min(1.5,Math.max(.48,h/645))
  impactSites.forEach((point,i)=>{
    const p=map.project(lngLat(point))
    const age=t-strikeAt-i*.29
    ctx.save()
    ctx.translate(p.x,p.y)
    ctx.scale(scale,scale)
    ctx.globalAlpha=clamp((introSeconds-t)/.85)
    trail(ctx,age,i?1:-1)
    plume(ctx,age,i*41)
    ctx.restore()
  })
}
