import { pick } from './choice-ui.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { lngLat, sites } from '../src/map/sites.ts'
import { navigation, framing, zoomLimits } from '../src/map/camera.ts'

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  // Mac에서 실제 GPU로 모션을 확인할 때만 지정한다. 기본 검사는 기존 소프트웨어 렌더러를 사용한다.
  args: process.env.SF_CHROME_GPU === 'metal'
    ? ['--enable-gpu', '--use-angle=metal']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const target = process.env.DEMO_URL ?? pathToFileURL(resolve('dist-offline/SignalForge.html')).href
const errors = []
async function open(width, touch) {
  const page = await browser.newPage({ hasTouch: touch, reducedMotion: 'no-preference', deviceScaleFactor: touch ? 2 : 1, viewport: {width, height: 900} })
  page.setDefaultTimeout(16000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(target)
  await page.waitForSelector('.district.ready .pin.hospital')
  await page.click('.begin')
  return page
}
const camera = page => page.locator('.map-viewport').evaluate(el=>({
  xy: el.dataset.center.split(',').map(Number), zoom: Number(el.dataset.zoom),
  width: el.clientWidth, height:el.clientHeight,
  covered: document.querySelector('aside').offsetLeft+document.querySelector('aside').offsetWidth,
  path: document.querySelector('.wire .core').getAttribute('d'),
}))
const settle = page => page.waitForTimeout(850)
try {
  const page = await open(1440,false)
  const district = page.locator('.district')
  const seek = t => page.locator('#elapsed').fill(String(t))
  const state = () => district.getAttribute('data-supply')
  const skin = () => district.getAttribute('data-skin')
  const light = () => district.getAttribute('data-lighting')
  const shown = sel => page.locator(sel).first().evaluate(el => getComputedStyle(el).display !== 'none')
  const panel = () => page.locator('aside').evaluate(el=>getComputedStyle(el).backgroundColor)
  const base = await panel()
  const alarm = () => page.locator('.hub .alarm').isVisible()
  const source = () => district.getAttribute('data-source')
  const flow = () => page.innerText('.mix-total strong')
  const tag = name => page.locator('.flow-tag[data-source=' + name + '] text').textContent()
  assert.equal(await light(), 'night')
  assert.equal(await skin(), 'neon')
  assert.equal(await state(), 'full')
  assert(await shown('.wire .bead'))
  assert((await page.locator('.wire .bead').first().evaluate(el=>el.getAnimations().length))>0)
  await page.locator('.impact-caption').waitFor({ state: 'visible' })
  // 도입부 길이만큼 시간을 건너뛰지 않도록 실제 장면과 재생 버튼을 함께 확인한다.
  await page.waitForSelector('.impact-canvas[data-scene=intro][data-stage="8"]', { timeout: 25000 })
  assert.equal(await page.inputValue('#elapsed'), '0')
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  await page.waitForSelector('.impact-canvas[data-scene=flight]')
  assert.equal(await page.getAttribute('.play', 'aria-label'), '일시정지')
  assert.equal(await page.getAttribute('[data-picker=speed]','data-value'), '1')
  await page.waitForFunction(()=>document.querySelector('#elapsed').value==='1')
  await pick(page,'speed','8')
  await page.waitForSelector('.result.A[data-state=off]')
  await page.click('.play')
  assert.equal(await page.getAttribute('.result.B1','data-state'), 'full')
  await pick(page,'speed','1')
  await seek(24)
  await page.waitForSelector('.impact-canvas[data-scene=embers]')
  console.log('첫 피격 장면 중 0시간 유지, 종료 후 1배속 자동 재생과 A의 첫 공급 중단 확인')
  // 장면이 끝나도 잔불은 보이고, 중앙 네 부지의 기준점에는 화염 픽셀이 없어야 한다.
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.impact-canvas')
    const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    return pixels.some((v,i) => i%4===3 && v>32)
  })
  const clearCenters = await page.locator('.impact-canvas').evaluate(canvas => {
    const area = canvas.getBoundingClientRect()
    const pins = [...document.querySelectorAll('.pin')]
    return pins.length === 4 && pins.every(pin => {
      const rect = pin.getBoundingClientRect()
      const x = (rect.left + rect.width/2 - area.left)*canvas.width/area.width
      const y = (rect.bottom + 18 - area.top)*canvas.height/area.height
      return x>0 && x<canvas.width && y>0 && y<canvas.height &&
        canvas.getContext('2d').getImageData(x,y,1,1).data[3] === 0
    })
  })
  assert.ok(clearCenters, '네 부지의 중심에서 피해 효과가 겹치면 안 됨')
  await page.click('[aria-label="피해 흔적"]')
  assert.equal(await page.getAttribute('[aria-label="피해 흔적"]','aria-pressed'),'false')
  assert.equal(await page.locator('.impact-canvas').count(),0)
  await page.click('[aria-label="가상 피격 장면 다시 보기"]')
  await page.waitForSelector('.impact-canvas[data-scene=intro]')
  await page.keyboard.press('Escape')
  assert.equal(await page.getAttribute('[aria-label="피해 흔적"]','aria-pressed'),'true')
  assert.equal(await page.inputValue('#elapsed'),'24')
  // 8배속 도중 연출을 다시 볼 때 시뮬레이션은 그 시각에서 정지해야 한다.
  await pick(page,'speed','8')
  await page.click('.play')
  await page.waitForFunction(()=>Number(document.querySelector('#elapsed').value)>24)
  await page.click('[aria-label="가상 피격 장면 다시 보기"]')
  await page.waitForSelector('.impact-canvas[data-scene=intro]')
  const frozen = await page.inputValue('#elapsed')
  await page.waitForTimeout(420)
  assert.equal(await page.inputValue('#elapsed'), frozen)
  assert.equal(await page.getAttribute('.play','aria-label'), '재생')
  await page.waitForSelector('.impact-canvas[data-scene=embers]', { timeout: 25000 })
  assert.equal(await page.inputValue('#elapsed'), frozen)
  assert.equal(await page.getAttribute('.play','aria-label'), '재생')
  await pick(page,'speed','1')
  await seek(24)
  await page.click('[aria-label="3D 전경"]')
  await page.waitForSelector('.district[data-overview=true]')
  assert(!await page.locator('aside').isVisible())
  assert(!await page.locator('.pin.hospital').isVisible())
  assert(await page.locator('.wire .core').first().isVisible())
  await page.keyboard.press('Escape')
  await page.waitForSelector('.district[data-overview=false] .pin.hospital')
  assert.equal(await page.inputValue('#elapsed'),'24')
  console.log('피격 도입부, 피해 흔적 전환, 3D 전경 복귀와 시점 보존 확인')
  await page.click('.map-mode button:first-child')
  assert.equal(await state(),'off')
  assert(!await shown('.wire .bead') && !await shown('.aura'))
  assert(await alarm())
  assert.equal(await source(), 'none')
  assert.match(await flow(), /0 kW.*0%/)
  assert.equal(await page.locator('.feed[data-active=true]').count(), 0)
  await page.click('[data-light=day]')
  assert(await alarm())
  await page.click('[data-light=auto]')
  assert.equal(await page.locator('.pin.hospital b').evaluate(el=>getComputedStyle(el).color),'rgb(194, 45, 34)')
  await page.click('.map-mode button:last-child')
  assert(!await alarm())
  assert.equal(await source(), 'generator')
  await seek(36)
  assert.equal(await source(), 'solar')
  assert.equal(await tag('solar'), '태양광 1,001 kW')
  assert.equal(await tag('ess'), 'ESS 충전 402 kW')
  assert.match(await flow(), /599 kW.*100%/)
  for (const [t, expected, style, label] of [
    [29, 'night', 'neon', '네온'], [30, 'twilight', 'blend', '새벽'],
    [31, 'twilight', 'blend', '새벽'], [32, 'day', 'campus', '캠퍼스'], [36, 'day', 'campus', '캠퍼스'],
    [41, 'day', 'campus', '캠퍼스'], [42, 'twilight', 'blend', '노을'],
    [43, 'twilight', 'blend', '노을'], [44, 'night', 'neon', '네온'],
  ]) {
    await seek(t)
    assert.equal(await light(), expected)
    assert.equal(await skin(), style)
    assert.equal(await page.innerText('.map-style'), label)
    assert.equal(await panel(), base)
  }
  // 슬라이더를 직접 이동하지 않아도 재생 시각이 경계를 넘으면 같은 스타일이 적용된다.
  await seek(41)
  await page.click('.play')
  await page.waitForSelector('.impact-canvas[data-scene=flight]')
  await page.waitForSelector('.district[data-skin=blend]')
  await page.waitForSelector('.district[data-skin=neon]')
  await page.click('.play')
  assert.equal(await district.getAttribute('data-mode'), 'B1')
  await seek(48)
  assert.equal(await state(),'partial')
  assert(!await alarm())
  assert.match(await page.innerText('.deficit'),/67 kW 부족/)
  assert(await shown('.wire .bead'))
  await seek(49)
  assert.equal(await state(),'off')
  assert(await alarm())
  await seek(55)
  assert.equal(await state(),'partial')
  assert.equal(await source(),'solar')
  assert(!await alarm())
  assert(await shown('.wire .bead'))
  await seek(58)
  assert.equal(await state(),'full')
  assert(!await alarm())
  await page.click('[data-light=night]')
  await seek(36)
  assert.equal(await light(), 'night')
  assert.equal(await skin(), 'neon')
  assert.equal(await page.innerText('.sim-clock'), '12:00')
  await page.click('[data-light=day]')
  await seek(24)
  assert.equal(await skin(), 'campus')
  assert.equal(await page.innerText('.sim-clock'), '00:00')
  await page.click('[data-light=auto]')
  assert.equal(await skin(), 'neon')
  await seek(36)
  assert.equal(await skin(), 'campus')
  assert.equal(await light(), 'day')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('[aria-label="가상 피격 장면 다시 보기"]').waitFor({state:'hidden'})
  assert.equal(await page.locator('.impact-canvas').count(),0)
  assert.equal(await page.locator('.wire .bead').first().evaluate(el=>el.getAnimations().length),0)
  console.log('두 지도 스타일, 구역 공급·소등·부분 공급·회복, 밝기 경계 및 동작 줄이기 통과')

  await pick(page,'scenario', 'MAR2026')
  await pick(page,'charge', 'A-B2')
  await seek(44)
  assert.equal(await source(), 'ess')
  assert.equal(await tag('ess'), 'ESS 방전 524 kW')
  assert.equal(await district.getAttribute('data-grid'), 'off')
  assert(!await alarm())
  assert.equal(await page.getAttribute('.feed[data-source=ess]', 'data-reverse'), 'true')
  await seek(45)
  assert.equal(await source(), 'grid')
  assert.equal(await district.getAttribute('data-grid'), 'on')
  assert.equal(await tag('ess'), 'ESS 충전 800 kW')
  assert.equal(await page.getAttribute('.feed[data-source=ess]', 'data-reverse'), 'false')
  assert.match(await flow(), /511 kW.*100%/)
  await pick(page,'scenario', 'CONT168_FULL')
  await seek(24)
  await page.click('.map-mode button:first-child')
  assert.equal(await page.locator('.alarm-wave').evaluate(el => el.getAnimations().length), 0)
  assert(await alarm())
  console.log('센터 경고등, 태양광·발전기·ESS·계통·복전, 충방전 방향과 공급량 분리 통과')
  const before = await camera(page)
  await page.mouse.move(900,445)
  await page.mouse.down()
  await page.mouse.move(1080,475,{steps:12})
  await page.mouse.up()
  await settle(page)
  const moved = await camera(page)
  assert.notDeepEqual(moved.xy,before.xy)
  assert.notEqual(moved.path,before.path)
  await page.mouse.move(920,490)
  await page.mouse.wheel(0,-480)
  await settle(page)
  const zoomed = await camera(page)
  assert(zoomed.zoom>before.zoom)
  await page.mouse.wheel(0,480)
  await settle(page)
  assert((await camera(page)).zoom < zoomed.zoom)
  await page.click('[aria-label="처음 위치로"]')
  await settle(page)
  // 7자리 반올림 후의 -0과 0은 같은 위치다. 두 축을 값으로 비교한다.
  const restored = await camera(page)
  assert(restored.xy.every((v, i) => v === before.xy[i]))
  assert.equal(restored.zoom, before.zoom)
  const box = navigation(before.width,before.height,framing(before.width,before.height,before.covered))
  const home = framing(before.width,before.height,before.covered)
  const limits = zoomLimits(box,home.pitch,home.bearing)
  // 동작 줄이기 상태에서 버튼을 연속으로 눌러도 배율과 부지 정렬이 유지된다.
  for (let i=0;i<4;i++) await page.click('[aria-label="지도 확대"]')
  await settle(page)
  const close = await camera(page)
  assert(Math.abs(close.zoom - limits.maxZoom) < .001)
  const hospital = lngLat(sites.hospital.center)
  assert(close.xy.every((v,i)=>Math.abs(v-hospital[i])<.000001))
  for (let i=0;i<6;i++) await page.click('[aria-label="지도 축소"]')
  await settle(page)
  assert(Math.abs((await camera(page)).zoom - limits.minZoom) < .001)
  await page.click('[aria-label="처음 위치로"]')
  await settle(page)
  console.log('부지 하나 확대, 병원 중심 정렬, 구현 영역 안에서 축소 제한 확인')
  for(let i=0;i<5;i++){
    // 이동한 시설 버튼 위에서 드래그하면 지도로 이벤트가 전달되지 않는다.
    // 매번 캔버스가 실제로 드러난 지점을 찾아 같은 방향으로 드래그한다.
    const start = await page.evaluate(() => {
      for (const y of [354, 410, 482]) {
        for (const x of [490, 542, 602, 654]) {
          if (document.elementFromPoint(x, y)?.matches('.maplibregl-canvas')) return { x, y }
        }
      }
    })
    assert(start, '드래그할 지도 캔버스가 노출되어야 함')
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x+710, start.y+220,{steps:12})
    await page.mouse.up()
    await page.waitForTimeout(200)
  }
  await settle(page)
  const [x,y] = (await camera(page)).xy
  assert(Math.abs(x)<=box.cell.x+1e-6 && Math.abs(y)<=box.cell.y+1e-6)
  assert(Math.abs(x)>=box.cell.x*.97 || Math.abs(y)>=box.cell.y*.97)
  console.log('마우스 이동, 휠 양방향 확대·축소, 원위치 및 3×3 경계 통과')
  await page.click('[aria-label="처음 위치로"]')
  await settle(page)
  for (const width of [851,680,610,560,390,320]) {
    await page.setViewportSize({width,height:780})
    await page.waitForTimeout(300)
    const clear = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect()
      const controls = rect('.map-controls')
      const lamp = rect('.alarm-wave')
      return lamp.bottom < rect('.mix').top && lamp.top >= rect('.pin.energy').bottom - 6 &&
        document.documentElement.scrollWidth <= innerWidth &&
        controls.right < rect('.tools').left && controls.bottom <= rect('.pin.military').top
    })
    assert(clear, width + 'px에서 지도 도구와 첫 시설명 간격')
  }
  await page.close()

  const phone = await open(390,true)
  const buffers = await phone.evaluate(() => {
    const map = document.querySelector('.maplibregl-canvas')
    return [window.devicePixelRatio, map.width / map.clientWidth]
  })
  assert.equal(buffers[0], 2)
  assert.ok(buffers[1] > 0 && buffers[1] <= 1.51, '고밀도 화면의 지도 버퍼 크기')
  // 중심과 배율이 같아도 기울기가 다르면 실제 배선이 화면에서 어긋난다.
  async function checkReturn() {
    const original = await camera(phone)
    const toggle = phone.locator('[aria-label="3D 전경"]')
    await toggle.tap()
    await phone.waitForSelector('.district[data-overview=true]')
    await phone.waitForTimeout(300)
    await toggle.tap()
    await settle(phone)
    const restored = await camera(phone)
    assert.equal(restored.zoom, original.zoom)
    const points = path => path.match(/-?\d+(?:\.\d+)?/g).map(Number)
    const from = points(original.path), to = points(restored.path)
    assert.equal(from.length, to.length)
    assert(from.every((v,i)=>Math.abs(v-to[i])<.5),'전경 복귀 시 배선 좌표 차이는 0.5px 미만')
  }
  await phone.tap('.impact-caption')
  await phone.waitForSelector('.play[aria-label="일시정지"]')
  await phone.waitForFunction(()=>Number(document.querySelector('#elapsed').value)>=1)
  await phone.tap('.jump')
  assert.equal(await phone.inputValue('#elapsed'), '24')
  assert.equal(await phone.getAttribute('.play', 'aria-label'), '재생')
  await settle(phone)
  await checkReturn()
  await phone.tap('[aria-label="입체와 평면 전환"]')
  await settle(phone)
  await phone.tap('[aria-label="지도 확대"]')
  await settle(phone)
  await checkReturn()
  await phone.tap('[aria-label="처음 위치로"]')
  await settle(phone)
  console.log('8배속 중 도입부 재시청과 모바일 3D·확대한 2D 전경 복귀 확인')
  const session = await phone.context().newCDPSession(phone)
  const touch = (type,points) => session.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1})),
  })
  // 모바일 뷰포트의 실제 touch 이벤트로 지도 엔진의 제스처 처리 경로를 통과한다.
  const area = await phone.locator('.map-viewport').boundingBox()
  // 이동 후에는 표식 위치가 달라진다. 두 손가락이 모두 지도 위에서 시작하는 줄을 찾는다.
  async function mapRow(xs) {
    const row = await phone.evaluate(({ xs, area }) => {
      for (const fraction of [.52, .42, .63, .34, .28, .59, .22, .68]) {
        const y = Math.round(area.y + area.height * fraction)
        if (xs.every(x => document.elementFromPoint(x, y)?.matches('.maplibregl-canvas'))) return y
      }
    }, { xs, area })
    assert(row, '지도 위에서 제스처를 시작할 공간이 필요함')
    return row
  }
  const row = await mapRow([175])
  const p0 = await camera(phone)
  await touch('touchStart',[[175,row]])
  for(let i=1;i<=10;i++) await touch('touchMove',[[175+i*8,row+2*i]])
  await touch('touchEnd',[])
  await settle(phone)
  const p1 = await camera(phone)
  assert.notDeepEqual(p1.xy,p0.xy)
  async function pinch(a,b) {
    const y = await mapRow([190-a,190+a])
    const fingers = r => [[190-r,y],[190+r,y]]
    await touch('touchStart',fingers(a))
    for(let i=1;i<=10;i++) await touch('touchMove',fingers(a+(b-a)*i/10))
    await touch('touchEnd',[])
    await settle(phone)
    return (await camera(phone)).zoom
  }
  const larger = await pinch(38,109)
  assert(larger > p1.zoom)
  const smaller = await pinch(109,38)
  assert(smaller < larger)
  const mobile = framing(p0.width,p0.height,0)
  const range = zoomLimits(navigation(p0.width,p0.height,mobile),mobile.pitch,mobile.bearing)
  assert(larger <= range.maxZoom+.001 && smaller >= range.minZoom-.001)
  assert((await pinch(109,38)) >= range.minZoom-.001)
  await phone.tap('[aria-label="처음 위치로"]')
  await settle(phone)
  await phone.tap('.map-mode button:first-child')
  assert(await phone.locator('.alarm').isVisible())
  await phone.tap('.pin.energy')
  assert(await phone.locator('.site-detail.energy').isVisible())
  assert.deepEqual(errors,[])
  console.log('390px 터치 이동, 핀치 인·아웃, 원위치 및 탭 선택 통과')
} finally {
  await browser.close()
}
