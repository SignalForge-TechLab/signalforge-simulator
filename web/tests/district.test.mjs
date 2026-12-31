import { featureFilter } from "@maplibre/maplibre-gl-style-spec"
import { damageStage, waves, echoes, introSeconds } from "../src/map/scenePlan.ts"
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { framing } from '../src/map/camera.ts'
import { mapStyle, outline, setPalette, showDamage } from '../src/map/style.ts'
import { detail, isSite, lngLat, siteIds, sites } from '../src/map/sites.ts'
import { selectHour } from '../src/simulation/selectors.ts'

const data = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url), 'utf8')).cases.CONT168_FULL
const style = mapStyle('day')
const fixed = style.sources.district.data.features
const perimeter = style.sources.perimeter.data.features
const features = [...fixed, ...perimeter]

test('지도는 자체 GeoJSON만 사용하며 모든 다각형이 닫혀 있고 높이와 두 가지 색이 유효하다', () => {
  assert.deepEqual(Object.keys(style.sources), ['district', 'perimeter'])
  assert.equal(style.sources.district.type, 'geojson')
  assert.equal(style.sources.perimeter.type, 'geojson')
  assert.ok(!JSON.stringify(style).includes('http'))
  for (const { geometry, properties: p } of features) {
    const ring = geometry.coordinates[0]
    assert.ok(ring.length >= 4)
    assert.deepEqual(ring[0], ring.at(-1))
    assert.ok(ring.every(([x, y]) => Math.abs(x) < .02 && Math.abs(y) < .02))
    for (const color of [p.day, p.night]) assert.match(color, /^#[0-9a-f]{6}$/i)
    if (p.kind === 'solid') assert.ok(p.top > p.bottom && p.bottom >= 0)
    if (p.site) assert.ok(isSite(p.site))
  }
})

test('각 표식은 해당 단지 안에 있고 각 단지에는 입체 건물이 있다', () => {
  const campuses = features.filter(f => f.properties.kind === 'site')
  assert.equal(campuses.length, 4)
  for (const id of siteIds) {
    const ring = campuses.find(f => f.properties.site === id).geometry.coordinates[0]
    const [a, , b] = ring
    const [x, y] = lngLat(sites[id].center)
    assert.ok(a[0] < x && x < b[0] && a[1] < y && y < b[1])
    assert.ok(features.some(f => f.properties.site === id && f.properties.top >= 10))
  }
  assert.equal(isSite('toString'), false)
  assert.equal(isSite(null), false)
})

test('모든 경과 시점의 세 시설 비중 합은 100%이고 구역 전체 수요와 일치한다', () => {
  const loads = siteIds.filter(id => id !== 'energy')
  assert.deepEqual(loads.sort(), Object.keys(data.timeline[0].facilities_kw).sort())
  for (let t = 0; t <= data.hours; t++) {
    const { index, demand } = selectHour(data, t)
    const rows = loads.map(id => detail(data.timeline, index, id))
    assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.share, 0) - 100) < 1e-6)
    assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.kw, 0) - demand.demand_kw) < 1e-6)
    for (const row of rows) {
      assert.equal(row.values.length, 24)
      assert.equal(row.values[index-row.first], row.kw)
      assert.ok(row.peak >= row.kw)
    }
  }
})

test('24시간과 종료 시의 하루 구간, 합계가 0일 때의 비중을 구분한다', () => {
  const hospital = detail(data.timeline, 24, 'hospital')
  assert.equal(hospital.first, 24)
  assert.equal(hospital.kw.toFixed(2), '327.98')
  assert.equal(hospital.share.toFixed(1), '67.3')
  assert.equal(hospital.peak.toFixed(2), '431.46')
  const end = detail(data.timeline, selectHour(data, 168).index, 'high_school')
  assert.equal(end.first, 144)
  assert.equal(end.kw, data.timeline[167].facilities_kw.high_school)
  assert.equal(detail([{ demand_kw: 0, facilities_kw: { hospital: 0 } }], 0, 'hospital').share, null)
})

test('주야간 색상 변경과 선택 테두리는 카메라와 데이터 소스를 건드리지 않는다', () => {
  const layers = new Map(style.layers.map(item => [item.id, structuredClone(item)]))
  const map = {
    setLight(value) { this.light = value },
    setPaintProperty(layer, property, value) { layers.get(layer).paint[property] = value },
    setFilter(layer, filter) { layers.get(layer).filter = filter },
  }
  outline(map, 'hospital')
  const selected = structuredClone(layers.get('outline').filter)
  setPalette(map, 'night')
  assert.notDeepEqual(layers.get('buildings').paint['fill-extrusion-color'], style.layers.find(l => l.id === 'buildings').paint['fill-extrusion-color'])
  assert.deepEqual(layers.get('outline').filter, selected)
  setPalette(map, 'day')
  assert.deepEqual(map.light, style.light)
  for (const layer of style.layers) assert.deepEqual(layers.get(layer.id).paint, layer.paint)
  outline(map, null)
  assert.notDeepEqual(layers.get('outline').filter, selected)
})

test('초기 구도는 데스크톱 비교 카드만큼 중심을 옮기고 모바일에서는 전체 폭을 쓴다', () => {
  const full = framing(1440, 726, 384)
  const mobile = framing(390, 305, 0)
  assert.equal(full.padding.left, 384)
  assert.equal(mobile.padding.left, 0)
  assert.ok(full.zoom > mobile.zoom && full.zoom < 21)
  assert.ok(mobile.pitch > 0 && full.pitch <= 60)
})

test('피격 전후 도형은 주변부에만 속하고 공급 시설과 분리된다', () => {
  for (const v of ['intact','ruins']) {
    const items=features.filter(f=>f.properties.variant===v)
    assert.ok(items.length>0)
    for (const f of items) {
      assert.equal(f.properties.site,undefined)
      const ring = f.geometry.coordinates[0]
      // 모든 꼭짓점이 동일한 경계 바깥에 있어야 중앙 부지를 가로지르는 면도 걸러낸다.
      assert.ok([0,1].some(axis=>[-1,1].some(sign=>
        ring.every(p=>sign*p[axis]>lngLat([200,164])[axis]))))
    }
  }
  assert.equal(features.filter(f=>f.properties.paint==='insulation' && f.properties.site==='energy').length,6)
})

test('피해 단계 갱신은 외곽 소스에만 적용하며 같은 도형을 중복 렌더링하지 않는다',()=>{
  assert.ok(fixed.length && perimeter.length)
  assert.ok(fixed.every(f=>!f.properties.variant))
  assert.ok(perimeter.every(f=>f.properties.variant && !f.properties.site))
  assert.equal(new Set(features).size, features.length)
  const updated=[]
  showDamage({setFilter(id){ updated.push(id) }}, 2)
  assert.deepEqual(updated, style.layers.filter(l=>l.source==='perimeter').map(l=>l.id))
})

test('MapLibre의 실제 필터로 온전한 구역부터 마지막 잔해까지 모든 단계에서 네 부지를 보존한다',()=>{
  const kinds={land:'land',shadow:'shadow',buildings:'solid'}
  const filters={}
  const map={ setFilter(name,expr){ filters[name]=featureFilter(expr).filter } }
  assert.equal(new Set(features.filter(f=>f.properties.site).map(f=>f.properties.site)).size,4)
  for(let stage=0;stage<=waves.length;stage++){
    showDamage(map,stage)
    for(const [layer,kind] of Object.entries(kinds)) {
      const staticFilter=featureFilter(style.layers.find(l=>l.id===layer).filter).filter
      const keep=filters['perimeter-'+layer]
      const expected=features.filter(({properties:p})=>p.kind===kind &&
        (!p.variant || (p.stage<=stage ? p.variant==='ruins' : p.variant==='intact')))
      const actual=[...fixed.filter(f=>staticFilter({zoom:16},f)),...perimeter.filter(f=>keep({zoom:16},f))]
      assert.equal(actual.length,expected.length)
      assert.ok(actual.every((f,i)=>f===expected[i]),layer+' 단계 '+stage)
    }
    if (stage) for(const v of ['intact','ruins']) {
      assert.ok(features.some(f=>f.properties.stage===stage && f.properties.variant===v))
    }
  }
})

test('도입부와 후속 장면은 1~2발씩 외곽에서만 발생하고 시간 역순에도 같은 단계를 돌려준다',()=>{
  assert.equal(damageStage(introSeconds),waves.length)
  for (const [i,event] of waves.entries()) {
    assert.equal(damageStage(event.at-.01),i)
    assert.equal(damageStage(event.at),i+1)
  }
  assert.equal(damageStage(0),0)
  for(const {points} of [...waves,...echoes]) {
    assert.ok(points.length>0 && points.length<=2)
    for (const [x,y] of points) assert.ok(Math.abs(x)>200 || Math.abs(y)>164)
  }
})

test('계절과 외부망은 배경 재질만 바꾸며 지도 필터와 발전량 계산을 유지한다', () => {
  const colors = new Map()
  const map = {
    setLight() {},
    setPaintProperty(id, _, value) { colors.set(id, value) },
  }
  const before = selectHour(data,36)
  for (const [clock,light] of [['day',1],['night',0],['twilight',1/3]]) {
    setPalette(map,clock,'full',false,light,'summer')
    const summer = colors.get('land')
    setPalette(map,clock,'full',false,light,'winter')
    const winter = colors.get('land')
    assert.notDeepEqual(summer,winter)
    setPalette(map,clock,'full',true,light,'winter')
    if (clock==='day') assert.deepEqual(colors.get('land'),winter)
    else assert.notDeepEqual(colors.get('land'),winter)
    setPalette(map,clock,'full',false,light,'summer')
    assert.deepEqual(colors.get('land'),summer)
  }
  assert.deepEqual(selectHour(data,36),before)
})
