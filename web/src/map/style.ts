import type { Map, StyleSpecification, ExpressionSpecification } from 'maplibre-gl'
import { waves } from './scenePlan.ts'
import { makeDistrict } from './geometry.ts'
import { paints, tone, type Paint, type Season } from './palette.ts'
import type { SiteId, Theme } from './sites.ts'
import type { Supply } from './power.ts'

const light = (theme: Theme): StyleSpecification['light'] => ({
  anchor: 'map', position: [1.4, 224, 45], intensity: theme === 'day' ? .29 : .22,
  color: theme === 'day' ? '#ffffff' : theme === 'twilight' ? '#ffdfbd' : '#d6e8ff',
})

// 한 번 만든 지오메트리에 재질만 적용한다. 시설의 조명 상태와 주변 건물의 시각을 분리한다.
function colors(theme: Theme, supply: Supply, gridOn: boolean, daylight?: number, season: Season = 'summer') {
  const palette = Object.fromEntries((Object.keys(paints) as Paint[]).map(k => [k, tone(k, theme, daylight, season)]))
  // 가상 단지 외부의 조명은 외부망 연결 상태만 반영한다.
  if (gridOn && theme !== 'day') {
    if ((daylight ?? 0) < .5) palette.porch = '#ffdb8b'
    palette.lamp = '#fff0bf'
  }
  const {ground, ...surfaces} = palette
  const land: ExpressionSpecification = [
    'match', ['get','paint'], 'ground', ground!, ...Object.entries(surfaces).flat(), '#273752',
  ]
  const lowLight = theme !== 'day'
  const glow = supply === 'full' ? lowLight ? '#ffe6af' : '#566c83'
    : supply === 'partial' ? '#ffa744' : lowLight ? '#142434' : '#4e687c'
  const edge = supply === 'full' ? theme === 'night' ? '#59edff' : lowLight ? '#ffdfaa' : '#f6ffff'
    : supply === 'partial' ? '#f7a851' : palette.rim!
  const dim = (supply === 'off' || supply === 'idle') && lowLight
  const urban: ExpressionSpecification = ['case', ['==', ['get','paint'], 'roof'], palette.urban!, land]
  const solid: ExpressionSpecification = ['case', ['has','site'],
    ['match', ['get','paint'], 'panes', lowLight && (daylight ?? 0) < .5 ? glow : land, 'warm', glow, 'rim', edge,
      'glass', dim ? '#101826' : lowLight ? '#3e516a' : land,
      'insulation', dim ? '#1f3548' : lowLight ? '#82f5fa' : land,
      'cell', supply === 'full' ? (theme === 'night' ? '#66d5ff' : '#64add9') : '#364565',
      ['roof','greenRoof','blueRoof','trim'], dim ? '#253448' : lowLight ? ['match',['get','paint'],'roof',season === 'winter' ? '#d0dfeb' : '#adbdd0','greenRoof','#507e73','blueRoof','#4c79a3',land] : land,
      ['lot','lawn','court'], dim ? '#111c2c' : land,
      'panel', dim ? '#101d31' : land, land],
    // 주변 건물이 주 시설보다 밝아지지 않도록 조절한다.
    urban]
  return { ground: ground!, land, solid, urban }
}

export function mapStyle(theme: Theme, supply: Supply = 'full', gridOn = false, daylight?: number, initialStage = waves.length, season: Season = 'summer'): StyleSpecification {
  const ink = colors(theme, supply, gridOn, daylight, season)
  // 피해 단계가 달라져도 중앙 시설과 도로의 타일은 다시 처리하지 않는다.
  const { features } = makeDistrict()
  const fixed = features.filter(f => !f.properties.variant)
  const changed = features.filter(f => f.properties.variant)
  const extrusion = {
    'fill-extrusion-base': ['get', 'bottom'] as ExpressionSpecification,
    'fill-extrusion-height': ['get', 'top'] as ExpressionSpecification,
    'fill-extrusion-vertical-gradient': true,
  }
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    light: light(theme),
    sources: {
      district: { type: 'geojson', data: { type: 'FeatureCollection', features: fixed }, maxzoom: 19, tolerance: .08 },
      perimeter: { type: 'geojson', data: { type: 'FeatureCollection', features: changed }, maxzoom: 19, tolerance: .08 },
    },
    layers: [
      { id: 'base', type: 'background', paint: { 'background-color': ink.ground } },
      { id: 'land', type: 'fill', source: 'district', filter: ['==', 'kind', 'land'],
        paint: { 'fill-color': ink.land, 'fill-antialias': false } },
      { id: 'perimeter-land', type: 'fill', source: 'perimeter', filter: visible('land', initialStage),
        paint: { 'fill-color': ink.land, 'fill-antialias': false } },
      { id: 'shadow', type: 'fill', source: 'district', filter: ['==', 'kind', 'shadow'],
        paint: { 'fill-color': ink.land, 'fill-opacity': .43 } },
      { id: 'perimeter-shadow', type: 'fill', source: 'perimeter', filter: visible('shadow', initialStage),
        paint: { 'fill-color': ink.land, 'fill-opacity': .43 } },
      { id: 'sites', type: 'fill', source: 'district', filter: ['==', 'kind', 'site'],
        paint: { 'fill-color': ink.land, 'fill-opacity': .04 } },
      { id: 'outline', type: 'line', source: 'district', filter: ['==', 'kind', 'none'],
        paint: { 'line-color': ink.land, 'line-width': 3 } },
      { id: 'perimeter-buildings', type: 'fill-extrusion', source: 'perimeter', filter: visible('solid', initialStage),
        paint: { ...extrusion, 'fill-extrusion-color': ink.urban } },
      { id: 'buildings', type: 'fill-extrusion', source: 'district', filter: ['==', 'kind', 'solid'],
        paint: { ...extrusion, 'fill-extrusion-color': ink.solid } },
    ],
  }
}

export function setPalette(map: Map, theme: Theme, supply: Supply = 'full', gridOn = false, daylight?: number, season: Season = 'summer') {
  const ink = colors(theme, supply, gridOn, daylight, season)
  map.setPaintProperty('base', 'background-color', ink.ground)
  for (const id of ['land', 'shadow', 'sites', 'perimeter-land', 'perimeter-shadow']) map.setPaintProperty(id, 'fill-color', ink.land)
  map.setPaintProperty('outline', 'line-color', ink.land)
  map.setPaintProperty('buildings', 'fill-extrusion-color', ink.solid)
  map.setPaintProperty('perimeter-buildings', 'fill-extrusion-color', ink.urban)
  map.setLight(light(theme)!)
}

// 훼손 전후의 도형을 같은 데이터에 넣어 시작 장면을 다시 봐도 새 지도를 만들지 않는다.
function visible(kind: string, stage: number): import('maplibre-gl').FilterSpecification {
  return ['all', ['==', 'kind', kind], ['any',
    ['all', ['==','variant','intact'], ['>','stage',stage]],
    ['all', ['==','variant','ruins'], ['<=','stage',stage]],
  ]]
}

export function showDamage(map: Map, stage: number) {
  map.setFilter('perimeter-land', visible('land', stage))
  map.setFilter('perimeter-shadow', visible('shadow', stage))
  map.setFilter('perimeter-buildings', visible('solid', stage))
}

export function outline(map: Map, id: SiteId | null) {
  map.setFilter('outline', ['all', ['==', 'kind', 'site'], ['==', 'site', id ?? '']])
}
