import { useEffect, useRef, useState } from 'react'
import type { Map } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Icon } from '../components/Icon'
import type { Scenario } from '../simulation/comparison'
import type { HourView } from '../simulation/selectors'
import { EnergyMix } from './EnergyMix'
import { SiteDetail } from './SiteDetail'
import { boundCenter, framing, navigation } from './camera'
import { isSite, lngLat, siteIds, sites, type SiteId } from './sites'
import { mapStyle, outline, setPalette } from './style'
import { PowerLines } from './PowerLines'
import { MapControls } from './MapControls'
import { mapClock, powerFlow, type Lighting } from './power'
import './district.css'
import './power.css'

type Props = { data: Scenario; view: HourView; lighting: Lighting; onSeek: (hour: number) => void }
type Action = 'plus' | 'minus' | 'rotate' | 'tilt' | 'home'
const tools: Record<Action, string> = {
  plus: '지도 확대', minus: '지도 축소', rotate: '지도 45도 회전', tilt: '입체와 평면 전환', home: '처음 위치로',
}

export function District({ data, view, lighting, onSeek }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const homeView = useRef<ReturnType<typeof framing> | null>(null)
  const mapRef = useRef<Map | null>(null)
  const pins = useRef<Partial<Record<SiteId, HTMLButtonElement>>>({})
  const [selected, select] = useState<SiteId | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'static'>('loading')
  const gridOn = view.gridOn
  const clock = mapClock(view.elapsed, lighting)
  const { theme, skin } = clock
  const [side, setSide] = useState<'left' | 'right'>('right')
  const run = view[side]
  const power = powerFlow(run.flow)
  const previous = useRef<HTMLCanvasElement>(null)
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
      let bounds = navigation(element.clientWidth, element.clientHeight, initial)
      const instance = new MapLibre({
        container: element, style: mapStyle(theme, power.state, gridOn), center: initial.center,
        pitch: initial.pitch, bearing: initial.bearing, zoom: initial.zoom,
        minZoom: bounds.minZoom, maxZoom: 21, maxPitch: 60, renderWorldCopies: false,
        attributionControl: false, trackResize: false,
        canvasContextAttributes: { antialias: true },
        dragPan: true, scrollZoom: true, touchZoomRotate: true, touchPitch: false,
        transformCameraUpdate: ({ center, zoom }) => ({
          center: new LngLat(...boundCenter(bounds, zoom, center.lng, center.lat)),
        }),
      })
      map = instance
      instance.touchZoomRotate.disableRotation()
      instance.jumpTo(initial)
      instance.getCanvas().setAttribute('aria-label', '가상 구역 지도. 방향키로 이동하고 더하기와 빼기로 확대하거나 축소합니다.')
      instance.once('load', () => {
        if (disposed || !map) return
        mapRef.current = instance
        setPhase('ready')
      })
      instance.on('move', () => {
        alignPins(instance, pins.current)
        if (previous.current) previous.current.getAnimations().forEach(a => a.cancel())
      })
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
        bounds = navigation(element.clientWidth, element.clientHeight, next)
        instance.resize()
        instance.setMinZoom(bounds.minZoom)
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

  // 새 색상이 준비되기 전 프레임을 0.26초간 겹쳐서 중간색 전환을 부드럽게 한다.
  // 공급 상태가 바뀌는 순간에는 이전 불빛이 남지 않게 즉시 갱신한다.
  const painted = useRef({ theme, gridOn, state: power.state })
  useEffect(() => {
    const map = mapRef.current
    if (phase !== 'ready' || !map) return
    const state = power.state
    const last = painted.current
    const cover = previous.current!
    const apply = () => {
      painted.current = { theme, gridOn, state }
      setPalette(map, theme, state, gridOn)
    }
    const fade = () => {
      const canvas = map.getCanvas()
      cover.width = canvas.width
      cover.height = canvas.height
      cover.getContext('2d')?.drawImage(canvas, 0, 0)
      apply()
      cover.animate([{opacity: 1}, {opacity: 0}], {duration: 260, easing: 'ease-out'})
    }
    alignPins(map, pins.current)
    if (last.theme === theme && last.gridOn === gridOn && last.state === state) return
    cover.getAnimations().forEach(a => a.cancel())
    if (last.state !== state || matchMedia('(prefers-reduced-motion: reduce)').matches || map.isMoving()) apply()
    else { map.once('render', fade); map.triggerRepaint() }
    return () => { map.off('render', fade) }
  }, [phase, theme, power.state, gridOn])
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
      <section className={'district ' + phase} data-lighting={theme} data-skin={skin}
        data-supply={power.state} data-source={power.primary} data-mode={run.mode} data-grid={view.gridOn ? 'on' : 'off'} aria-label="가상 구역의 시설별 필수 수요">
        <div className="map-viewport" ref={host} />
        <canvas className="map-fade" ref={previous} aria-hidden="true" />
        <div className="markers">
          {phase !== 'loading' && <PowerLines map={mapRef.current} power={power} gridOn={view.gridOn} />}
          {phase !== 'loading' && siteIds.map(id => (
            <button key={phase + id} className={'pin ' + id}
              ref={node => {
                if (node) pins.current[id] = node
                else delete pins.current[id]
              }}
              aria-pressed={selected === id}
              title={sites[id].name + ' · 구역 ' + power.label}
              onClick={() => select(selected === id ? null : id)}>
              <i><Icon name={id} size={16} /></i>
              <b>{sites[id].name}</b>
              {id === 'energy' && power.state === 'off' && <span className="cut-text">공급 중단</span>}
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
        {!selected && phase !== 'loading' && <EnergyMix run={run} power={power} open={() => select('energy')} />}
        <MapControls view={view} power={power} clock={clock} side={side} chooseSide={setSide} />
        {phase !== 'ready' && <span className="map-notice">{phase === 'loading' ? '지도 준비 중' : '정적 지도'}</span>}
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
  rect.dataset.zoom = map.getZoom().toFixed(4)
  rect.dataset.center = map.getCenter().toArray().map(v => v.toFixed(7)).join(',')
  const small = width - left < 720
  const drawn: { x: number; y: number }[] = []
  for (const id of siteIds) {
    const pin = pins[id]
    if (!pin) continue
    const { x, y } = map.project(lngLat(sites[id].center))
    pin.hidden = x < left || x > width || y < 0 || y > rect.clientHeight
    if (pin.hidden) continue
    // 근접한 표식은 수요 숫자를 먼저 줄이고, 이름까지 겹치는 경우에만 아이콘으로 표시한다.
    const near = (gap: number) => drawn.some(p => Math.abs(p.x - x) < gap && Math.abs(p.y - y) < (small ? 37 : 43))
    pin.classList.toggle('brief', near(small ? 143 : 178))
    pin.classList.toggle('compact', near(small ? 96 : 120))
    pin.style.left = x + 'px'
    pin.style.top = y + 'px'
    drawn.push({ x, y })
  }
}
