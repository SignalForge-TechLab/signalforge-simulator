import { pick } from './choice-ui.mjs'
// 24→88시간의 같은 64개 행을 재생한다. 도입부와 브라우저 시작 비용은 제외한다.
// 메시지 코드는 MapLibre GL JS 5.24.2의 로컬 진단용이다. 제품 코드에는 적용하지 않는다.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const [file = 'dist-offline/SignalForge.html', light = 'auto'] = process.argv.slice(2)
assert.ok(['auto','night'].includes(light))
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: process.env.SF_CHROME_GPU === 'metal' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
})
try {
  const page = await browser.newPage({
    viewport: {width:1512,height:900}, deviceScaleFactor:2, offline:true, reducedMotion:'no-preference',
  })
  const errors=[]
  page.on('pageerror', e=>errors.push(e.message))
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
  await page.addInitScript(()=>{
    const send=Worker.prototype.postMessage
    const draw=CanvasRenderingContext2D.prototype.drawImage
    const counts={LT:0, RT:0, UL:0, copies:0}
    Worker.prototype.postMessage=function(message,...args) {
      const type=message?.type
      if (window.measuring && ['LT','RT','UL'].includes(type)) counts[type]++
      return send.call(this,message,...args)
    }
    CanvasRenderingContext2D.prototype.drawImage=function(source,...args) {
      if (window.measuring && source instanceof HTMLCanvasElement && source.classList.contains('maplibregl-canvas')) counts.copies++
      return draw.call(this,source,...args)
    }
    window.runSample=()=>{
      const input=document.querySelector('#elapsed')
      const district=document.querySelector('.district')
      const frames=[], visited=[Number(input.value)]
      let prev, changedAt=-Infinity, palette=district.dataset.daylight
      const observer=new MutationObserver(()=>{
        if (palette!==district.dataset.daylight) {
          changedAt=performance.now()
          palette=district.dataset.daylight
        }
        const hour=Number(input.value)
        if (hour!==visited.at(-1)) visited.push(hour)
      })
      observer.observe(district,{attributes:true,attributeFilter:['data-daylight']})
      observer.observe(input,{attributes:true,attributeFilter:['value']})
      return new Promise(resolve=>{
        function step(t) {
          if (prev!==undefined) frames.push([t-prev,performance.now()-changedAt<=125])
          prev=t
          if (Number(input.value)<88) return requestAnimationFrame(step)
          window.measuring=false
          observer.disconnect()
          document.querySelector('.play').click()
          resolve({frames,counts,visited})
        }
        window.measuring=true
        document.querySelector('.play').click()
        requestAnimationFrame(step)
      })
    }
  })
  await page.goto(pathToFileURL(resolve(file)).href)
  // 이전판에서 같은 시각·효과·충전 조건을 유지한 채 배선 필터의 비용만 분리한다.
  if (process.env.SF_PROFILE_NO_BLUR === '1') {
    await page.addStyleTag({ content: '.power-lines .pulse, .shine {filter:none!important;}' })
  }
  await page.click('.begin')
  await page.waitForSelector('.impact-caption')
  await page.click('.jump')
  await page.waitForSelector('.impact-canvas[data-scene=embers]')
  if (light === 'night') await page.click('[data-light=day]')
  await page.click('[data-light='+light+']')
  if (await page.locator('[data-picker=speed]').count()) await pick(page,'speed','8')
  else await page.selectOption('.speed select','8')
  await page.waitForTimeout(2400)
  const before=await metrics()
  const {frames,counts,visited}=await page.evaluate(()=>window.runSample())
  const after=await metrics()
  assert.deepEqual(visited,Array.from({length:65},(_,i)=>24+i))
  assert.deepEqual(errors,[])
  const delta=k=>after[k]-before[k]
  const round=n=>Number(n.toFixed(2))
  const seconds=delta('Timestamp')
  function summary(rows) {
    if (!rows.length) return null
    const d=rows.map(([dt])=>dt).sort((a,b)=>a-b)
    return {n:d.length, hz:round(1000*d.length/d.reduce((a,b)=>a+b,0)),
      p95Ms:round(d[Math.ceil(.95*d.length)-1]), maxMs:round(d.at(-1)),
      over40:d.filter(x=>x>40).length}
  }
  console.log(JSON.stringify({chrome:browser.version(), light, noBlur:process.env.SF_PROFILE_NO_BLUR === '1', seconds:round(seconds), steps:visited.length-1,
    all:summary(frames), transition:summary(frames.filter(([,on])=>on)), stable:summary(frames.filter(([,on])=>!on)),
    jsMsPerSec:round(1000*delta('ScriptDuration')/seconds), taskMsPerSec:round(1000*delta('TaskDuration')/seconds),
    layouts:delta('LayoutCount'), counts}))
} finally {await browser.close()}
