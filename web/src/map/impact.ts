import type { Map } from 'maplibre-gl'
import { lngLat, circumference, type XY } from './sites.ts'
import { waves, echoes, loopSeconds } from './scenePlan.ts'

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
  ctx.strokeStyle=grad; ctx.lineWidth=2.25;ctx.globalAlpha=fade
  ctx.beginPath();ctx.moveTo(x(tail),y(tail));ctx.lineTo(x(end),y(end));ctx.stroke()
  if (time < 0) {
    ctx.save()
    ctx.translate(x(end),y(end))
    ctx.rotate(.82)
    ctx.fillStyle='#334054'; ctx.strokeStyle='#ffe7bb'; ctx.lineWidth=.9
    ctx.beginPath(); ctx.moveTo(11,0); ctx.lineTo(5,-2); ctx.lineTo(-3,-2)
    ctx.lineTo(-5,-4); ctx.lineTo(-5,4); ctx.lineTo(-3,2); ctx.lineTo(5,2)
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore()
  }
  glow(ctx,x(end)-5,y(end)-5,11,'255,153,55',.83)
  glow(ctx,x(end)-5,y(end)-5,4,'255,255,240',1)
  ctx.restore()
}

// 겹치는 원의 경계가 보이지 않도록 여러 크기의 노이즈를 조합한 열 분포를 그린다.
// 큰 화염은 충격 직후에만 그리고, 잔불은 아래에서 미리 계산한 프레임을 공유한다.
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

// 상승하는 난류를 작은 순환 텍스처로 보관한다. 건물이 늘어도 매번 픽셀을 다시 계산하지 않는다.
const frames: HTMLCanvasElement[] = []
function emberFrame(t: number) {
  const k = Math.floor(t * 22) % 32
  if (frames[k]) return frames[k]
  const sprite = document.createElement('canvas')
  const w = sprite.width = 64, h = sprite.height = 88
  const brush = sprite.getContext('2d')!
  const pixels = brush.createImageData(w,h)
  const phase = k / 32
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const u = 1-j/h, x = i/w*2-1
    const ripple = (time:number) => sample(x*4,u*4-time*7)*.22 +
      sample(x*10,u*9-time*12)*.14 + sample(x*17,u*16-time*21)*.09
    const turbulence = ripple(phase)*(1-phase)+ripple(phase-1)*phase
    const heat = .77-u - Math.abs(x-u*.17+turbulence*.26)*.88 + turbulence
    const n = 4*(j*w+i)
    pixels.data[n] = 255
    pixels.data[n+1] = 57+heat*402
    pixels.data[n+2] = 9+Math.max(0,heat-.31)*414
    pixels.data[n+3] = 255*clamp((heat+.07)*6)*clamp(u*10)*clamp((1-Math.abs(x))*8)
  }
  brush.putImageData(pixels,0,0)
  frames[k] = sprite
  return sprite
}

let smoke:HTMLCanvasElement | undefined
function smokePuff() {
  if (!smoke) {
    smoke=document.createElement('canvas')
    smoke.width=smoke.height=96
    const ctx=smoke.getContext('2d')!
    glow(ctx,48,48,48,'33,26,27',.65)
    glow(ctx,39,40,33,'153,111,91',.21)
    for(let i=0;i<16;i++) {
      glow(ctx,48+Math.sin(i*5)*25,48+Math.cos(i*2)*25,15+6*noise(i),'58,46,45',.19)
    }
  }
  return smoke
}

function smoulder(ctx:Brush, t:number, seed:number, opacity:number) {
  ctx.save()
  const f = .92+.1*Math.sin(t*8+seed)+.06*Math.cos(t*15+seed)
  ctx.globalAlpha=opacity
  // 연무는 발생 지점에서 위로 퍼지고 지면에는 불빛이 길게 비친다.
  for (let i=0;i<12;i++) {
    const age=(t*.24+i/12+seed*.13)%1
    const r=8+age*34
    const x=age*32+Math.sin(i*41+age*6+seed)*r*.45
    const y=-age*118-6
    const sprite=smokePuff()
    ctx.globalAlpha=opacity*(1-age)
    ctx.drawImage(sprite,x-r*1.4,y-r*1.4,r*2.8,r*2.8)
  }
  ctx.globalAlpha=opacity
  ctx.save()
  ctx.scale(1,.47)
  glow(ctx,0,0,61*f,'255,75,9',.57)
  glow(ctx,0,-4,28*f,'255,134,20',.76)
  ctx.restore()
  glow(ctx,0,-14,74*f,'255,77,10',.23)
  glow(ctx,0,-12,36*f,'255,83,8',.56)
  for (let j=0;j<3;j++) {
    const x=(j-1)*10
    const s=(j===1 ? 36 : 17+noise(j+seed)*10)*f
    ctx.drawImage(emberFrame(t+seed+j*.4),x-s*.45,-s+3,s*.9,s)
  }
  ctx.globalCompositeOperation='lighter'
  glow(ctx,0,-8,13*f,'255,118,22',.53)
  for (let i=0;i<10;i++) {
    const age=(t*.57+i*.31)%1
    const x=Math.sin(seed+i*23+age*4)*(5+age*15)+12*age
    const y=-age*(19+noise(i+seed)*40)
    ctx.fillStyle='rgba(255,177,69,'+(1-age)+')'
    ctx.fillRect(x,y,1.3,2.4)
  }
  ctx.restore()
}

// 공중의 작은 쿼드콥터 실루엣과 항법등. 통계에 사용되는 지점이나 경로가 아니다.
function drone(ctx:Brush, t:number, w:number, h:number, reverse:boolean) {
  const p=t/5.9
  if (p<0 || p>1) return
  const size=clamp(w/1400)*.5+.65
  ctx.save()
  ctx.translate((reverse?1.03-p*1.06:p*1.06-.03)*w,
    h*((reverse ? .43 : .26)+.095*Math.sin(p*4.7)) + 3*Math.sin(t*4))
  ctx.scale(reverse?-size:size,size)
  ctx.rotate(.14)
  ctx.lineCap='round'
  for (const side of [-1,1]) for (const arm of [-1,1]) {
    const x=side*11, y=arm*5
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y)
    ctx.strokeStyle='#d3dce2';ctx.lineWidth=3.4;ctx.stroke()
    ctx.strokeStyle='#142230';ctx.lineWidth=2.6;ctx.stroke()
    ctx.beginPath();ctx.ellipse(x,y-1,6,1.5,0,0,Math.PI*2)
    ctx.fillStyle='#152332bb';ctx.fill()
    ctx.strokeStyle='#fff9';ctx.lineWidth=.7;ctx.stroke()
    ctx.fillStyle=side>0?'#efffff':'#ff5835';ctx.fillRect(x-1.1,y,2.2,1.8)
  }
  ctx.fillStyle='#132337';ctx.strokeStyle='#bdcfdb';ctx.lineWidth=1
  ctx.beginPath();ctx.ellipse(0,0,7,4,0,0,Math.PI*2);ctx.fill();ctx.stroke()
  glow(ctx,-4,1,5,'255,53,17',.45+.4*Math.sin(t*7))
  ctx.restore()
}

export type SceneTime = { intro:number|null; flight:number|null; fire:number }

export function drawImpact(canvas:HTMLCanvasElement, map:Map, clock:SceneTime) {
  const {clientWidth:w,clientHeight:h}=canvas
  const ratio=Math.min(devicePixelRatio,1.5)
  const ctx=canvas.getContext('2d')
  if (!ctx || !w || !h) return
  if (canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)) {
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,w,h)
  const scale=Math.max(.32,Math.min(2.2,512*2**map.getZoom()/circumference*.65))
  const at = (point:XY, draw:()=>void) => {
    const p=map.project(lngLat(point))
    if (p.x < -210 || p.x > w+210 || p.y < -130 || p.y > h+250) return
    ctx.save()
    ctx.translate(p.x,p.y)
    ctx.scale(scale,scale)
    draw()
    ctx.restore()
  }
  const {intro,flight,fire}=clock
  const t=intro ?? Infinity
  // 불길은 각 단계가 지난 다음에만 남는다. 수요·공급 레이어보다 낮게 그린다.
  // 카메라 회전·축소 중에도 잔불과 연기가 네 시설이나 그 사이의 전선을 덮지 않게 한다.
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,w,h)
  const core:XY[]=[[-193,-157],[193,-157],[193,157],[-193,157]]
  core.forEach((point,i)=>{
    const p=map.project(lngLat(point))
    if (i===0) ctx.moveTo(p.x,p.y)
    else ctx.lineTo(p.x,p.y)
  })
  ctx.closePath()
  ctx.clip('evenodd')
  waves.forEach(({at:start,points},i)=>{
    const age=t-start
    if (age<.32) return
    points.forEach(([x,y],j)=>{
      const seed=2*i+j+1
      const opacity=clamp((age-.32)/.92)
      at([x,y],()=>smoulder(ctx,fire,seed,opacity))
      const offset=Math.sign(x)*(Math.abs(x)<260?40:-23)
      if (y<0 || y>160) {
        at([x+Math.sign(x)*49,y-22],()=>{
          ctx.scale(.72,.82)
          smoulder(ctx,fire,seed+50,opacity)
        })
      }
      at([x+offset,y+6],()=>{
        ctx.scale(.58,.58)
        smoulder(ctx,fire,seed+20,opacity*.88)
      })
    })
  })
  const lastStart=waves.at(-1)!.at
  if (t>lastStart+.4) {
    for(const x of [39,162]) at([x,-234],()=>{
      ctx.scale(.65,.62)
      smoulder(ctx,fire,x,clamp(t-lastStart-.4))
    })
  }
  ctx.restore()
  const travel=intro ?? flight
  if (travel===null) return
  const plan=intro===null?echoes:waves
  const phase=intro===null?travel%loopSeconds:travel
  plan.forEach(({at:start,points},i)=>{
    const age=phase-start
    if(age < -1 || age>4.8) return
    points.forEach((point,j)=>at(point,()=>{
      ctx.scale(.66,.66)
      trail(ctx,age,point[0]>0?1:-1)
      ctx.scale(.88,.88)
      plume(ctx,age,i*41+j*23)
    }))
  })
  drone(ctx,phase-.25,w,h,false)
  drone(ctx,phase-(intro===null?10:5.9),w,h,true)
  if (intro===null) drone(ctx,phase-21,w,h,false)
}
