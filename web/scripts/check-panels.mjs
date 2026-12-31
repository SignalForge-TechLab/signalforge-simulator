import { waitForMap, waitForLayout, clickWithStalledTransition } from './interaction-ui.mjs'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch({channel:'chrome', args:process.env.SF_CHROME_GPU==='metal'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors = []
try {
  for (const width of [1440,390,320]) {
    const mobile=width<800
    const page=await browser.newPage({viewport:{width,height:width===1440?900:width===320?720:844},
      hasTouch:mobile,offline:true,reducedMotion:width===320?'reduce':'no-preference'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url())})
    page.setDefaultTimeout(6000)
    const click=s=>mobile?page.tap(s):page.click(s)
    const wait=ms=>page.waitForTimeout(ms)
    const seek=t=>page.fill('#elapsed',String(t))
    const snap=async id=>{
      if (!process.env.SCREENSHOT_DIR || width===320) return
      await page.mouse.move(1,114)
      await page.evaluate(()=>window.scrollTo(0,0))
      await wait(350)
      await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,(mobile?'phone-':'')+id+'.png')})
    }
    const toggle=async (name,open,stall=false)=>{
      const btn='.section-toggle[aria-label="'+name+' '+(open?'펼치기':'접기')+'"]'
      const target='#'+(await page.getAttribute(btn,'aria-controls'))
      if (stall) await clickWithStalledTransition(page.locator(btn),target)
      else await click(btn)
      // 접기 직후부터 조작을 막되, 최종 표시 상태는 높이와 투명도 전환이 끝나면 확인한다.
      const body = page.locator(target)
      if (await body.evaluate(el => el.classList.contains('fold-body'))) {
        assert.equal(await body.evaluate(el => el.inert), !open, name+' inert')
        await page.waitForFunction(selector => {
          const el = document.querySelector(selector)
          return el && !el.getAnimations().length
        }, target)
        const actual = await body.evaluate(el => ({
          visibility: getComputedStyle(el).visibility,
          expanded: el.getBoundingClientRect().height > 0,
        }))
        assert.deepEqual(actual, {visibility:open?'visible':'hidden',expanded:open}, name)
      }
      const control='.section-toggle[aria-controls="'+target.slice(1)+'"]'
      assert.equal(await page.getAttribute(control,'aria-expanded'),String(open))
      assert.equal(await body.isVisible(),open,name+' visibility')
      if (name==='전력 흐름' && !open) {
        assert.equal(await body.locator('.mix-cells').isVisible(),false)
        assert.equal(await body.evaluate(el => {
          el.querySelector('.mix-total').focus()
          return el.contains(document.activeElement)
        }),false,'접힌 전력 흐름 내부로 포커스 진입 금지')
      }
      assert(await page.isVisible(control))
    }
    const selected=async()=>page.getAttribute('.season-picker','data-season')
    const openMenu=async()=>{
      await click('.season-picker')
      const menu=page.locator('.season-list')
      // CSS 시간과 프레임 도착은 별개다. 실제 열기 전환과 최종 위치를 모두 검증한다.
      await page.waitForFunction(()=>{
        const el=document.querySelector('.season-list[data-open=true]')
        return el && getComputedStyle(el).opacity==='1' && !el.getAnimations().length
      },null,{timeout:1500,polling:50})
      assert.equal(await menu.evaluate(el=>getComputedStyle(el).transitionDuration.split(',')[0]),width===320?'0s':'0.26s')
      const box=await menu.boundingBox()
      assert(box && box.x>=0 && box.x+box.width<=width,'season popup in viewport')
      assert.equal(await page.locator('.season-list button:visible').count(),3)
      assert.equal(await menu.evaluate(el=>el.scrollWidth-el.clientWidth),0)
      assert.equal(await menu.evaluate(el=>el.getAnimations().length),0)
    }
    await page.goto(pathToFileURL(resolve(process.argv[2]||'dist-offline/SignalForge.html')).href)
    await waitForMap(page)
    await toggle('시작 안내',false)
    assert(await page.isVisible('.begin'))
    await toggle('시작 안내',true)
    await click('.mix-cell[data-source=ess] button')
    await toggle('전력 흐름',false)
    await toggle('전력 흐름',true,width===1440)
    await toggle('전력 흐름',false,width===1440)
    await click('.pin.hospital')
    await click('[aria-label="시설 상세 닫기"]')
    assert.equal(await page.isVisible('.mix-cells'),false)
    await toggle('전력 흐름',true)
    assert.equal(await page.getAttribute('.mix-cell[data-source=ess] button','aria-checked'),'false')
    await click('.mix-cell[data-source=ess] button')
    await click('.begin')
    if(width!==320){ await page.waitForSelector('.impact-caption'); await page.keyboard.press('Escape') }
    await seek(36)
    if (await page.isVisible('[aria-label="피해 흔적"][aria-pressed=true]')) await click('[aria-label="피해 흔적"]')
    await openMenu()
    await click('[data-option=summer]')
    await wait(380)
    await openMenu()
    await snap('seasons')
    await page.keyboard.press('ArrowDown')
    assert.equal(await selected(),'summer')
    await page.keyboard.press('Escape')
    assert.equal(await selected(),'summer')
    assert.equal(await page.getAttribute('.season-picker','aria-expanded'),'false')
    await openMenu()
    await click('.brand')
    assert.equal(await page.getAttribute('.season-picker','aria-expanded'),'false')
    await openMenu()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    assert.equal(await selected(),'winter')
    assert.equal(await page.inputValue('#elapsed'),'36')
    assert.equal(await page.textContent('.solar-fact time'),'2018-12-17')
    await openMenu()
    await click('[data-option=summer]')
    await wait(360)
    await snap('expanded')
    await toggle('A 조건',false)
    assert(await page.isVisible('.B1 .reserves'))
    await snap('one-card')
    await toggle('B 조건',false)
    await toggle('구역 현황',false)
    await toggle('전력 흐름',false)
    await toggle('재생 바',false)
    assert(await page.isVisible('.play'))
    await snap('compact')
    await click('.fold-toggle')
    await waitForLayout(page,true)
    assert.equal(await page.locator('.section-toggle:visible').count(),0)
    await click('.fold-toggle')
    await waitForLayout(page,false)
    assert.equal(await page.locator('.section-toggle[aria-expanded=false]:visible').count(),3)
    assert.equal(await page.inputValue('#elapsed'),'36')
    await click('.play')
    await page.waitForFunction(()=>Number(document.querySelector('#elapsed').value)>36)
    await toggle('재생 바',true)
    await click('.play')
    const elapsed=Number(await page.inputValue('#elapsed'))
    assert(elapsed>36)
    await toggle('전력 흐름',true)
    await toggle('구역 현황',true)
    assert(!await page.isVisible('.A .reserves'))
    await toggle('A 조건',true)
    await toggle('B 조건',true)
    assert.equal(Number(await page.inputValue('#elapsed')),elapsed)
    assert.equal(await selected(),'summer')
    assert.equal(await page.locator('.section-toggle[aria-expanded=true]').count(),5)
    await page.close()
    console.log(width+'px',mobile?'터치':'마우스','설정·구역·조건 A/B·전력·재생 토글, 전체 접기, 재생 유지, 계절 전환·취소·키보드·밖 누르기 확인')
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
