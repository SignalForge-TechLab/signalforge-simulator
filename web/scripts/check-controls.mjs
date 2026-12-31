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
    await page.waitForSelector('.district.ready .pin.hospital')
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
    const position = () => sw('solar').evaluate(button => {
      const dot=button.querySelector('.switch-thumb')
      return (dot.getBoundingClientRect().left-button.getBoundingClientRect().left)/button.clientWidth
    })
    if (mobile) assert(await position()<.2)
    else {
      await page.waitForTimeout(310)
      assert(await position()<.2)
    }
    await disabled('ess')
    assert.equal(await read('generator'),'599 kW')
    await click('generator')
    assert.equal(await page.innerText('.mix-total em'),'· 0%')
    await click('solar')
    assert.equal(await page.innerText('.mix-total em'),'· 100%')
    await page.waitForTimeout(310)
    assert(await position()>.5)
    await page.click('.undo-devices')
    assert(await checked('generator') && await checked('ess'))
    await pick(page,'scenario','MAR2026')
    await pick(page,'charge','B1-B2')
    await seek(44)
    assert(await sw('grid').isEnabled())
    assert.equal(await read('grid'),'0 kW')
    await click('grid')
    await disabled('ess solar')
    await seek(45)
    assert.equal(await read('grid'),'0 kW')
    await click('grid')
    assert.equal(await read('grid'),'511 kW')
    assert(await sw('ess').isEnabled())
    await seek(96)
    await disabled('grid solar generator ess')
    await page.close()
    console.log(mobile?'Chrome 390 터치 · 동작 줄이기':'Chrome 1440 마우스 · 키보드','대표일 6개 시간 경계, 수동 중단·재공급·초기화 및 복전 확인')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
