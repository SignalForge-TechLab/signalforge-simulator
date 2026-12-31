import { neighborhood, yardLights } from './neighborhood.ts'
import type { FeatureCollection, Polygon } from 'geojson'
import { paints, type Paint } from './palette.ts'
import { lngLat, sites, type SiteId, type XY } from './sites.ts'

type Shape = {
  kind: 'land' | 'shadow' | 'solid' | 'site'
  paint: Paint
  day: string
  night: string
  bottom: number
  top: number
  stage?: number
  variant?: 'ruins' | 'intact'
  site?: SiteId
}

// 가상 평면도를 GeoJSON으로 생성한다. 외부 타일, 좌표 파일, 난수 시드가 필요 없다.
export function makeDistrict(): FeatureCollection<Polygon, Shape> {
  const shapes: FeatureCollection<Polygon, Shape> = { type: 'FeatureCollection', features: [] }
  let stage: number | undefined
  let variant: Shape['variant']
  let site: SiteId | undefined

  function shape(points: XY[], paint: Paint, top = 0, bottom = 0, kind?: Shape['kind']) {
    const [day, night] = paints[paint]
    const ring = points.map(lngLat)
    ring.push(ring[0]!)
    shapes.features.push({
      type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { paint, day, night, top, bottom, site, ...(variant ? { variant, stage } : {}), kind: kind ?? (top ? 'solid' : 'land') },
    })
  }

  // 모든 사각형은 중심과 폭, 깊이로 지정한다. 윗면의 고도가 있으면 입체 도형이다.
  const box = (x: number, y: number, w: number, d: number): XY[] => [
    [x-w/2, y-d/2], [x+w/2, y-d/2], [x+w/2, y+d/2], [x-w/2, y+d/2],
  ]
  function rect(x: number, y: number, w: number, d: number, paint: Paint, top = 0, bottom = 0) {
    shape(box(x, y, w, d), paint, top, bottom)
  }
  function round(x: number, y: number, radius: number, length = 0, n = 24): XY[] {
    return Array.from({ length: n }, (_, i) => {
      const angle = (i + .5) * 2 * Math.PI / n
      const half = Math.cos(angle) > 0 ? length/2 : -length/2
      return [x + half + radius * Math.cos(angle), y + radius * Math.sin(angle)]
    })
  }
  function tree(x: number, y: number, i: number) {
    const r = 2.8 + (Math.abs(i) % 4) * .4
    shape(round(x+3.2, y-3.6, r+.9, 0, 8), 'shadow', 0, 0, 'shadow')
    rect(x, y, 1.4, 1.4, 'wood', 3)
    shape(round(x, y, r, 0, 8), i % 3 ? 'tree' : 'leaf', r+2.4, 2)
    shape(round(x, y, r*.71, 0, 8), i % 3 ? 'leaf' : 'lightLeaf', r+3.9, r+2.4)
  }
  function building(x: number, y: number, w: number, d: number, floors: number, roof: Paint) {
    const h = floors * 4
    const [a,b,c] = box(x,y,w,d)
    const cast = ([u,v]:XY):XY=>[u+h*.64,v-h*.74]
    shape([a!,cast(a!),cast(b!),cast(c!),c!,b!],'shadow',0,0,'shadow')
    const wall = site ? 'roof' : 'urban'
    // 창문만 벽보다 조금 돌출시켜 회전했을 때도 층이 보이게 한다.
    const glass = !site ? 'urbanGlass' : 'glass'
    for (let f = 0; f < floors; f++) {
      rect(x, y, w, d, wall, f*4+1.3, f*4)
      rect(x, y, w, d, glass, f*4+4, f*4+1.3)
      if (site) {
        for (let j=3; j<w-1; j+=7) {
          const pattern=Math.abs(Math.round(x)+f*13+j*9)%11
          if (pattern<5) rect(x-w/2+j,y-d/2,4.6,.38,pattern<3?'warm':'panes',f*4+3.75,f*4+1.55)
        }
        for (let j=3; j<d-1; j+=7)
          if ((j+f)%3) rect(x+w/2,y-d/2+j,.38,4,'warm',f*4+3.75,f*4+1.55)
      }
    }
    if (site) {
      for (let j = 6; j < w - 2; j += 7) rect(x-w/2+j, y, 1.3, d+.72, 'roof', h)
      for (let j = 6; j < d - 2; j += 7) rect(x, y-d/2+j, w+.72, 1.2, 'roof', h)
    }
    rect(x, y, w+1, d+1, roof, h+1.2, h)
    // 옥상 가장자리를 따르는 얇은 띠. 전력이 공급될 때만 건물 윤곽이 빛난다.
    if (site) {
      for (const sign of [-1, 1]) {
        rect(x, y+sign*d/2, w+1, .9, 'rim', h+1.45, h+.65)
        rect(x+sign*w/2, y, .9, d, 'rim', h+1.45, h+.65)
      }
    }
    rect(x+w*.32, y+d*.24, w*.18, d*.25, 'trim', h+2.6, h+1.2)
    return h+1.2
  }

  // 단지 바깥 주택은 낮은 지붕과 좁은 골목으로 구분한다. 위치와 색은 항상 같은 배치다.
  function homes(x: number, y: number, seed: number) {
    rect(x, y, 174, 126, 'lawn')
    rect(x, y, 174, 12, 'curb')
    rect(x, y, 174, 8, 'road')
    rect(x-14, y, 8, 126, 'road')
    for (const sign of [-1,1]) {
      for (let n=0; n<3; n++) {
        const k = Math.abs(seed + sign * 19 + n * 7)
        const a = x + (n-1)*51+12, b = y + sign*(32 + k%10)
        const w = 20 + k%7, d = 16 + k%5, h = 6 + k%3
        const roof = k%5 < 3 ? 'clay' : k%5 === 3 ? 'tile' : 'slate'
        rect(a, b-sign*15, 4, 25, 'lot')
        shape(box(a+3,b-4,w+5,d+2), 'shadow', 0, 0, 'shadow')
        rect(a,b,w,d,'plaster',h)
        rect(a,b,w+2,d+2,roof,h+1.3,h)
        rect(a,b,w+1,d*.64,roof,h+2.8,h+1.3)
        rect(a,b,w,.9,'trim',h+3.4,h+2.8)
        for (const dx of [-6,4]) rect(a+dx,b-sign*d/2,4,.7,'porch',h-1.6,h-4)
        tree(a+14,b+sign*14,k)
        tree(a-10,y+sign*11,k+1)
      }
    }
  }

  neighborhood({ rect, tree, shape, round, variant: (next, n) => { variant = next; stage = n } })
  // 초기 도면 주위 8칸은 단순한 저층 건물과 녹지로 채운다. 가상 시설은 한 번만 생성한다.
  for (let col=-10; col<10; col++) {
    for (let row=-12; row<12; row++) {
      if ((col>=-4 && col<4 && row>=-3 && row<5) || row===1) continue
      const x=col*200+100, y=row*164+82
      const seed=Math.abs(row*27 + col*7)
      rect(x, y, 174, 126, seed%6 ? 'lot' : 'lawn')
      if (seed%6) {
        for (const side of [-1,1]) {
          rect(x+side*42, y, 57, 77+seed%31, 'urban', 6+seed%16)
        }
      }
    }
  }
  for (let col=-4; col<=3; col++) {
    for (let row=-3; row<=4; row++) {
      const x = col*200+100, y = row*164+82
      if (row === 1 || (Math.abs(x) <= 300 && row >= -2 && row <= 0)) continue
      // 강 건너 네 구역에는 단계별로 바뀌는 건물을 이미 그렸다.
      if (row === 2 && Math.abs(x) <= 300) continue
      const seed = Math.abs(row * 19 + col * 7)
      if (Math.abs(col) <= 3 && row >= -2 && row <= 2 && (row === 0 || row === -1 || row === 2 || col === -1)) {
        homes(x,y,seed)
        continue
      }
      const park = (col + row) % 5 === 0 || (row === -2 && col === -1)
      rect(x, y, 174, 126, park ? 'lawn' : 'lot')
      if (park) {
        rect(x, y, 174, 5, 'curb')
        rect(x, y, 6, 138, 'curb')
        for (let i=0; i<54; i++) tree(x-80+i*33%160, y-63+i*59%126, i)
      } else {
        for (let n=0; n<6; n++) {
          const code = Math.abs(row*19 + col*7 + n*5)
          const a = x + ((n%3)-1)*55, b = y + (n<3 ? -32 : 32)
          building(a, b, 31+code%11, 32+code%19, 2+(code*3)%4, code%2 ? 'urban' : 'tile')
          rect(a-6,b-(32+code%19)/2,5,.7,'porch',6.3,4.9)
          if (code%4) rect(a+5,b-(32+code%19)/2,5,.7,'porch',10.3,9)
        }
        for (let i=0; i<10; i++) tree(x-76+i*16, y+60, i)
      }
    }
  }
  for (const x of [-200, 0, 200]) {
    for (const y of [-164, 0, 164]) {
      rect(x, y, 17, 17, 'road')
      for (const sign of [-1, 1]) {
        for (let i=-6; i<=6; i+=2) {
          rect(x+i, y+sign*12, 1, 4, 'stripe')
          rect(x+sign*12, y+i, 4, 1, 'stripe')
        }
        for (let i=20; i<80; i+=10) {
          rect(x+4*sign, y+sign*i, .45, 5, 'stripe')
          rect(x+sign*i, y-4*sign, 5, .45, 'stripe')
        }
        const tone = (x+y*2+sign) % 3 ? 'trim' : 'warm'
        rect(x+sign*36, y+sign*5.8, 5, 2.3, tone, 1.8)
        rect(x-sign*6, y+sign*52, 2.2, 5, 'roof', 1.8)
      }
    }
  }
  function campus(id: SiteId, paint: Paint) {
    site = id
    const [x, y] = sites[id].center
    shape(box(x, y, 175, 139), id, 0, 0, 'site')
    rect(x, y, 174, 126, paint)
    rect(x, y, 160, 4, 'lot')
    rect(x, y, 6, 138, 'lot')
    for (const sign of [-1, 1]) {
      for (let i=0; i<13; i++) if (i !== 6) tree(x - 75 + i*12.5, y + sign*65, i)
      for (let i=0; i<9; i++) if (i !== 4) tree(x + sign*82, y - 53 + i*13, i)
    }
  }

  // 네 곳의 가로등은 배경 전력망과 독립적으로 구역의 공급 상태에 반응한다.
  for (const [x,y] of yardLights) {
    site = y>0 ? (x>0?'hospital':'military') : (x>0?'energy':'high_school')
    rect(x,y,.65,.65,'pole',4.5)
    rect(x,y,1.4,1.4,'warm',5,4.5)
  }
  campus('military', 'lawn')
  for (const x of [-150,-100,-50]) {
    rect(x, 115, 46, 40, 'lot')
    building(x, 116, 39, 25, x === -100 ? 4 : 3, 'greenRoof')
  }
  rect(-100, 73, 150, 14, 'curb')
  for (const x of [-150,-100]) building(x, 47, 39, 24, 2, 'greenRoof')
  rect(-49, 46, 44, 33, 'tree')
  shape(round(-49, 46, 14), 'stripe')
  shape(round(-49, 46, 13), 'tree')
  rect(-49, 46, 11, 2, 'stripe')
  for (const x of [-54,-44]) rect(x, 46, 2, 13, 'stripe')

  campus('hospital', 'lot')
  rect(100, 74, 152, 11, 'trim')
  rect(100, 45, 24, 60, 'trim')
  const mainRoof = building(100, 112, 111, 34, 8, 'roof')
  rect(100, 112, 24, 7, 'red', mainRoof+.6, mainRoof)
  rect(100, 112, 7, 24, 'red', mainRoof+.7, mainRoof)
  building(53, 61, 47, 42, 4, 'roof')
  building(146, 60, 38, 50, 5, 'roof')
  building(102, 71, 38, 27, 2, 'roof')
  rect(102, 52, 29, 13, 'glass', 5, 4)
  for (const x of [94, 106]) {
    rect(x, 36, 5, 9, 'roof', 3)
    rect(x, 36, 5, 2, 'red', 3.5, 3)
  }

  campus('high_school', 'lot')
  building(-100, -39, 128, 23, 4, 'blueRoof')
  building(-156, -83, 23, 54, 3, 'blueRoof')
  // 트랙은 실제 경기장 규격을 가정하지 않는 도면용 상징이다.
  for (let lane=0; lane<4; lane++) {
    const r = 36-lane*2
    shape(round(-84, -99, r, 44, 40), 'track')
    shape(round(-84, -99, r-.55, 44, 40), 'trackLine')
  }
  shape(round(-84, -99, 28, 44, 40), 'court')
  rect(-84, -99, 77, 37, 'stripe')
  rect(-84, -99, 75, 35, 'court')
  shape(round(-84, -99, 8), 'stripe')
  shape(round(-84, -99, 7), 'court')
  rect(-84, -99, 1, 36, 'stripe')
  for (const sign of [-1, 1]) {
    rect(-84+sign*33, -99, 10, 19, 'stripe')
    rect(-84+sign*33.5, -99, 9, 17, 'court')
  }

  campus('energy', 'lawn')
  rect(101, -82, 146, 111, 'lot')
  for (const x of [54,104]) {
    for (const y of [-43,-69,-95,-121]) {
      rect(x+2, y-2, 45, 20, 'trim')
      rect(x, y, 44, 19, 'panel', 4, 1.6)
      for (const dx of [-17,17]) rect(x+dx,y,2,14,'pole',1.6)
      for (let i=-18; i<=18; i+=6) rect(x+i, y, .45, 19, 'cell', 4.24, 4)
      for (const d of [-4, 4]) rect(x, y+d, 44, .48, 'cell', 4.32, 4)
    }
  }
  // 발전기 세 대와 별도 ESS 구역. 작은 박스의 개수는 실제 저장장치 팩 수와 무관하다.
  rect(177,-82,7,8,'trim',4)
  rect(177,-82,8,9,'rim',4.4,4)
  for (const y of [-39,-62,-85]) {
    rect(151,y,32,17,'roof',9)
    rect(151,y,21,12,'trim',9.6,9)
    rect(163,y,4,14,'tile',8,1)
    for (let j=0;j<5;j++) rect(144+j*2,y,1,10,'urbanGlass',10,9.6)
    rect(161,y-8.5,4,.8,'warm',7,3)
    // 원형 환기구와 배기구를 덧그려 낮은 배터리 컨테이너와 구분한다.
    shape(round(157,y,3.7,0,12),'urbanGlass',10,9.6)
    shape(round(157,y,2.5,0,12),'rim',10.2,10)
    shape(round(139,y+4,1.45,0,8),'pole',12.1,9)
    for (const angle of [0,1,2,3]) {
      const u = Math.cos(angle * Math.PI/2), v = Math.sin(angle * Math.PI/2)
      rect(157 + 1.25*u,y + 1.25*v,1+Math.abs(u),1+Math.abs(v),'glass',10.5,10.2)
    }
  }
  for (const y of [-106,-119,-132]) for(const x of [142,160]) {
    rect(x,y,15,10,'insulation',5.8)
    rect(x,y,15,10,'roof',6.4,5.8)
    rect(x,y,14,1.2,'rim',6.6,6.4)
    for(let j=-5;j<=5;j+=2) rect(x+j,y-5,.7,.6,'stone',5,1)
  }
  return shapes
}
