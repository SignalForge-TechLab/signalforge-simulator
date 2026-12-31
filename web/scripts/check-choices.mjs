import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:process.env.SF_CHROME_GPU==='metal'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
try {
for(const width of [1440,390,320]) {
  const phone=width<850
  const page=await browser.newPage({viewport:{width,height:phone?(width===390?844:704):900},hasTouch:phone,offline:true,reducedMotion:width===320?'reduce':'no-preference'})
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^http/.test(r.url())) errors.push(r.url())})
  const wait=ms=>page.waitForTimeout(ms)
  const click=selector=>phone?page.tap(selector):page.click(selector)
  const trigger=kind=>'[data-picker='+kind+']'
  const list=kind=>'[data-menu='+kind+']'
  const option=(kind,key)=>list(kind)+' [data-option="'+key+'"]'
  const val=kind=>page.getAttribute(trigger(kind),'data-value')
  const elapsed=()=>page.inputValue('#elapsed')
  const seek=t=>page.fill('#elapsed',String(t))
  const inspectMenu=async(kind,total)=>{
    await click(trigger(kind))
    await wait(315)
    assert.equal(await page.locator('.choice-list:visible').count(),1, 'single open menu')
    assert.equal(await page.locator(list(kind)+' button:visible').count(),total)
    const picked=await val(kind)
    assert.equal(await page.getAttribute(option(kind,picked),'aria-pressed'),'true')
    const info=await page.locator(list(kind)).evaluate(el=>{
      const box=el.getBoundingClientRect()
      const style=getComputedStyle(el)
      return {direction:el.dataset.direction, motion:style.transitionDuration, inside:box.x>=0&&box.y>=0&&box.bottom<=innerHeight+1&&box.right<=innerWidth+1,
        fits:el.scrollWidth<=el.clientWidth+1&&Array.from(el.querySelectorAll('button')).every(b=>b.scrollWidth<=b.clientWidth+1)}
    })
    assert(info.inside && info.fits,kind+' '+JSON.stringify(info))
    assert.equal(info.direction,kind==='level'?'up':'down')
    assert.equal(info.motion==='0s',width===320)
    if (kind==='level') {
      const zone=await page.locator('.mix').boundingBox()
      const box=await page.locator(list(kind)).boundingBox()
      assert(box.y+box.height<zone.y,'발전 조건과 전력 순서 줄 분리')
    }
    return picked
  }
  const shot=async name=>{
    if (!process.env.SCREENSHOT_DIR||width===320) return
    await page.mouse.move(4,115)
    await wait(230)
    await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,(phone?'phone-':'')+name+'.png')})
  }
  await page.goto(pathToFileURL(resolve(process.argv[2]||'dist-offline/SignalForge.html')).href)
  await page.waitForSelector('.district.ready .pin.hospital')
  assert(await page.isDisabled(trigger('charge')))
  await click('.begin')
  if (width!==320) {await page.waitForSelector('.impact-caption');await page.keyboard.press('Escape')}
  await seek(36)
  if(await page.isVisible('[aria-label="피해 흔적"][aria-pressed=true]'))await click('[aria-label="피해 흔적"]')
  await inspectMenu('scenario',5)
  assert.match(await page.innerText(option('scenario','MAR2026')),/53시간/)
  await shot('outages')
  await click(option('scenario','MAR2026'))
  assert.equal(await elapsed(),'0')
  assert.equal(await val('charge'),'A-B2')
  await seek(36)
  await inspectMenu('charge',3)
  await shot('charging')
  await click(option('charge','B1-B2'))
  assert.equal(await elapsed(),'36')
  assert.deepEqual(await page.locator('.result .mode').allTextContents(),['B1','B2'])
  await inspectMenu('season',3)
  await click(option('season','summer'))
  await wait(380)
  await inspectMenu('level',2)
  assert.match(await page.innerText(option('level','low')),/2019-06-26/)
  assert.match(await page.innerText(option('level','mean')),/6,175/)
  await shot('output')
  await click(option('level','low'))
  assert.equal(await elapsed(),'36')
  assert.equal(await page.innerText('.solar-fact time'),'2019-06-26')
  await inspectMenu('level',2)
  await shot('weak')
  await click('.brand')
  await inspectMenu('season',3)
  assert.match(await page.innerText(option('season','summer')),/2,363/)
  await shot('seasons-low')
  await page.keyboard.press('Escape')
  for (const [key,n] of [['charge',3],['scenario',5],['level',2]]) {
    const before=await inspectMenu(key,n)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Escape')
    assert.equal(await val(key),before)
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.picker),key)
    assert.equal(await elapsed(),'36')
  }
  await inspectMenu('scenario',5)
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  assert.equal(await val('scenario'),'CONT168_FULL')
  assert(await page.isDisabled(trigger('charge')))
  assert.equal(await val('charge'),'A-B1')
  await inspectMenu('scenario',5)
  await click(option('scenario','APR2026'))
  await inspectMenu('charge',3)
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  assert.equal(await val('charge'),'A-B1')
  await inspectMenu('level',2)
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  assert.equal(await val('level'),'mean')
  await seek(10)
  await click('.play')
  for (const [key,n] of [['scenario',5],['charge',3],['level',2],['season',3]]) {
    const picked=await inspectMenu(key,n)
    await click(option(key,picked))
    assert.equal(await page.getAttribute('.play','aria-label'),'일시정지')
  }
  assert(Number(await elapsed())>10)
  await click('.play')
  await page.close()
  console.log(width+'px',phone?'터치':'마우스','메뉴 위치와 펼침 방향, 선택과 취소, 키보드 이동, 충전 잠금, 발전량과 경과 시간, 재선택 중 재생 유지 통과')
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
