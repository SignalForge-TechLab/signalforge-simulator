import type { Map, StyleSpecification } from 'maplibre-gl'
import { makeDistrict } from './geometry.ts'
import { paints } from './palette.ts'
import type { SiteId, Theme } from './sites.ts'

const light = (theme: Theme): StyleSpecification['light'] => ({
  anchor: 'map', position: [1.4, 224, 45], intensity: theme === 'day' ? .29 : .22,
  color: theme === 'day' ? '#ffffff' : '#d6e8ff',
})

export function mapStyle(theme: Theme): StyleSpecification {
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    light: light(theme),
    sources: {
      district: { type: 'geojson', data: makeDistrict(), maxzoom: 19, tolerance: .08 },
    },
    layers: [
      { id: 'base', type: 'background', paint: { 'background-color': paints.ground[theme === 'day' ? 0 : 1] } },
      {
        id: 'land', type: 'fill', source: 'district', filter: ['==', 'kind', 'land'],
        paint: { 'fill-color': ['get', theme], 'fill-antialias': false },
      },
      {
        id: 'shadow', type: 'fill', source: 'district', filter: ['==', 'kind', 'shadow'],
        paint: { 'fill-color': ['get', theme], 'fill-opacity': .21 },
      },
      {
        id: 'sites', type: 'fill', source: 'district', filter: ['==', 'kind', 'site'],
        paint: { 'fill-color': ['get', theme], 'fill-opacity': .04 },
      },
      {
        id: 'outline', type: 'line', source: 'district', filter: ['==', 'kind', 'none'],
        paint: { 'line-color': ['get', theme], 'line-width': 3 },
      },
      {
        id: 'buildings', type: 'fill-extrusion', source: 'district', filter: ['==', 'kind', 'solid'],
        paint: {
          'fill-extrusion-color': ['get', theme],
          'fill-extrusion-base': ['get', 'bottom'],
          'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-vertical-gradient': true,
        },
      },
    ],
  }
}

// setStyle이나 새 지도 생성을 피하고 같은 소스의 두 가지 색상만 전환한다.
export function setPalette(map: Map, theme: Theme) {
  map.setPaintProperty('base', 'background-color', paints.ground[theme === 'day' ? 0 : 1])
  for (const id of ['land', 'shadow', 'sites']) map.setPaintProperty(id, 'fill-color', ['get', theme])
  map.setPaintProperty('outline', 'line-color', ['get', theme])
  map.setPaintProperty('buildings', 'fill-extrusion-color', ['get', theme])
  map.setLight(light(theme)!)
}

export function outline(map: Map, id: SiteId | null) {
  map.setFilter('outline', ['all', ['==', 'kind', 'site'], ['==', 'site', id ?? '']])
}
