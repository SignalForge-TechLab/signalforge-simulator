import type { Map, StyleSpecification, ExpressionSpecification } from 'maplibre-gl'
import { makeDistrict } from './geometry.ts'
import { paints, tone, type Paint } from './palette.ts'
import type { SiteId, Theme } from './sites.ts'
import type { Supply } from './power.ts'

const light = (theme: Theme): StyleSpecification['light'] => ({
  anchor: 'map', position: [1.4, 224, 45], intensity: theme === 'day' ? .29 : .22,
  color: theme === 'day' ? '#ffffff' : theme === 'twilight' ? '#ffdfbd' : '#d6e8ff',
})

// 한 번 만든 지오메트리에 재질만 적용한다. 시설의 조명 상태와 주변 건물의 시각을 분리한다.
function colors(theme: Theme, supply: Supply, gridOn: boolean) {
  const palette = Object.fromEntries((Object.keys(paints) as Paint[]).map(k => [k, tone(k, theme)]))
  // 가상 단지 외부의 조명은 외부망 연결 상태만 반영한다.
  if (gridOn && theme !== 'day') {
    palette.porch = '#ffdb8b'
    palette.lamp = '#fff0bf'
  }
  const {ground, ...surfaces} = palette
  const land: ExpressionSpecification = [
    'match', ['get','paint'], 'ground', ground!, ...Object.entries(surfaces).flat(), '#273752',
  ]
  const lowLight = theme !== 'day'
  const glow = supply === 'full' ? lowLight ? '#ffdb88' : '#7ad9ed'
    : supply === 'partial' ? '#ffa744' : lowLight ? '#142434' : '#4e687c'
  const edge = supply === 'full' ? theme === 'night' ? '#59edff' : lowLight ? '#ffdfaa' : '#f6ffff'
    : supply === 'partial' ? '#f7a851' : palette.rim!
  const dim = (supply === 'off' || supply === 'idle') && lowLight
  const solid: ExpressionSpecification = ['case', ['has','site'],
    ['match', ['get','paint'], ['panes','glass','warm'], glow, 'rim', edge,
      'cell', supply === 'full' ? (theme === 'night' ? '#66d5ff' : '#64add9') : '#364565',
      ['roof','greenRoof','blueRoof','trim'], dim ? '#344356' : land,
      'panel', dim ? '#101d31' : land, land],
    // 주변 건물이 주 시설보다 밝아지지 않도록 조절한다.
    ['case', ['==', ['get','paint'], 'roof'], palette.urban!, land]]
  return { ground: ground!, land, solid }
}

export function mapStyle(theme: Theme, supply: Supply = 'full', gridOn = false): StyleSpecification {
  const ink = colors(theme, supply, gridOn)
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    light: light(theme),
    sources: {
      district: { type: 'geojson', data: makeDistrict(), maxzoom: 19, tolerance: .08 },
    },
    layers: [
      { id: 'base', type: 'background', paint: { 'background-color': ink.ground } },
      { id: 'land', type: 'fill', source: 'district', filter: ['==', 'kind', 'land'],
        paint: { 'fill-color': ink.land, 'fill-antialias': false } },
      { id: 'shadow', type: 'fill', source: 'district', filter: ['==', 'kind', 'shadow'],
        paint: { 'fill-color': ink.land, 'fill-opacity': .21 } },
      { id: 'sites', type: 'fill', source: 'district', filter: ['==', 'kind', 'site'],
        paint: { 'fill-color': ink.land, 'fill-opacity': .04 } },
      { id: 'outline', type: 'line', source: 'district', filter: ['==', 'kind', 'none'],
        paint: { 'line-color': ink.land, 'line-width': 3 } },
      { id: 'buildings', type: 'fill-extrusion', source: 'district', filter: ['==', 'kind', 'solid'],
        paint: {
          'fill-extrusion-color': ink.solid,
          'fill-extrusion-base': ['get', 'bottom'], 'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-vertical-gradient': true,
        } },
    ],
  }
}

export function setPalette(map: Map, theme: Theme, supply: Supply = 'full', gridOn = false) {
  const ink = colors(theme, supply, gridOn)
  map.setPaintProperty('base', 'background-color', ink.ground)
  for (const id of ['land', 'shadow', 'sites']) map.setPaintProperty(id, 'fill-color', ink.land)
  map.setPaintProperty('outline', 'line-color', ink.land)
  map.setPaintProperty('buildings', 'fill-extrusion-color', ink.solid)
  map.setLight(light(theme)!)
}

export function outline(map: Map, id: SiteId | null) {
  map.setFilter('outline', ['all', ['==', 'kind', 'site'], ['==', 'site', id ?? '']])
}
