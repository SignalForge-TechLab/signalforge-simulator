import { useLayoutEffect, useRef } from 'react'
import type { Map } from 'maplibre-gl'
import { lngLat, sites, type XY } from './sites'
import type { Supply } from './power'

// 전선은 공용 배전 구간과 세 갈래로 나눈 가상 배치다. 방향은 부하로 전달되는 전력을 뜻한다.
// 좌표를 도면에 고정하고 같은 map.project로 다시 그려 드래그·회전·핀치 중에도 접점이 유지된다.
const start = sites.energy.center
const junction: XY = [0, -82]
const lines: XY[][] = [
  [start, junction],
  [junction, [-43, -82], [-43, -40], [-78, -40]],
  [junction, [0, 73], [-100, 73], [-100, 54]],
  [start, [135, -82], [135, 0], [100, 0], [100, 41]],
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

export function PowerLines({ map, state }: { map: Map | null; state: Supply }) {
  const svg = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const layer = svg.current!
    const wires = layer.querySelectorAll<SVGGElement>('.wire')
    const lights = layer.querySelectorAll<SVGCircleElement>('.pool')
    const source = layer.querySelector<SVGGElement>('.hub')!
    const branch = layer.querySelector<SVGCircleElement>('.junction')!
    const cuts = layer.querySelectorAll<SVGGElement>('.cut')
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
      // 소등 표시만 남기며 고장 위치를 임의로 추정하지 않는다.
      cuts.forEach((node, i) => {
        const [x,y] = point(i ? [126,-82] : [76,-82])
        node.setAttribute('transform', 'translate(' + x + ',' + y + ')')
      })
    }
    sync()
    map?.on('move', sync)
    const observer = new ResizeObserver(sync)
    observer.observe(layer)
    return () => { observer.disconnect(); map?.off('move', sync) }
  }, [map])

  return <svg ref={svg} className="power-lines" aria-hidden="true">
    <defs>
      <radialGradient id="break-light"><stop stopColor="#ff8b23" stopOpacity=".66"/>
        <stop offset="1" stopColor="#ff6f0a" stopOpacity="0"/></radialGradient>
      <radialGradient id="window-light"><stop stopColor="#ffca65" stopOpacity=".46"/>
        <stop offset="1" stopColor="#ffb854" stopOpacity="0"/></radialGradient>
      <radialGradient id="hub-light"><stop stopColor="currentColor" stopOpacity=".95"/>
        <stop offset="1" stopColor="currentColor" stopOpacity="0"/></radialGradient>
    </defs>
    {offsets.map((_, i) => <circle key={i} className="pool" fill="url(#window-light)"/>)}
    {lines.map((_,i) => <g key={i} className="wire">
      <path className="bed"/><path className="shine"/><path className="core"/>
      <path className="pulse bloom"/><path className="pulse bead"/>
    </g>)}
    <circle className="junction" r="3.5"/>
    <g className="hub">
      <circle className="aura" r="48" fill="url(#hub-light)"/>
      <circle className="halo" r="17"/><circle className="ring" r="10"/>
      <circle className="node" r="5"/>
    </g>
    {[0,1].map(i => <g key={i} className="cut" visibility={state === 'off' ? 'visible' : 'hidden'}>
      <circle r="18" fill="url(#break-light)"/>
      <circle r="8" fill="#392514" stroke="#fdaf5d" strokeWidth="1.4"/>
      <path d="M-3 3 L0 -3 M1 3 L4 -3" stroke="#ffc27c" strokeWidth="1.8" strokeLinecap="round"/>
    </g>)}
  </svg>
}
