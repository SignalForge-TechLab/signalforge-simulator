import { waitForMap, clickWithStalledTransition } from './interaction-ui.mjs'
import { selectSeason, pick } from './choice-ui.mjs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { profiles } from '../src/simulation/solarProfiles.ts'

const browser = await chromium.launch({channel:'chrome',args:process.env.SF_CHROME_GPU==='metal'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const file=pathToFileURL(resolve(process.argv[2] || 'dist-offline/SignalForge.html')).href
const demo = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))
const demand = demo.cases.CONT168_FULL.timeline[36].demand_kw
const errors=[]
try {
  for(const mobile of [false,true]) {
    const page=await browser.newPage({viewport:mobile ? {width:390,height:844} : {width:1440,height:900},
      offline:true,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'})
    page.setDefaultTimeout(8000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{ if(/^https?:/.test(req.url()))errors.push(req.url()) })
    await page.goto(file)
    await waitForMap(page)
    await page.click('.begin')
    await page.keyboard.press('Escape')
    const seek=t=>page.locator('#elapsed').fill(String(t))
    const sw=k=>page.locator('.mix-cell[data-source='+k+'] [role=switch]')
    const click=async key=>mobile?sw(key).tap():sw(key).click()
    const read=async k=>page.innerText('.mix-cell[data-source='+k+'] strong')
    const disabled=async (keys)=>{for (const k of keys.split(' '))assert(await sw(k).isDisabled(),k+' should be locked')}
    const checked=async(k)=>await sw(k).getAttribute('aria-checked')==='true'
    for(const p of Object.values(profiles)){
      await selectSeason(page,p.season)
      await pick(page,'level',p.level)
      assert.equal(await page.textContent('.solar-fact time'),p.date)
      const start=p.kw.findIndex(n=>n>0), end=p.kw.findLastIndex(n=>n>0)+1
      await seek(start-1)
      await disabled('solar grid ess')
      assert(!await checked('solar'))
      await seek(start)
      assert(await sw('solar').isEnabled() && await checked('solar') && await sw('ess').isEnabled())
      await seek(end)
      await disabled('solar grid ess')
      await seek(36)
      assert.equal((await read('solar')).split(' ')[0], String(Math.round(Math.min(p.kw[12],demand))))
    }
    await selectSeason(page,'summer')
    await pick(page,'level','mean')
    await seek(12)
    await page.click('.map-mode button:first-child')
    await disabled('ess solar grid')
    await page.click('.map-mode button:last-child')
    if(!mobile){
      await sw('ess').focus()
      await page.keyboard.press('Space')
    }else await click('ess')
    assert(!await checked('ess'))
    await click('solar')
    // 손잡이가 멈춘 뒤 실제 화면 좌표를 확인한다. 늦게 도착한 프레임을 OFF로 오판하지 않는다.
    async function assertSwitch(key, on) {
      const button = sw(key)
      await page.waitForFunction(source => {
        const thumb = document.querySelector('.mix-cell[data-source=' + source + '] .switch-thumb')
        return thumb && !thumb.getAnimations().length
      }, key)
      const state = await button.evaluate(el => {
        const track = el.getBoundingClientRect()
        const thumb = el.querySelector('.switch-thumb')
        const rect = thumb.getBoundingClientRect()
        return {
          checked: el.getAttribute('aria-checked'), word: el.querySelector('.switch-word').textContent,
          left: rect.left - track.left, right: track.right - rect.right,
          duration: getComputedStyle(thumb).transitionDuration,
        }
      })
      assert.equal(state.checked, String(on), key)
      assert.equal(state.word, on ? 'ON' : 'OFF', key)
      assert.equal(state.duration, mobile ? '0s' : '0.23s')
      // 양쪽 끝 여백은 3 CSS px이다. 부분 이동이나 방향이 뒤집힌 상태도 검출한다.
      assert(Math.abs((on ? state.right : state.left) - 3) < 1, key + ' ' + JSON.stringify(state))
    }
    await assertSwitch('ess',false)
    await assertSwitch('solar',false)
    assert.equal(await read('solar'),'0 kW')
    await disabled('ess')
    assert.equal(await read('generator'),'599 kW')
    await click('generator')
    assert.equal(await page.innerText('.mix-total em'),'· 0%')
    await click('solar')
    assert.equal(await page.innerText('.mix-total em'),'· 100%')
    await assertSwitch('solar',true)
    assert.equal(await read('solar'),'599 kW')
    if (!mobile) {
      for (const on of [false,true]) {
        await clickWithStalledTransition(sw('solar'), '.mix-cell[data-source=solar] .switch-thumb')
        await assertSwitch('solar',on)
        assert.equal(await read('solar'),on ? '599 kW' : '0 kW')
      }
    }
    // 연속 클릭 시 중간 전환을 취소해도 최종 선택이 손잡이와 실제 출력에 함께 반영돼야 한다.
    for (const on of [false,true]) {
      await sw('solar').evaluate(async button => {
        for (let i=0; i<3; i++) {
          button.click()
          await Promise.resolve()
          const slide = button.querySelector('.switch-thumb').getAnimations()[0]
          if (slide) slide.currentTime = 70
        }
      })
      await assertSwitch('solar',on)
      assert.equal(await read('solar'),on ? '599 kW' : '0 kW')
    }
    await page.click('.undo-devices')
    assert(await checked('generator') && await checked('ess'))
    await assertSwitch('generator',true)
    await assertSwitch('ess',true)
    await pick(page,'scenario','MAR2026')
    await pick(page,'charge','B1-B2')
    await seek(44)
    assert(await sw('grid').isEnabled())
    assert.equal(await read('grid'),'0 kW')
    await click('grid')
    await assertSwitch('grid',false)
    await disabled('ess solar')
    await seek(45)
    assert.equal(await read('grid'),'0 kW')
    await click('grid')
    await assertSwitch('grid',true)
    assert.equal(await read('grid'),'511 kW')
    assert(await sw('ess').isEnabled())
    await seek(96)
    await disabled('grid solar generator ess')
    await page.close()
    console.log(mobile?'Chrome 390 터치 · 동작 줄이기':'Chrome 1440 마우스 · 키보드','대표일 6개 시간 경계, 손잡이 양방향·연속 전환, 수동 중단·재공급·초기화 및 복전 확인')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
