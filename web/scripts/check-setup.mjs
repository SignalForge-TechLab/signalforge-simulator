import { waitForMap, waitForLayout } from './interaction-ui.mjs'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:process.env.SF_CHROME_GPU==='metal'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
try{
for(const phone of [false,true]){
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},offline:true,hasTouch:phone})
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(7000)
  const click=selector=>phone?page.tap(selector):page.click(selector)
  const wait=ms=>page.waitForTimeout(ms)
  const sw=k=>'.mix-cell[data-source='+k+'] .feed-switch'
  const checked=async k=>await page.getAttribute(sw(k),'aria-checked')==='true'
  const seek=t=>page.fill('#elapsed',String(t))
  const camera=()=>page.locator('.map-viewport').evaluate(el=>{
    const [lng,lat]=el.dataset.center.split(',').map(Number)
    return {lng,lat,zoom:Number(el.dataset.zoom)}
  })
  const assertCamera=async (expected,label)=>{
    const actual=await camera()
    assert.equal(actual.zoom,expected.zoom,label)
    // 0.0000000과 -0.0000000은 같은 위치다. 지도에 기록된 7자리 정밀도는 유지한다.
    assert(actual.lng===expected.lng && actual.lat===expected.lat, label+' '+JSON.stringify({actual,expected}))
  }
  const snap=async name=>{
    if (!process.env.SCREENSHOT_DIR) return
    await page.evaluate(()=>document.activeElement.blur())
    await page.mouse.move(4,115)
    await wait(420)
    await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,(phone?'phone-':'')+name+'.png'),fullPage:!phone})
  }
  const fold=async()=>{
    await click('.fold-toggle')
    await page.waitForSelector('main[data-folded=true]')
    await waitForLayout(page,true)
    for (const el of ['.mix','aside','footer','.tools','.map-controls','.impact-actions','.theme','.site-detail','.brand'])assert(!await page.isVisible(el),el)
    assert.equal(await page.innerText('.fold-toggle'),'펼치기')
    assert(await page.isVisible('.power-lines'))
    assert.equal(await page.getAttribute('.district','data-overview'),'false')
  }
  const restore=async()=>{
    await click('.fold-toggle')
    await page.waitForSelector('main[data-folded=false]')
    await waitForLayout(page,false)
  }
  await page.goto(pathToFileURL(resolve(process.argv[2]||'dist-offline/SignalForge.html')).href)
  await waitForMap(page)
  assert(await page.isVisible('.begin'))
  assert(!await page.isVisible('.impact-caption'))
  assert(await checked('solar'))
  assert(await page.isEnabled(sw('ess')) && await page.isEnabled(sw('solar')))
  await click(sw('solar'))
  assert(await page.isEnabled(sw('ess')))
  await click(sw('ess'))
  await click(sw('solar'))
  assert(!await checked('ess'))
  assert.equal(await page.innerText('.mix-cell[data-source=solar] strong'),'0 kW')
  assert.match(await page.getAttribute('.order-open','aria-label'),/ESS OFF/)
  if (!phone) assert.match(await page.innerText('.order-open'),/ESS OFF/)
  await snap('setup')
  await fold()
  await restore()
  assert(!await checked('ess'))
  await click('.begin')
  await page.waitForSelector('.impact-caption')
  await page.keyboard.press('Escape')
  await page.locator('.impact-caption').waitFor({state:'hidden'})
  assert(await page.isDisabled(sw('ess')) && await page.isDisabled(sw('solar')))
  assert.equal(await page.inputValue('#elapsed'),'0')
  assert.equal(await page.innerText('.mix-cell[data-source=ess] strong'),'0 kW')
  await click('[aria-label="피해 흔적"]')
  await seek(12)
  assert(await page.isEnabled(sw('ess')))
  assert(!await checked('ess') && await checked('solar'))
  assert.equal(await page.innerText('.mix-cell[data-source=solar] strong'),'599 kW')
  assert.equal(await page.innerText('.mix-cell[data-source=ess] strong'),'0 kW')
  assert.match(await page.getAttribute('.order-open','aria-label'),/ESS OFF/)
  if (!phone) assert.match(await page.innerText('.order-open'),/ESS OFF/)
  await snap('sun-only')
  await seek(0)
  assert(await page.isDisabled(sw('ess')) && await page.isDisabled(sw('solar')))
  await seek(12)
  const initial=await camera()
  await click('[aria-label="지도 확대"]')
  await waitForLayout(page,false)
  const before=await camera()
  assert(before.zoom > initial.zoom, '확대가 실제로 반영돼야 한다')
  await fold()
  await snap('folded')
  await restore()
  await assertCamera(before,'확대 시점 복원')
  // 확대와 접기를 같은 프레임에 요청해 느린 GPU에서 중간 배율이 저장되는 경우를 재현한다.
  await click('[aria-label="처음 위치로"]')
  await waitForLayout(page,false)
  await assertCamera(initial,'처음 위치로 이동')
  await page.evaluate(()=>{
    document.querySelector('[aria-label="지도 확대"]').click()
    document.querySelector('.fold-toggle').click()
  })
  await waitForLayout(page,true)
  await restore()
  await assertCamera(before,'확대 도중 접어도 최종 중심과 배율 복원')
  assert(!await checked('ess'))
  assert.equal(await page.inputValue('#elapsed'),'12')
  await click('.play')
  await fold()
  await page.waitForFunction(()=>Number(document.querySelector('#elapsed').value)>12)
  await restore()
  assert.equal(await page.getAttribute('.play','aria-label'),'일시정지')
  assert(+await page.inputValue('#elapsed')>12)
  await click('.play')
  assert(!await checked('ess'))
  await seek(12)
  await click(sw('ess'))
  assert(await checked('ess'))
  await seek(11)
  assert(!await checked('ess'))
  await page.click('.about')
  await page.click('.reset-demo')
  await page.waitForSelector('.begin')
  await waitForMap(page)
  assert(await checked('ess'))
  console.log(phone?'390px 터치':'1440px 마우스','시작 대기 · 자정 태양광 ON/ESS OFF · 낮 실제 발전 · 되감기 · 확대 직후·완료 후 시점 복원 및 재생, 초기 설정 유지 통과')
  await page.close()
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
