import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Map } from 'maplibre-gl'
import { lngLat, sites, type XY } from './sites'
import { streetLights, yardLights } from './neighborhood'
import { tolerance } from '../simulation/comparison'
import { kw, type PowerFlow } from './power'

// 전선은 공용 배전 구간과 세 갈래로 나눈 가상 배치다. 방향은 부하로 전달되는 전력을 뜻한다.
// 좌표를 도면에 고정하고 같은 map.project로 다시 그려 드래그·회전·핀치 중에도 접점이 유지된다.
// 발전기 동편의 분전함에서 병원 앞까지는 공통 선로다. 학교는 운동장 앞을 우회한다.
const start: XY = [177, -82]
const junction: XY = [100, 0]
const lines: XY[][] = [
  [start, [177, 0], junction],
  [start, [177,-150], [-178,-150], [-178,-70], [-150,-70]],
  [junction, [-100,0], [-100,36]],
  [junction, [100,41]],
]
const offsets: XY[] = [[-100, 53], [-100, 110], [100, 56], [100, 100], [-100, -42], [151, -82]]

// 정적 대체 지도에서도 도면의 기준점 네 곳을 기존 마커의 위치에 맞춘다.
function fallback([x, y]: XY, w: number, h: number): XY {
  const u = (x + 100) / 200, v = (82 - y) / 164
  return [(40 + 38*u - 13*v - 9*u*v)*w/100, (18 + 10*u + 32*v + 10*u*v)*h/100]
}

function route(points: XY[]) {
  let path = 'M' + points[0]!.join(' ')
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!
    function corner([a,b]: XY) {
      const r = Math.min(.3, 10 / Math.max(1, Math.hypot(a-x, b-y)))
      return (x + (a-x)*r) + ' ' + (y + (b-y)*r)
    }
    path += ' L' + corner(points[i-1]!) + ' Q' + x + ' ' + y + ' ' + corner(points[i+1]!)
  }
  return path + ' L' + points.at(-1)!.join(' ')
}

// 외부 인입선은 센터 방향으로, ESS 선은 충·방전에 따라 반대 방향으로 흐른다.
// 화면에 그리는 배선은 가상의 경로이다. 모든 표식은 같은 투영 함수를 공유한다.
const inputs: XY[][] = [
  [[1550, 0], [200, 0], [200, -82], start],
  [start, [177, -119], [159, -119]],
  [[151, -47], [168, -47], [168,-82], start],
  [[36,-42], start], [[41,-92], start], [[43,-122], start],
]
const feedSources = ['grid', 'ess', 'generator', 'solar', 'solar', 'solar'] as const
const tagSites: XY[] = [[215, 0], [161, -108], [151, -47], [50, -108]]

export function PowerLines({ map, power, gridOn }: { map: Map | null; power: PowerFlow; gridOn: boolean }) {
  const { state, battery, charge, loads, solarUsed, gridUsed } = power
  const flags = [gridUsed > tolerance, battery !== '대기', loads.generator > tolerance,
    solarUsed > tolerance, solarUsed > tolerance, solarUsed > tolerance]
  const tags = [
    gridOn ? '외부망 ' + kw(gridUsed) + ' kW' : '외부망 끊김',
    battery !== '대기' ? 'ESS ' + battery + ' ' + kw(charge + loads.ess) + ' kW' : '',
    flags[2] ? '발전기 ' + kw(loads.generator) + ' kW' : '',
    flags[3] ? '태양광 ' + kw(solarUsed) + ' kW' : '',
  ]
  const svg = useRef<SVGSVGElement>(null)
  // kW 숫자만 변할 때는 React가 텍스트만 바꾼다. 보조 표식의 개수·폭이나
  // 카메라가 바뀔 때만 SVG 좌표를 다시 구한다.
  const visibleTags = tags.map(Boolean).join(',')
  useLayoutEffect(() => {
    const layer = svg.current!
    const wires = layer.querySelectorAll<SVGGElement>('.wire')
    const lights = layer.querySelectorAll<SVGCircleElement>('.pool')
    const lamps = layer.querySelectorAll<SVGCircleElement>('.lamp-pool')
    const lampPositions = [...yardLights, ...streetLights]
    const source = layer.querySelector<SVGGElement>('.hub')!
    const branch = layer.querySelector<SVGCircleElement>('.junction')!
    const feeds = layer.querySelectorAll<SVGGElement>('.feed')
    const captions = layer.querySelectorAll<SVGGElement>('.flow-tag')
    function sync() {
      const {clientWidth: w, clientHeight: h} = layer
      function point(xy: XY): XY {
        if (!map) return fallback(xy, w, h)
        const p = map.project(lngLat(xy))
        return [p.x, p.y]
      }
      const [sx,sy] = point(start)
      const [jx,jy] = point(junction)
      source.setAttribute('transform', 'translate(' + sx + ',' + sy + ')')
      branch.setAttribute('cx', String(jx))
      branch.setAttribute('cy', String(jy))
      wires.forEach((wire,i) => {
        const d = route(lines[i]!.map(point))
        for (const line of wire.children) line.setAttribute('d', d)
      })
      lights.forEach((node,i) => {
        const [x,y] = point(offsets[i]!)
        node.setAttribute('cx', String(x))
        node.setAttribute('cy', String(y))
        node.setAttribute('r', String(Math.min(140, Math.hypot(jx-sx,jy-sy)*.37)))
      })
      lamps.forEach((node,i) => {
        const [x,y] = point(lampPositions[i]!)
        node.setAttribute('cx', String(x))
        node.setAttribute('cy', String(y))
        node.setAttribute('r', String(Math.min(37,Math.hypot(jx-sx,jy-sy)*.098)))
      })
      feeds.forEach((group,i) => {
        const coords = inputs[i]!.map(point)
        const [x,y] = coords[0]!
        // 태양광 패널에서 모이는 전력은 짧은 곡선으로 구분한다.
        const d = i >= 3 ? 'M' + x + ' ' + y + ' Q' + (x+sx)/2 + ' ' + (Math.min(y,sy)-26) + ' ' + sx + ' ' + sy
          : route(coords)
        for (const line of group.children) line.setAttribute('d', d)
      })

      // 이름표·경고등이 우선이다. 공간이 좁거나 줌으로 밀려난 보조 표식은 하단 표에서 확인한다.
      const left = map?.getPadding().left ?? 0
      const occupied = Object.values(sites).map(site => {
        const [x,y] = point(site.center)
        return { x, y: y-22, half: site === sites.energy ? 86 : 89, height: 40 }
      })
      occupied.push({x:sx,y:sy,half:19,height:21})
      captions.forEach((tag,i) => {
        const [ax,ay] = point(tagSites[i]!)
        const half = Number(tag.dataset.half)
        const dx = i === 3 ? -half : half
        const spots: XY[] = [[dx,-15],[dx,16],[0,29],[0,-32],[-dx,10],[dx,-44],[dx+33,6],[-dx,39]]
        tag.style.display = 'none'
        if (!tag.textContent || !map || w-left < 635) return
        for (const [ox,oy] of spots) {
          const x = ax + ox, y = ay + oy
          if (x-half < left+24 || x+half > w-20 || y < 85 || y > h-(h > 645 ? 156 : 118)) continue
          if (x+half > w-78 && y < 300) continue
          if (occupied.some(r => Math.abs(x-r.x) < r.half+half+5 && Math.abs(y-r.y) < r.height+16)) continue
          occupied.push({x,y,half,height:14})
          tag.style.display = ''
          tag.setAttribute('transform', 'translate(' + x + ',' + y + ')')
          break
        }
      })
    }
    sync()
    map?.on('move', sync)
    const observer = new ResizeObserver(sync)
    observer.observe(layer)
    return () => { observer.disconnect(); map?.off('move', sync) }
  }, [map, visibleTags, gridOn])

  return <svg ref={svg} className="power-lines" aria-hidden="true">
    <defs>
      <radialGradient id="alarm-light">
        <stop stopColor="#ffdbcf"/><stop offset=".2" stopColor="#ff2433" stopOpacity=".96"/>
        <stop offset=".52" stopColor="#ff1236" stopOpacity=".59"/><stop offset="1" stopColor="#ff0015" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id="alarm-lens" cx=".38" cy=".3">
        <stop stopColor="white"/><stop offset=".36" stopColor="#ffac99"/><stop offset="1" stopColor="#fb1325"/>
      </radialGradient>
      <radialGradient id="window-light"><stop stopColor="#ffca65" stopOpacity=".46"/>
        <stop offset="1" stopColor="#ffb854" stopOpacity="0"/></radialGradient>
      <radialGradient id="hub-light"><stop stopColor="currentColor" stopOpacity=".95"/>
        <stop offset="1" stopColor="currentColor" stopOpacity="0"/></radialGradient>
    </defs>
    <g className="yards">{yardLights.map((_,i)=><circle key={i} className="lamp-pool" fill="url(#window-light)"/>)}</g>
    <g className="streets">{streetLights.map((_,i)=><circle key={i} className="lamp-pool" fill="url(#window-light)"/>)}</g>
    {offsets.map((_, i) => <circle key={i} className="pool" fill="url(#window-light)"/>)}
    {inputs.map((_,i) => <g key={i} className="feed" data-source={feedSources[i]}
      data-active={flags[i]} data-reverse={i === 1 && battery === '방전'}>
      <path className="bed"/><path className="shine"/><path className="core"/>
      <path className="pulse bloom"/><path className="pulse bead"/>
    </g>)}
    {lines.map((_,i) => <g key={i} className="wire" style={power.blend ? {
      '--wire':power.blend, '--shine':power.blend, '--light':power.blend,
      '--wire-edge':'color-mix(in srgb, '+power.blend+' 50%, #182638)',
    } as CSSProperties : undefined}>
      <path className="bed"/><path className="shine"/><path className="core"/>
      <path className="pulse bloom"/><path className="pulse bead"/>
    </g>)}
    <circle className="junction" r="3.5"/>
    <g className="hub">
      <circle className="aura" r="48" fill="url(#hub-light)"/>
      <circle className="halo" r="17"/><circle className="ring" r="10"/>
      <circle className="node" r="5"/>
      {state === 'off' && <g className="alarm">
        <circle className="alarm-haze" r="49" fill="url(#alarm-light)"/>
        <circle className="alarm-wave" r="20" fill="none" stroke="#ff5b55" strokeWidth="2"/>
        <circle r="13" fill="#9d0011" stroke="#ffefdf" strokeWidth="2"/>
        <circle r="10" fill="url(#alarm-lens)"/>
        <path d="M0 -5 V1 M0 5 V5.2" stroke="white" strokeWidth="2.6" strokeLinecap="round"/>
      </g>}
    </g>
    {tags.map((text,i) => {
      const half = i === 0 && !gridOn ? 53 : i === 1 ? 72 : 64
      return <g className="flow-tag" key={i} data-half={half} data-source={feedSources[i]}>
        <rect x={-half} y="-13" width={half*2} height="26" rx="13"/>
        <circle cx={-half+12} cy="0" r="4"/>
        <text x="6" textAnchor="middle" y="4.4">{text}</text>
      </g>
    })}
  </svg>
}
