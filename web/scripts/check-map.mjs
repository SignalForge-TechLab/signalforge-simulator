import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { navigation, framing } from '../src/map/camera.ts'

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader'],
})
const target = process.env.DEMO_URL ?? pathToFileURL(resolve('dist-offline/SignalForge.html')).href
const errors = []
async function open(width, touch) {
  const page = await browser.newPage({ hasTouch: touch, viewport: {width, height: 900} })
  page.setDefaultTimeout(16000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(target)
  await page.waitForSelector('.district.ready .pin.hospital')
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
  assert.equal(await light(), 'night')
  assert.equal(await skin(), 'neon')
  assert.equal(await state(), 'full')
  assert(await shown('.bead'))
  assert((await page.locator('.bead').first().evaluate(el=>el.getAnimations().length))>0)
  await page.click('.map-mode button:first-child')
  assert.equal(await state(),'off')
  assert(!await shown('.bead') && !await shown('.aura'))
  assert.equal(await page.locator('.pin.hospital b').evaluate(el=>getComputedStyle(el).color),'rgb(194, 45, 34)')
  await page.click('.map-mode button:last-child')
  for (const [t, expected, style, label] of [
    [29, 'night', 'neon', '네온'], [30, 'twilight', 'blend', '새벽'],
    [31, 'day', 'campus', '캠퍼스'], [36, 'day', 'campus', '캠퍼스'],
    [41, 'day', 'campus', '캠퍼스'], [42, 'twilight', 'blend', '노을'],
    [43, 'night', 'neon', '네온'], [44, 'night', 'neon', '네온'],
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
  await page.waitForSelector('.district[data-skin=blend]')
  await page.waitForSelector('.district[data-skin=neon]')
  await page.click('.play')
  assert.equal(await district.getAttribute('data-mode'), 'B1')
  await seek(48)
  assert.equal(await state(),'partial')
  await seek(49)
  assert.equal(await state(),'off')
  await seek(58)
  assert.equal(await state(),'full')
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
  assert.equal(await page.locator('.bead').first().evaluate(el=>el.getAnimations().length),0)
  console.log('두 지도 스타일, 구역 공급·소등·부분 공급·회복, 밝기 경계 및 동작 줄이기 통과')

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
  assert.deepEqual((await camera(page)).xy,before.xy)
  const box = navigation(before.width,before.height,framing(before.width,before.height,before.covered))
  for(let i=0;i<5;i++){
    await page.mouse.move(620,390)
    await page.mouse.down()
    await page.mouse.move(1330,610,{steps:12})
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
      return document.documentElement.scrollWidth <= innerWidth &&
        controls.right < rect('.tools').left && controls.bottom <= rect('.pin.military').top
    })
    assert(clear, width + 'px에서 지도 도구와 첫 시설명 간격')
  }
  await page.close()

  const phone = await open(390,true)
  const session = await phone.context().newCDPSession(phone)
  const touch = (type,points) => session.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1})),
  })
  // 모바일 뷰포트의 실제 touch 이벤트로 지도 엔진의 제스처 처리 경로를 통과한다.
  const area = await phone.locator('.map-viewport').boundingBox()
  const row = Math.round(area.y+area.height*.52)
  const p0 = await camera(phone)
  await touch('touchStart',[[175,row]])
  for(let i=1;i<=10;i++) await touch('touchMove',[[175+i*8,row+2*i]])
  await touch('touchEnd',[])
  await settle(phone)
  const p1 = await camera(phone)
  assert.notDeepEqual(p1.xy,p0.xy)
  async function pinch(a,b) {
    const fingers = r => [[190-r,row],[190+r,row]]
    await touch('touchStart',fingers(a))
    for(let i=1;i<=10;i++) await touch('touchMove',fingers(a+(b-a)*i/10))
    await touch('touchEnd',[])
    await settle(phone)
    return (await camera(phone)).zoom
  }
  const larger = await pinch(38,109)
  assert(larger > p1.zoom)
  assert((await pinch(109,38)) < larger)
  await phone.tap('[aria-label="처음 위치로"]')
  await settle(phone)
  await phone.tap('.pin.energy')
  assert(await phone.locator('.site-detail.energy').isVisible())
  assert.deepEqual(errors,[])
  console.log('390px 터치 이동, 핀치 인·아웃, 원위치 및 탭 선택 통과')
} finally {
  await browser.close()
}
