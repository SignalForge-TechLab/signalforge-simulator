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
    page.setDefaultTimeout(6500)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(/^http/.test(r.url())) errors.push(r.url())})
    const click=selector=>phone?page.tap(selector):page.click(selector)
    const trigger=k=>'[data-picker="'+k+'"]'
    const list=k=>'[data-menu="'+k+'"]'
    const option=(k,v)=>list(k)+' [data-option="'+v+'"]'
    const val=k=>page.getAttribute(trigger(k),'data-value')
    const elapsed=async()=>Number(await page.inputValue('#elapsed'))
    const playing=async()=>await page.getAttribute('.play','aria-label')==='일시정지'
    const seek=t=>page.fill('#elapsed',String(t))
    const open=async k=>{
      await click(trigger(k))
      const popup=page.locator(list(k))
      await page.waitForFunction(selector=>{
        const el=document.querySelector(selector)
        return el?.dataset.open==='true' && !el.getAnimations().length && getComputedStyle(el).opacity==='1'
      },list(k),{timeout:2500})
      assert.equal(await page.locator('.choice-list[data-open=true]').count(),1)
      const state=await popup.evaluate(el=>{
        const box=el.getBoundingClientRect()
        return {
          motion:getComputedStyle(el).transitionDuration.split(',')[0],
          fits:box.x>0 && box.y>0 && box.bottom<=innerHeight && box.right<=innerWidth && ![el,...el.querySelectorAll('button')].some(b=>b.scrollWidth>b.clientWidth+1),
          focused:el.contains(document.activeElement),
          direction:el.dataset.direction, top:box.top, bottom:box.bottom, scroll:el.scrollHeight-el.clientHeight,
        }
      })
      assert(state.fits && state.focused,k+' '+width+' '+JSON.stringify(state))
      assert.equal(state.motion,width===320?'0s':'0.26s')
      const anchor=await page.locator(trigger(k)).boundingBox()
      const clear = state.direction==='up' ? state.bottom < anchor.y : state.top > anchor.y + anchor.height
      assert(clear && state.scroll<=1,k+' '+JSON.stringify({state,anchor}))
      assert.equal(await page.getAttribute(option(k,await val(k)),'aria-pressed'),'true')
    }
    const shot=async name=>{
      if (!process.env.SCREENSHOT_DIR||width===320) return
      await page.mouse.move(4,115)
      await page.waitForTimeout(270)
      await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,(phone?'phone-':'')+name+'.png')})
    }
    await page.goto(pathToFileURL(resolve(process.argv[2]||'dist-offline/SignalForge.html')).href)
    await page.waitForSelector('.district.ready .pin.hospital')
    await open('order')
    assert.equal(await val('order'),'ess')
    await click(option('order','engine'))
    assert.equal(await val('order'),'engine')
    await click('.map-mode button:first-child')
    await open('order')
    assert.equal(await page.locator('.order-list button').count(),1)
    assert.equal(await page.getAttribute(option('order','engine'),'aria-disabled'),'true')
    await page.keyboard.press('Escape')
    await click('.map-mode button:last-child')
    assert.equal(await val('order'),'engine')
    await click('.begin')
    if (width!==320) {await page.waitForSelector('.impact-caption'); await page.keyboard.press('Escape')}
    await seek(36)
    if(await page.isVisible('[aria-label="피해 흔적"][aria-pressed=true]'))await click('[aria-label="피해 흔적"]')
    await open('order')
    assert.equal(await val('order'),'engine')
    await shot('order-generator')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Escape')
    assert.equal(await val('order'),'engine')
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.picker),'order')
    await open('order')
    await click(option('order','ess'))
    assert.equal(await val('order'),'ess')
    await seek(35)
    assert.equal(await val('order'),'engine')
    await seek(36)
    assert.equal(await val('order'),'ess')
    await open('order')
    await shot('order-ess')
    await click('.brand')
    assert.equal(await page.getAttribute(trigger('order'),'aria-expanded'),'false')
    await open('speed')
    assert.equal(await val('speed'),'1')
    assert.equal(await page.locator('.speed-list button').count(),5)
    await shot('speed-base')
    await page.keyboard.press('Home')
    await page.keyboard.press('Enter')
    assert.equal(await val('speed'),'0.5')
    for (const rate of ['2','4','8']) {
      await open('speed')
      await click(option('speed',rate))
      assert.equal(await val('speed'),rate)
      assert.equal(await elapsed(),36)
      assert(!await playing())
    }
    await open('speed')
    await shot('speed-fast')
    await page.keyboard.press('Escape')
    await click('.play')
    await open('speed')
    // 동작 줄이기에서는 8배속 한 틱보다 메뉴가 빨리 열린다. 메뉴가 열린 채로 재생이 계속되는지 직접 확인한다.
    await page.waitForFunction(()=>Number(document.querySelector('#elapsed').value)>36,null,{timeout:2000})
    const beforeChange=await elapsed()
    await click(option('speed','1'))
    assert(await playing())
    assert(await elapsed()>=beforeChange)
    await page.waitForFunction(t=>Number(document.querySelector('#elapsed').value)>t,beforeChange,{timeout:3000})
    await open('order')
    await click(option('order','ess'))
    assert(await playing())
    await open('order')
    await click(option('order','engine'))
    assert(!await playing())
    const applied=await elapsed()
    assert.equal(await val('order'),'engine')
    await seek(applied-1)
    assert.equal(await val('order'),'ess')
    // 8배속에서 메뉴를 연 뒤에도 시간이 흐른다. 클릭 직전 화면의 시각을 직접 읽고
    // 다음 프레임까지 기다려 지연된 시간 갱신이 멈춘 시각을 바꾸지 않는지 확인한다.
    await seek(applied+1)
    await open('speed')
    await click(option('speed','8'))
    await click('.play')
    await open('order')
    await page.waitForFunction(t=>Number(document.querySelector('#elapsed').value)>t,applied+1)
    await page.locator(option('order','ess')).evaluate(button=>{
      button.addEventListener('click',()=>{
        document.body.dataset.selectedHour=document.querySelector('#elapsed').value
      },{capture:true,once:true})
    })
    await click(option('order','ess'))
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const selected=Number(await page.getAttribute('body','data-selected-hour'))
    assert(selected>applied+1)
    assert(!await playing())
    assert.equal(await elapsed(),selected)
    assert.equal(await val('order'),'ess')
    await seek(selected-1)
    assert.equal(await val('order'),'engine')
    await open('speed')
    await click(option('speed','1'))
    await seek(168)
    await open('order')
    assert.equal(await page.getAttribute(option('order','ess'),'aria-disabled'),'true')
    await page.keyboard.press('Escape')
    await click('footer .section-toggle')
    await open('speed')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    assert.equal(await val('speed'),'8')
    assert.equal(await elapsed(),168)
    await page.close()
    console.log(width+'px',phone?'터치':'마우스','선택·취소, 시작 설정 유지, A·종료 잠금, 시점별 우선순위, 8배속 선택 시각·직전 구간, 배속 5종, 재생 유지·일시정지, 접힌 재생 바, 키보드와 메뉴 경계 통과')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
