import { useEffect, useRef, useState } from 'react'
import type { Map } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Icon } from '../components/Icon'
import type { Scenario } from '../simulation/comparison'
import type { HourView } from '../simulation/selectors'
import { EnergyMix } from './EnergyMix'
import { SiteDetail } from './SiteDetail'
import { framing } from './camera'
import { isSite, lngLat, siteIds, sites, type SiteId, type Theme } from './sites'
import { mapStyle, outline, setPalette } from './style'
import './district.css'

type Props = { data: Scenario; view: HourView; theme: Theme; onSeek: (hour: number) => void }
type Action = 'plus' | 'minus' | 'rotate' | 'tilt' | 'home'
const tools: Record<Action, string> = {
  plus: '지도 확대', minus: '지도 축소', rotate: '지도 45도 회전', tilt: '입체와 평면 전환', home: '처음 위치로',
}

export function District({ data, view, theme, onSeek }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const homeView = useRef<ReturnType<typeof framing> | null>(null)
  const mapRef = useRef<Map | null>(null)
  const pins = useRef<Partial<Record<SiteId, HTMLButtonElement>>>({})
  const [selected, select] = useState<SiteId | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'static'>('loading')
  const [flat, setFlat] = useState(false)

  // React의 수요 갱신과 별도로 지도 이동 중 레이블 위치만 화면 좌표로 맞춘다.
  useEffect(() => {
    const element = host.current!
    const panel = element.closest('.scene')!.querySelector('aside')!
    let disposed = false
    let observer: ResizeObserver | undefined
    let map: Map | undefined
    function fallback() {
      if (disposed) return
      observer?.disconnect()
      map?.remove()
      map = undefined
      mapRef.current = null
      setPhase('static')
    }

    async function start() {
      const { Map: MapLibre, LngLat } = await import('maplibre-gl')
      if (disposed) return
      const initial = camera(element, panel)
      homeView.current = initial
      const [east, north] = lngLat([210, 178])
      const instance = new MapLibre({
        container: element, style: mapStyle('day'), center: initial.center,
        pitch: initial.pitch, bearing: initial.bearing, zoom: initial.zoom,
        minZoom: initial.zoom - .2, maxZoom: 21, maxPitch: 60, renderWorldCopies: false,
        attributionControl: false, trackResize: false,
        canvasContextAttributes: { antialias: true },
        // 드래그를 반복해 가상 구역을 완전히 벗어나지 않도록 중심 이동만 제한한다.
        transformCameraUpdate: ({ center }) => ({
          center: new LngLat(Math.min(east, Math.max(-east, center.lng)),
            Math.min(north, Math.max(-north, center.lat))),
        }),
      })
      map = instance
      instance.jumpTo(initial)
      instance.getCanvas().setAttribute('aria-label', '가상 구역 지도. 방향키로 이동하고 더하기와 빼기로 확대하거나 축소합니다.')
      instance.once('load', () => {
        if (disposed || !map) return
        mapRef.current = instance
        setPhase('ready')
      })
      instance.on('move', () => alignPins(instance, pins.current))
      instance.on('pitchend', () => setFlat(instance.getPitch() < 1))
      instance.on('click', event => {
        if (!mapRef.current) return
        // 지붕이 다른 부지 위에 투영돼도 먼저 보이는 건물을 우선 선택한다.
        const feature = instance.queryRenderedFeatures(event.point, { layers: ['buildings', 'sites'] })
          .find(f => isSite(f.properties.site))
        const id: unknown = feature?.properties.site
        select(isSite(id) ? id : null)
      })
      instance.on('mouseenter', 'sites', () => { instance.getCanvas().style.cursor = 'pointer' })
      instance.on('mouseleave', 'sites', () => { instance.getCanvas().style.cursor = '' })
      instance.once('webglcontextlost', () => queueMicrotask(fallback))
      instance.on('error', () => { if (!mapRef.current) queueMicrotask(fallback) })

      // 기기 회전 때 주목 영역을 재계산한다. 사용자가 바꾼 확대 배율과 방향은 유지한다.
      let last = initial
      observer = new ResizeObserver(() => {
        if (disposed || !map) return
        const next = camera(element, panel)
        const zoom = instance.getZoom() + next.zoom - last.zoom
        const home = Math.abs(instance.getBearing() - last.bearing) < .01
        instance.resize()
        instance.setMinZoom(next.zoom - .2)
        instance.jumpTo({ padding: next.padding, zoom, ...(home ? { bearing: next.bearing } : {}) })
        alignPins(instance, pins.current)
        last = next
        homeView.current = next
      })
      observer.observe(element)
      observer.observe(panel)
    }
    start().catch(error => {
      if (!disposed) console.warn('3D 지도를 시작할 수 없어 정적 지도를 표시합니다.', error)
      fallback()
    })
    return () => {
      disposed = true
      observer?.disconnect()
      map?.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    if (phase === 'ready' && mapRef.current) {
      setPalette(mapRef.current, theme)
      alignPins(mapRef.current, pins.current)
    }
  }, [phase, theme])
  useEffect(() => {
    if (phase === 'ready' && mapRef.current) outline(mapRef.current, selected)
  }, [phase, selected])

  function close() {
    if (selected) pins.current[selected]?.focus({ preventScroll: true })
    select(null)
  }
  useEffect(() => {
    if (!selected) return
    const id = selected
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        pins.current[id]?.focus({ preventScroll: true })
        select(null)
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [selected])

  function control(action: Action) {
    const map = mapRef.current
    if (!map || !homeView.current) return
    const changes = {
      plus: { zoom: map.getZoom() + .65 },
      minus: { zoom: map.getZoom() - .65 },
      rotate: { bearing: map.getBearing() + 45 },
      tilt: { pitch: flat ? 47 : 0 },
      home: homeView.current,
    }
    map.easeTo({ ...changes[action], duration: 360 })
  }

  const loads = view.demand.facilities_kw
  return (
    <>
      <section className={'district ' + phase} aria-label="가상 구역의 시설별 필수 수요">
        <div className="map-viewport" ref={host} />
        <div className="markers">
          {phase !== 'loading' && siteIds.map(id => (
            <button key={phase + id} className={'pin ' + id}
              ref={node => {
                if (node) pins.current[id] = node
                else delete pins.current[id]
              }}
              aria-pressed={selected === id}
              onClick={() => select(selected === id ? null : id)}>
              <i><Icon name={id} size={16} /></i>
              <b>{sites[id].name}</b>
              {id !== 'energy' && <span>{loads[id].toFixed(1)} kW</span>}
            </button>
          ))}
        </div>
        {phase === 'ready' && <div className="tools" role="group" aria-label="지도 조작">
          {(Object.keys(tools) as Action[]).map(action => (
            <button key={action} onClick={() => control(action)}
              title={tools[action]} aria-label={tools[action]}>
              {action === 'tilt' ? (flat ? '3D' : '2D') : <Icon name={action} />}
            </button>
          ))}
        </div>}
        {!selected && phase !== 'loading' && <EnergyMix view={view} open={() => select('energy')} />}
        <div className="caption"><Icon name="pin" size={15} />
          {phase === 'loading' ? '지도 준비 중' : phase === 'static' ? '가상 구역 · 정적 지도' : '가상 구역 · 시설 선택'}
        </div>
      </section>
      {selected && <SiteDetail onSeek={onSeek} data={data} view={view} id={selected} close={close} />}
    </>
  )
}

function camera(element: HTMLElement, panel: HTMLElement) {
  const covered = panel.offsetLeft > 0 ? panel.offsetLeft + panel.offsetWidth : 0
  return framing(element.clientWidth, element.clientHeight, covered)
}

function alignPins(map: Map, pins: Partial<Record<SiteId, HTMLButtonElement>>) {
  const rect = map.getContainer()
  const left = map.getPadding().left ?? 0
  const width = rect.clientWidth
  const small = width - left < 610
  const drawn: { x: number; y: number }[] = []
  for (const id of siteIds) {
    const pin = pins[id]
    if (!pin) continue
    const { x, y } = map.project(lngLat(sites[id].center))
    pin.hidden = x < left || x > width || y < 0 || y > rect.clientHeight
    if (pin.hidden) continue
    const compact = drawn.some(p => Math.abs(p.x - x) < (small ? 125 : 180) && Math.abs(p.y - y) < 55)
    pin.classList.toggle('compact', compact)
    pin.style.left = x + 'px'
    pin.style.top = y + 'px'
    drawn.push({ x, y })
  }
}
