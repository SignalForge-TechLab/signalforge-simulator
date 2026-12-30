import type { Paint } from './palette.ts'
import type { XY } from './sites.ts'

// 좌표는 가상 도면 단위다. 표시 효과를 위한 주택가 두 블록만 교체한다.
export const impactSites: XY[] = [[-246, 47], [242, 76]]
export const poles: XY[] = [[102,-150],[10,-150],[-85,-150],[-178,-150],[-178,-73],
  [0,-82],[0,-14],[0,73],[-73,73],[135,-82],[135,0],[100,0],[200,0],[200,-82]]
export const yardLights: XY[] = [[-133,73],[-35,73],[62,34],[125,30],[-131,-60],[-36,-65],[44,-24],[139,-91]]
export const streetLights: XY[] = []
for (const x of [-200,0,200]) for (const y of [-164,0,164]) {
  for (const sign of [-1,1]) streetLights.push([x+sign*59,y+10],[x+10,y+sign*53])
}
type Draw = {
  rect: (x:number,y:number,w:number,d:number,paint:Paint,top?:number,bottom?:number)=>void
  tree: (x:number,y:number,i:number)=>void
  shape: (points:XY[],paint:Paint,top?:number,bottom?:number,kind?:'shadow')=>void
  round: (x:number,y:number,r:number,length?:number,n?:number)=>XY[]
  variant: (version?:'intact'|'ruins')=>void
}

// 곡선의 두 가장자리를 반대 방향으로 연결해 한 장의 포장면으로 만든다.
export function neighborhood({ rect, tree, shape, round, variant }: Draw) {
  function ribbon(start:number, end:number, y:(x:number)=>number, width:number, paint:Paint) {
    const xs = Array.from({length: 81},(_,i)=>start+(end-start)*i/80)
    const edge = (side:number) => xs.map((x):XY=>[x,y(x)+side*width/2])
    shape([...edge(-1), ...edge(1).reverse()],paint)
  }
  const river = (x:number) => 245 + 18*Math.sin(x/162) + 7*Math.sin(x/88)
  ribbon(-2190,2190,river,115,'park')
  ribbon(-2190,2190,river,87,'water')
  for (let i=0; i<120; i++) {
    const x=(i*113%1600)-800
    rect(x,river(x)+i*31%68-34,6+(i%7)*2,.65,'wave')
  }
  for (const bank of [-1,1]) {
    const path=(x:number)=>river(x)+bank*52
    ribbon(-1000,1000,path,3.6,'stone')
    for (let x=-780;x<800;x+=21) if (Math.abs(x-Math.round(x/200)*200)>17)
      tree(x,path(x)+bank*4,Math.abs(x))
  }

  // 4개 부지와 다리 사이에는 직선, 그 바깥에는 굽은 길과 회전교차로를 둔다.
  for (let row=-12;row<=12;row++) {
    if (row===1) continue
    const y=row*164
    const road=(x:number)=> y + (Math.abs(x)>210 ? Math.sin((Math.abs(x)-210)/61)*8 : 0)
    for (const [w,paint] of [[24,'curb'],[17,'road'],[.75,'stripe']] as const)
      ribbon(-2190,2190,road,w,paint)
  }
  for (let x=-2000;x<=2000;x+=200) {
    rect(x,0,23,4380,'curb')
    rect(x,0,17,4380,'road')
    rect(x,0,.75,4380,'stripe')
    if (Math.abs(x)>830) continue
    const y=river(x)
    for(const sign of [-1,1]) {
      rect(x+sign*10.5,y,1.2,104,'trim',1)
      for (const off of [-45,45]) rect(x+sign*10.5,y+off,2,2,'stone',3)
    }
  }
  for (const x of [-400,400]) {
    for (const [r,paint] of [[32,'curb'],[29,'road'],[19,'stripe'],[17,'park']] as const)
      shape(round(x,0,r),paint)
    for(const i of [-7,0,7]) tree(x+i,Math.abs(i)-4,i+9)
  }
  // 하단 주거 구역은 아파트와 상가, 별도 놀이터가 있는 소공원이다.
  function apartment(x:number,y:number,floors:number) {
    const h=floors*3.5
    shape([[x-20,y-9],[x+20,y-9],[x+35,y-24],[x-5,y-24]],"shadow",0,0,"shadow")
    for(let f=0;f<floors;f++) {
      rect(x,y,41,19,'urban',3.5*f+1.4,3.5*f)
      rect(x,y,41,19,'urbanGlass',3.5*(f+1),3.5*f+1.4)
      if ((f+x)%3) rect(x-8+f%3*7,y-9.6,5,.5,'porch',3.5*f+3,3.5*f+1.6)
    }
    for (const dx of [-18,-10,0,10,18]) rect(x+dx,y,1.7,20,'stone',h)
    rect(x,y,43,21,'stone',h+1,h)
    rect(x+4,y,12,8,'tile',h+4,h+1)
  }
  for(const x of [-300,-100,100,300]) {
    rect(x,-246,164,131,'lawn')
    if (x===100) {
      shape(round(x,-241,50,24),'park')
      shape(round(x,-241,42,24),'curb')
      shape(round(x,-241,39,24),'lawn')
      shape(round(x,-241,23,18),'earth')
      for (const dx of [-13,9]) {
        rect(x+dx,-241,9,9,'blueRoof',6)
        rect(x+dx,-241,12,12,'tile',8,6)
      }
      rect(x,-241,20,4,'clay',5,4)
      for(let j=0;j<4;j++) rect(x+9,-246-j*3,5,4,'red',5-j)
    } else {
      rect(x,-250,162,13,'curb')
      for (const sign of [-1,1]) for(const i of [-1,0,1]) {
        apartment(x+i*54,-248+sign*34,6+(i+sign+2)%4)
      }
    }
    for(let j=0;j<11;j++) tree(x-77+j*15,-191,j)
  }
  // 소공원 앞 도로의 차량은 비교 대상의 규모와 무관한 장식이다.
  for (const sign of [-1,1]) {
    for(const x of [-245,-134,-86,57,142,281]) {
      const y=sign*164+sign*4.5+ (Math.abs(x)>210?Math.sin((Math.abs(x)-210)/61)*8:0)
      const dx=x+sign*6
      rect(dx,y,5.5,2.8,x%3?'clay':'tile',1.4)
      rect(dx,y,3.5,2.5,'glass',2.1,1.4)
    }
    const x=sign*300
    // 상점가와 전면 광장
    rect(x,-85,153,125,'lot')
    for (let i=-1;i<2;i++) {
      const y=-84+i*39
      rect(x+sign*26,y,81,32,'urbanGlass',9)
      rect(x+sign*26,y,84,35,'stone',11,9)
      rect(x+sign*26,y-17,81,3,i?'greenRoof':'tile',7,6)
      rect(x+sign*39,y,9,8,'trim',13,11)
      for (let j=0;j<6;j++) rect(x+sign*26-33+j*13,y-16,8,.4,'porch',5,1)
      for (let j=0;j<5;j++) rect(x-sign*51,y-16+j*7,15,.9,'stripe')
    }
    for(let i=0;i<9;i++) tree(x-sign*74,-144+16*i,i)
    // 양옆 배경에만 전후 차이를 낸다. 멀쩡한 집도 일부 남긴다.
    rect(x,84,157,128,'lawn')
    for (const dy of [43,87,130]) {
      const hx=sign*351
      rect(hx,dy,27,20,'plaster',9)
      rect(hx,dy,30,22,'clay',11,9)
      rect(hx,dy,30,13,'clay',13,11)
      rect(hx,dy-10,13,.6,'porch',6,3)
      tree(hx-sign*18,dy+7,dy)
    }
    variant('intact')
    for (const dx of [239,293]) for (const y of [45,83,126]) {
      const roof=(dx+y)%3 ? 'clay' : 'tile'
      rect(sign*dx+5,y-5,32,27,'ash')
      rect(sign*dx,y,25,18,'plaster',9)
      rect(sign*dx,y,27,20,roof,11,9)
      rect(sign*dx,y,27,13,roof,12,11)
      rect(sign*dx,y,27,5,roof,13,12)
      for (const off of [-6,5]) rect(sign*dx+off,y-9,6,1,'porch',6,3)
      tree(sign*dx+19,y,dx)
    }
    variant('ruins')
    wreckage(sign,rect,shape)
    variant()
  }
  // 구역 경계의 인입탑과 배전주. 전류량과 실제 배선 규격을 추정하지 않는다.
  for (const [x,y] of poles) {
    rect(x,y,1.1,1.1,'pole',9)
    rect(x,y,4.3,.8,'pole',8.7,7.9)
  }
  for(const [x,y] of streetLights) {
    rect(x,y,.65,.65,'pole',5)
    rect(x,y,1.6,1.6,'lamp',5.6,5)
  }
  for (let k=0;k<6;k++) {
    const span=6-k*.85
    for (const a of [-1,1]) for(const b of [-1,1]) rect(246+a*span,-59+b*span,1.3,1.3,'urbanGlass',k*5+5,k*5)
    rect(246,-59,span*2+2,span*2+2,'trim',5*k+5.6,5*k+5)
  }
  for(const h of [21,26,31]) rect(246,-59,24,2,'urbanGlass',h+1,h)
}

// 결정적 잔해 배치. 붕괴한 벽 단면, 그을음, 철근과 기울어진 슬래브를 작은 입체로 나눈다.
function wreckage(sign:number, rect:Draw['rect'], shape:Draw['shape']) {
  let seed=531+sign
  function pick() { seed=(seed*16807)%2147483647; return seed/2147483647 }
  const rock = (x:number,y:number,w:number,d:number,material:Paint,h=0) => {
    const angle=pick()*Math.PI
    shape(Array.from({length:8},(_,k):XY=>{
      const a=k*Math.PI/4,r=.62+.38*pick()
      const dx=w*Math.cos(a)*r,dy=d*Math.sin(a)*r
      return [x+dx*Math.cos(angle)-dy*Math.sin(angle),y+dx*Math.sin(angle)+dy*Math.cos(angle)]
    }),material,h)
  }
  rect(sign*271,84,110,124,'earth')
  for(let i=0;i<95;i++) {
    const x=sign*(221+pick()*101), y=26+pick()*114
    rock(x,y,3+pick()*6,3+pick()*5,i%2?'rubble':'ash')
    rock(x,y,1+pick()*4,2,i%4?'concrete':'rust',.4+pick()*.6)
  }
  for (const dx of [244,294]) for (const y of [45,85,126]) {
    const x=sign*(dx+pick()*6-3)
    rect(x,y,43,28,'rubble')
    rock(x,y,21,20,'ash')
    rock(x-3,y,16,13,'char')
    for (let j=0;j<5;j++) {
      const h=1+pick()**2*(dx===244 && y<100?6:18)
      rect(x-16+j*8,y+12,8,2,'rubble',h)
      rect(x-18,y-9+j*5,2,5,'concrete',h*.53)
      if (j%2) rect(x-16+j*8,y+12,.55,.55,'rust',h+3,h)
    }
    for (let j=0;j<26;j++) {
      const a=x+pick()*43-21,b=y+pick()*33-16
      rock(a,b,1.5+pick()*5,.6+pick()*2.2,
        (['char','rubble','concrete','ash','rust','concrete'] as const)[j%6]!, .5+pick()*5)
    }
  }
}
