import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { mapClock, mapSupply, powerFlow, kw } from '../src/map/power.ts'
import { tone } from '../src/map/palette.ts'
import { circumference, sites, lngLat } from '../src/map/sites.ts'
import { framing, navigation, boundCenter, constrainCamera, zoomLimits, blockCenter } from '../src/map/camera.ts'
import { selectHour } from '../src/simulation/selectors.ts'
import { tolerance } from '../src/simulation/comparison.ts'

const cases = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url))).cases

test('자동 스타일은 매일 같은 시각에 전환하고 수동 고정은 실험 시계를 바꾸지 않는다', () => {
  for (let t = 0; t <= 168; t++) {
    const h = t % 24
    const clock = mapClock(t, 'auto')
    const expected = [6, 7, 18, 19].includes(h) ? ['twilight', 'blend']
      : h >= 8 && h < 18 ? ['day', 'campus'] : ['night', 'neon']
    assert.deepEqual([clock.theme, clock.skin], expected, t + '시간')
    for (const [mode, skin] of [['day', 'campus'], ['night', 'neon']]) {
      const fixed = mapClock(t, mode)
      assert.deepEqual([fixed.theme, fixed.skin, fixed.hour, fixed.label], [mode, skin, h, clock.label])
    }
  }
  assert.equal(mapClock(24, 'auto').label, '00:00')
  assert.equal(mapClock(44, 'auto').label, '20:00')
})

test('05~08시와 17~20시는 서서히 밝아지고 어두워지며 수동 모드는 고정한다', () => {
  const level = h => mapClock(h,'auto').daylight
  assert.deepEqual([5,6,7,8,17,18,19,20].map(level),[0,1/3,2/3,1,1,2/3,1/3,0])
  assert.equal(level(5.5),1/6)
  assert.notEqual(tone('ground','twilight',level(6)),tone('ground','twilight',level(7)))
  assert.equal(mapClock(42,'day').daylight,1)
  assert.equal(mapClock(36,'night').daylight,0)
})

test('동일 시각 A의 공급 중단과 B1의 정상 공급, 부분 공급과 회복을 구분한다', () => {
  const at = t => selectHour(cases.CONT168_FULL, t)
  assert.equal(mapSupply(at(24).left.flow).state, 'off')
  assert.equal(mapSupply(at(24).right.flow).state, 'full')
  assert.equal(mapSupply(at(48).right.flow).state, 'partial')
  assert.equal(mapSupply(at(49).right.flow).state, 'off')
  assert.equal(mapSupply(at(58).right.flow).state, 'full')
})

test('충전·재고와 현재 부하 공급을 구분하고 계산 오차로 조명이 켜지지 않는다', () => {
  const row = { grid_kwh: 0, generator_kwh: 0, ess_kwh: 0, pv_direct_kwh: 0,
    grid_charge_kwh: 800, soc_kwh: 100, fuel_left_l: 30, unserved_kwh: 0 }
  assert.equal(mapSupply(row).state, 'idle')
  assert.equal(mapSupply({...row, pv_direct_kwh: 1e-12, unserved_kwh: 10}).state, 'off')
  assert.equal(mapSupply({...row, grid_kwh: 100, unserved_kwh: 1e-12}).state, 'full')
})

test('공개 데이터의 모든 조건과 종료 시점에서 구역 공급 상태가 부하 수지와 같다', () => {
  let count = 0
  for (const data of Object.values(cases)) for (let t=0; t<=data.hours; t++) {
    const view = selectHour(data,t)
    for (const run of [view.A,view.B1,view.B2]) {
      const missing = run.flow.unserved_kwh
      const state = missing <= tolerance ? 'full' : view.demand.demand_kw - missing <= tolerance ? 'off' : 'partial'
      assert.equal(mapSupply(run.flow).state,state)
      count++
    }
  }
  assert.equal(count, 1599)
})

test('3×3 이동 범위는 초기 한 칸을 중심으로 하고 전체 축소 시 중앙을 유지한다', () => {
  for (const [w,h,left] of [[1440,726,384],[390,305,0],[820,500,0]]) {
    const home = framing(w,h,left)
    const box = navigation(w,h,home)
    assert.deepEqual(boundCenter(box,home.zoom,90,-80),[box.cell.x,-box.cell.y])
    const far = boundCenter(box,box.minZoom,90,-80)
    assert(far.every(v=>Math.abs(v)<1e-10))
    const close = boundCenter(box,home.zoom+1,-90,80)
    // zoom + 1이 16을 넘으면 부동소수점 정밀도가 달라져 차가 1에서 미세하게 벗어난다.
    assert.ok(Math.abs(close[0] + 1.25 * box.cell.x) < 1e-14)
    assert.ok(Math.abs(close[1] - 1.25 * box.cell.y) < 1e-14)
  }
})

test('실험 36·44·45시간의 인입 전력과 시설 공급, ESS 충방전을 구분한다', () => {
  const solar = powerFlow(selectHour(cases.CONT168_FULL,36).B1.flow)
  assert.equal(solar.primary, 'solar')
  assert.equal(kw(solar.solarUsed), '1,001')
  assert.equal(kw(solar.charge), '402')
  assert.equal(kw(solar.delivered), '599')
  const stored = powerFlow(selectHour(cases.MAR2026,44).B2.flow)
  assert.equal(stored.primary, 'ess')
  assert.equal(stored.battery, '방전')
  assert.equal(kw(stored.delivered), '524')
  const grid = powerFlow(selectHour(cases.MAR2026,45).B2.flow)
  assert.equal(grid.primary, 'grid')
  assert.equal(grid.battery, '충전')
  assert.equal(kw(grid.charge), '800')
  assert.equal(kw(grid.delivered), '511')
  assert.equal(kw(grid.gridUsed), '1,311')
})

test('모든 시간의 인입 전력은 공급과 충전의 합이며 단전 시 광점을 켤 전원은 없다', () => {
  for (const data of Object.values(cases)) for (const run of Object.values(data.conditions)) {
    for (const row of run.series) {
      const p = powerFlow(row)
      const total = p.gridUsed + p.solarUsed + row.ess_kwh + row.generator_kwh
      assert.ok(Math.abs(total - p.charge - p.delivered) <= tolerance)
      assert.equal(p.primary === 'none', p.state === 'off' || p.state === 'idle')
      if (p.state === 'off') assert.equal(p.percent, '0%')
      if (p.active.length) assert.equal(p.loads[p.primary], Math.max(...Object.values(p.loads)))
      assert.ok(p.charge <= tolerance || p.loads.ess <= tolerance)
    }
  }
})

test('잔량이 남아 있어도 부하에 전달되지 않으면 중단이고 무수요는 중단과 구분한다', () => {
  const flow = { ...cases.CONT168_FULL.conditions.A.series[24], fuel_left_l: 100, soc_kwh: 40 }
  assert.equal(powerFlow(flow).state,'off')
  assert.equal(powerFlow({...flow, generator_kwh:0, unserved_kwh:0}).state,'idle')
  assert.equal(powerFlow({...flow, unserved_kwh:2, pv_direct_kwh:1}).state,'partial')
  assert.equal(kw(.34),'<1')
  assert.equal(kw(1e-10),'0')
})

test('혼합색은 부하에 보낸 전력에만 비례하며 충전량에 영향받지 않는다', () => {
  const row = selectHour(cases.CONT168_FULL,42).B1.flow
  const mixed = powerFlow({...row, ess_kwh:0, generator_kwh:100, pv_direct_kwh:300})
  assert.equal(mixed.blend,'rgb(235,188,66)')
  assert.equal(mixed.blend,powerFlow({...row, ess_kwh:0, generator_kwh:100, pv_direct_kwh:300, pv_charge_kwh:20}).blend)
  assert.equal(powerFlow(selectHour(cases.CONT168_FULL,36).B1.flow).blend,undefined)
})

test('기울기·방향·화면 너비에 따라 도면 끝과 한 블록의 최대 배율을 함께 제한한다', () => {
  for (const [w,h,left] of [[1440,726,399],[390,353,0],[320,330,0],[1024,608,328],[1920,906,399],[2560,906,399]]) {
    const home = framing(w,h,left)
    const box = navigation(w,h,home)
    const ox = (w + left - home.padding.right) / 2
    const oy = (h + home.padding.top - home.padding.bottom) / 2
    for (const pitch of [0,40,47,50]) for (const bearing of [-156,-90,-21,0,24,69,137]) {
      const { minZoom, maxZoom } = zoomLimits(box,pitch,bearing)
      assert.ok(maxZoom > minZoom)
      const p = pitch * Math.PI / 180, b = bearing * Math.PI / 180
      const scale = 512 * 2 ** maxZoom / circumference
      // 최대 확대에서 부지의 네 꼭짓점과 병원 지붕을 직접 화면에 투영해 잘림을 검사한다.
      for (const [dx,dy,z] of [[87.5,69.5,0],[-87.5,69.5,0],[-87.5,-69.5,0],[87.5,-69.5,0],
        [56,48,35],[-56,48,35],[56,12,35],[-56,12,35]]) {
        const x = (dx * Math.cos(b) - dy * Math.sin(b)) * scale
        const y = (dx * Math.sin(b) + dy * Math.cos(b)) * scale
        const ratio = 1 + (y * Math.sin(p) - z * scale * Math.cos(p)) / (1.5*h)
        const sx = ox + x / ratio, sy = oy - (y * Math.cos(p) + z * scale * Math.sin(p)) / ratio
        assert.ok(sx > left && sx < w - home.padding.right)
        assert.ok(sy > (left ? 65 : 45) && sy < h - (left ? home.padding.bottom + 26 : 78))
      }
      for (const lng of [-2,2]) for (const lat of [-1,1]) for (const zoom of [0,home.zoom,24]) {
        const view = constrainCamera(box,{center:{lng,lat},pitch,bearing,zoom})
        assert.ok(view.zoom >= minZoom && view.zoom <= maxZoom)
        const [cx,cy] = view.center.map(v=>v*circumference/360)
        const unit = circumference/(512 * 2 ** view.zoom)
        for (const y of [-oy,h-oy]) for (const x of [-ox,w-ox]) {
          const k = 1 + y * Math.tan(p) / (1.5*h)
          const u = x*unit/k, v = -y*unit/(k*Math.cos(p))
          assert.ok(Math.abs(cx + u*Math.cos(b) + v*Math.sin(b)) <= 1800.01)
          assert.ok(Math.abs(cy - u*Math.sin(b) + v*Math.cos(b)) <= 1800.01)
        }
      }
    }
  }
})

test('중앙 네 부지는 가까운 블록으로 정렬하고 외곽은 이동한 위치를 유지한다', () => {
  const focus = ([x,y]) => blockCenter({ lng: x * 360/circumference, lat: y * 360/circumference })
  for (const site of Object.values(sites)) assert.deepEqual(focus(site.center), lngLat(site.center))
  assert.deepEqual(focus([0,0]),lngLat(sites.hospital.center))
  assert.equal(focus([240,0]),undefined)
})
