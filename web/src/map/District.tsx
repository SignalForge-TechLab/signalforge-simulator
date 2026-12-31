import { useEffect, useRef, useState } from 'react'
import type { Map } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Icon } from '../components/Icon'
import type { Scenario } from '../simulation/comparison'
import type { HourView } from '../simulation/selectors'
import { useDisclosure } from '../components/Disclosure'
import { EnergyMix } from './EnergyMix'
import { SiteDetail } from './SiteDetail'
import { blockCenter, constrainCamera, framing, navigation, zoomLimits } from './camera'
import { isSite, lngLat, siteIds, sites, type SiteId } from './sites'
import { useOperation } from '../components/Operation'
import { mapStyle, outline, setPalette } from './style'
import { ImpactIntro } from './ImpactIntro'
import { PowerLines } from './PowerLines'
import { MapControls } from './MapControls'
import { mapClock, powerFlow, type Lighting } from './power'
import './district.css'
import './power.css'

type Props = {
  onAuto: () => void
  side: 'left' | 'right'
  setSide: (value: 'left' | 'right') => void
  running: boolean
  awaitingIntro: boolean
  onIntroEnd: (completed: boolean) => void
  onPause: () => void
  frameMs: number
  data: Scenario
  view: HourView
  lighting: Lighting
  onSeek: (hour: number) => void
}
type Action = 'plus' | 'minus' | 'rotate' | 'tilt' | 'home'
const tools: Record<Action, string> = {
  plus: '지도 확대', minus: '지도 축소', rotate: '지도 45도 회전', tilt: '입체와 평면 전환', home: '처음 위치로',
}

export function District({ onAuto, side, setSide, running, awaitingIntro, onIntroEnd, onPause, frameMs, data, view, lighting, onSeek }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const homeView = useRef<ReturnType<typeof framing> | null>(null)
  const mapRef = useRef<Map | null>(null)
  const pendingZoom = useRef<{ zoom: number; center?: [number, number] } | null>(null)
  const pins = useRef<Partial<Record<SiteId, HTMLButtonElement>>>({})
  const mixPanel = useDisclosure('전력 흐름')
  const [selected, select] = useState<SiteId | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'static'>('loading')
  const gridOn = view.gridOn
  const clock = mapClock(view.elapsed, lighting)
  const { theme, skin, daylight } = clock
  const run = view[side]
  const power = powerFlow(run.flow)
  const previous = useRef<HTMLCanvasElement>(null)
  const { setup, solar } = useOperation()
  const season = solar.season === 'winter' ? 'winter' : 'summer'
  const [flat, setFlat] = useState(false)
  const [overview, setOverview] = useState(false)
  const overviewRef = useRef(false)
  useEffect(() => {
    if (phase === 'static' && awaitingIntro) onIntroEnd(false)
  }, [phase, awaitingIntro, onIntroEnd])
  function toggleOverview() {
    select(null)
    const show = !overviewRef.current
    overviewRef.current = show
    setOverview(show)
  }

  useEffect(() => {
    function escape(e:KeyboardEvent) {
      if(e.key==='Escape' && !document.querySelector('dialog[open]') && overviewRef.current) toggleOverview()
    }
    document.addEventListener('keydown',escape)
    return ()=>document.removeEventListener('keydown',escape)
  },[])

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
      overviewRef.current = false
      setOverview(false)
      setPhase('static')
    }

    async function start() {
      const { Map: MapLibre, LngLat } = await import('maplibre-gl')
      if (disposed) return
      const initial = camera(element, panel)
      homeView.current = initial
      let bounds = navigation(element.clientWidth, element.clientHeight, initial)
      const limits = zoomLimits(bounds, initial.pitch, initial.bearing)
      const instance = new MapLibre({
        container: element, style: mapStyle(theme, power.state, gridOn, daylight,
          matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : 0), center: initial.center,
        pitch: initial.pitch, bearing: initial.bearing, zoom: initial.zoom,
        minZoom: limits.minZoom, maxZoom: limits.maxZoom, maxPitch: 50, renderWorldCopies: false,
        attributionControl: false, trackResize: false,
        // 고해상도 화면에서도 3D 지도와 MSAA 버퍼 크기를 제한한다.
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        canvasContextAttributes: { antialias: true },
        dragPan: true, scrollZoom: true, touchZoomRotate: true, touchPitch: false,
        // 휠·핀치·키보드·버튼과 관성 이동이 모두 이 경계를 거친다.
        transformCameraUpdate: camera => {
          const { center, zoom } = constrainCamera(bounds, camera)
          return { center: new LngLat(...center), zoom }
        },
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
      // 입력 자체의 상·하한도 맞춰서 경계에서 휠을 반대로 굴릴 때 즉시 반응하게 한다.
      function updateLimits() {
        const { minZoom, maxZoom } = zoomLimits(bounds, instance.getPitch(), instance.getBearing())
        if (minZoom > instance.getMaxZoom()) instance.setMaxZoom(maxZoom)
        instance.setMinZoom(minZoom)
        instance.setMaxZoom(maxZoom)
      }
      instance.on('rotateend', updateLimits)
      instance.on('pitchend', () => {
        updateLimits()
        setFlat(instance.getPitch() < 1)
      })
      let fitting = false
      instance.on('zoomend', () => {
        // 화면 배치를 복원할 때는 사용자가 드래그한 중심을 그대로 둔다.
        if (fitting || Math.abs(instance.getZoom() - instance.getMaxZoom()) > .001) return
        const current = instance.getCenter()
        const center = blockCenter(current)
        if (!center || current.distanceTo(new LngLat(...center)) < .1) return
        // 줌 종료 이벤트가 모두 처리된 다음에만 정렬해 드래그 중의 튕김을 막는다.
        queueMicrotask(() => {
          if (!disposed && !instance.isMoving()) instance.easeTo({ center, duration: 180 })
        })
      })
      instance.on('click', event => {
        if (!mapRef.current || overviewRef.current || element.closest('[data-folded=true]')) return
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

      // 전경에서 패널을 숨기면 가용 면적이 바뀐다. 레이아웃이 정해진 뒤 한 번에 맞춘다.
      // 확대 정도는 기본 배율과의 차이로 보관해 전경에서 기기를 돌려도 복원할 수 있다.
      let last = initial
      const snapshot = () => ({
        center: instance.getCenter(), offset: instance.getZoom() - last.zoom,
        bearing: instance.getBearing(), pitch: instance.getPitch(),
        homeBearing: Math.abs(instance.getBearing() - last.bearing) < .01,
        homePitch: Math.abs(instance.getPitch() - last.pitch) < .01,
      })
      let saved: ReturnType<typeof snapshot> | undefined
      // 패널 숨기기는 전경 카메라와 별개다. 화면 크기가 달라져도 원래의 시점으로 돌아온다.
      let hiddenView: ReturnType<typeof snapshot> | undefined
      let folded = Boolean(element.closest('[data-folded=true]'))
      element.dataset.moving = 'false'
      instance.on('movestart', event => {
        element.dataset.moving = 'true'
        if (folded && event.originalEvent) hiddenView = undefined
      })
      instance.on('moveend', () => {
        element.dataset.moving = 'false'
        pendingZoom.current = null
      })
      // 첫 부족이나 결과 표시로 패널 높이만 다를 때 카메라를 재배치하지 않는다.
      let layout = ''
      observer = new ResizeObserver(() => {
        if (disposed || !map) return
        const hidden = Boolean(element.closest('[data-folded=true]'))
        const size = [element.clientWidth, element.clientHeight, panel.offsetLeft, panel.offsetWidth, overviewRef.current, hidden].join('/')
        if (layout === size) return
        layout = size
        const next = camera(element, panel)
        const entering = overviewRef.current && !saved
        const returning = !overviewRef.current && saved
        fitting = true
        // 느린 프레임에서 확대 버튼 직후 접어도 중간 배율을 저장하지 않는다.
        // 직접 드래그한 경우에는 버튼의 목표가 아닌 현재 화면을 보존한다.
        if (hidden && !folded && pendingZoom.current) instance.jumpTo(pendingZoom.current)
        const restoring = folded && !hidden && hiddenView
        const view = returning || restoring || snapshot()
        if (hidden && !folded) hiddenView = view
        if (!hidden) hiddenView = undefined
        folded = hidden
        if (entering) saved = view
        if (returning) saved = undefined
        bounds = navigation(element.clientWidth, element.clientHeight, next)
        instance.resize()
        const target = entering ? next : {
          center: view.center, zoom: next.zoom + view.offset, padding: next.padding,
          bearing: view.homeBearing ? next.bearing : view.bearing,
          pitch: view.homePitch ? next.pitch : view.pitch,
        }
        // 2D와 3D의 배율 상한이 다르므로 방향과 기울기를 먼저 복원한다.
        instance.jumpTo({ pitch: target.pitch, bearing: target.bearing, padding: next.padding })
        updateLimits()
        instance.jumpTo({ center: target.center, zoom: target.zoom })
        alignPins(instance, pins.current)
        last = next
        homeView.current = next
        fitting = false
        element.dataset.layoutFolded = String(hidden)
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
    if (phase === 'ready' && mapRef.current) alignPins(mapRef.current, pins.current)
  }, [phase])

  // 한 모의 시간의 길이만큼 이전 지도를 겹쳐 새벽·노을의 중간 밝기를 이어 준다.
  // 공급 상태가 바뀌는 순간에는 이전 불빛이 남지 않게 즉시 갱신한다.
  const painted = useRef({ theme, daylight, gridOn, state: power.state, season })
  // 재생 중에는 현재 조도에서 다음 정시의 조도까지 보간한다. 부하와 전원은 항상 현재 행을 유지한다.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const target = running && !reduced ? mapClock(view.elapsed + 1, lighting) : clock
  const nextTheme = target.theme, nextLight = target.daylight
  useEffect(() => {
    const map = mapRef.current
    if (phase !== 'ready' || !map) return
    const state = power.state
    const last = painted.current
    const cover = previous.current!
    const apply = () => {
      painted.current = { theme: nextTheme, daylight: nextLight, gridOn, state, season }
      setPalette(map, nextTheme, state, gridOn, nextLight, season)
    }
    const fade = () => {
      const canvas = map.getCanvas()
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (cover.width !== w) cover.width = w
      if (cover.height !== h) cover.height = h
      if (w && h) cover.getContext('2d')?.drawImage(canvas, 0, 0, w, h)
      apply()
      cover.animate([{opacity: 1}, {opacity: 0}], {duration: frameMs, easing: 'linear'})
    }
    if (last.season === season && last.theme === nextTheme && last.daylight === nextLight && last.gridOn === gridOn && last.state === state) return
    cover.getAnimations().forEach(a => a.cancel())
    if (last.state !== state || last.gridOn !== gridOn || reduced || map.isMoving()) apply()
    else { map.once('render', fade); map.triggerRepaint() }
    return () => { map.off('render', fade) }
  }, [nextLight, frameMs, phase, nextTheme, power.state, gridOn, season, reduced])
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
    const nextZoom = Math.min(map.getZoom() + .65, map.getMaxZoom())
    const target = nextZoom === map.getMaxZoom() ? blockCenter(map.getCenter()) : undefined
    const changes = {
      plus: { zoom: nextZoom, ...(target ? { center: target } : {}) },
      minus: { zoom: map.getZoom() - .65 },
      rotate: { bearing: map.getBearing() + 45 },
      tilt: { pitch: flat ? 47 : 0 },
      home: homeView.current,
    }
    map.easeTo({ ...changes[action], duration: 360 })
    // easeTo가 이전 이동을 끝내며 moveend를 보낼 수 있어 새 목표는 호출 후 기록한다.
    if ((action === 'plus' || action === 'minus') && map.isMoving()) pendingZoom.current = changes[action]
  }

  useEffect(() => { if (!setup) select(null) }, [setup])
  const loads = view.demand.facilities_kw
  return (
    <>
      <section className={'district ' + phase} data-season={season} data-overview={overview} data-lighting={theme} data-daylight={daylight.toFixed(2)} data-skin={skin}
        data-supply={power.state} data-source={power.primary} data-mode={run.mode} data-grid={view.gridOn ? 'on' : 'off'} aria-label="가상 구역의 시설별 필수 수요">
        <div className="map-viewport" ref={host} />
        <canvas className="map-fade" ref={previous} aria-hidden="true" />
        {!setup && phase === 'ready' && mapRef.current && <ImpactIntro running={running} map={mapRef.current}
          awaitingIntro={awaitingIntro} onIntroEnd={onIntroEnd} overview={overview} onOverview={toggleOverview} onReplay={()=>{
          // 도입부를 다시 보는 동안에도 연료·시각과 진행 막대의 소수 위치를 보존한다.
          onPause()
          select(null)
          if (homeView.current) mapRef.current?.jumpTo(homeView.current)
        }}/>}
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
        {!selected && phase !== 'loading' && <EnergyMix panel={mixPanel} chargingPair={view.left.mode === 'B1'} run={run} power={power} open={() => select('energy')} />}
        <MapControls auto={lighting === 'auto'} onAuto={onAuto} view={view} power={power} clock={clock} side={side} chooseSide={setSide} />
        {phase !== 'ready' && <span className="map-notice">{phase === 'loading' ? '지도 준비 중' : '정적 지도'}</span>}
      </section>
      {selected && <SiteDetail onSeek={onSeek} data={data} view={view} id={selected} close={close} />}
    </>
  )
}

function camera(element: HTMLElement, panel: HTMLElement) {
  const covered = panel.offsetLeft > 0 ? panel.offsetLeft + panel.offsetWidth : 0
  const base = framing(element.clientWidth, element.clientHeight, covered)
  if (element.closest('[data-folded=true]')) {
    base.padding = {left:0,right:0,top:0,bottom:0}
    return base
  }
  if(element.parentElement?.dataset.overview==='true') {
    // 3D 전경에서는 중앙 네 부지와 강 건너·전면의 피해 구역이 함께 보이도록 시야를 넓힌다.
    base.padding={left:0,right:0,top:10,bottom:element.clientWidth>850 ? Math.round(element.clientHeight*.16) : 0}
    base.zoom-=element.clientWidth > 850 ? .38 : .49
    base.bearing=-25
    base.pitch=46
  }
  return base
}

function alignPins(map: Map, pins: Partial<Record<SiteId, HTMLButtonElement>>) {
  const rect = map.getContainer()
  const left = map.getPadding().left ?? 0
  const width = rect.clientWidth, height = rect.clientHeight
  rect.dataset.zoom = map.getZoom().toFixed(4)
  rect.dataset.center = map.getCenter().toArray().map(v => v.toFixed(7)).join(',')
  const small = width - left < 720
  const drawn: { x: number; y: number }[] = []
  for (const id of siteIds) {
    const pin = pins[id]
    if (!pin) continue
    const { x, y } = map.project(lngLat(sites[id].center))
    // 화면 가장자리에서는 카드에 가려진 반쪽 이름표를 남기지 않는다.
    pin.hidden = x < left + 20 || x > width - 20 || y < 0 || y > height
    if (pin.hidden) continue
    // 근접한 표식은 수요 숫자를 먼저 줄이고, 이름까지 겹치는 경우에만 아이콘으로 표시한다.
    const near = (gap: number) => drawn.some(p => Math.abs(p.x - x) < gap && Math.abs(p.y - y) < (small ? 37 : 43))
    pin.classList.toggle('brief', near(small ? 143 : 178))
    pin.classList.toggle('compact', near(small ? 96 : 120))
    pin.style.translate = x + 'px ' + y + 'px'
    drawn.push({ x, y })
  }
}
