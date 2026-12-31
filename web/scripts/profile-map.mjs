import { pick } from './choice-ui.mjs'
// 시연용 HTML 두 버전을 같은 브라우저에서 비교한다. 수치는 기기와 전원 상태에 따라
// 달라지므로 일반 테스트의 성공 기준으로 삼지 않는다. 프로젝트 밖으로 전송하는 값은 없다.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const file = process.argv[2] ?? 'dist-offline/SignalForge.html'
const rate = Number(process.env.SF_PROFILE_CPU ?? 1)
if (!Number.isFinite(rate) || rate < 1) throw Error('SF_PROFILE_CPU에는 1 이상의 배수를 지정하세요.')
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: process.env.SF_CHROME_GPU === 'metal' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
})

try {
  const page = await browser.newPage({
    viewport: { width: 1512, height: 900 }, deviceScaleFactor: 2,
    offline: true, reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', err => errors.push(err))
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  async function read() {
    const { metrics } = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map(m => [m.name, m.value]))
  }
  const results = {}
  async function sample(name, action) {
    // 구간마다 시계를 새로 시작해 페이지 로드나 직전 구간의 간격이 섞이지 않도록 한다.
    await page.evaluate(() => {
      let last
      window.intervals = []
      function frame(now) {
        if (last !== undefined) window.intervals.push(now - last)
        last = now
        window.profileFrame = requestAnimationFrame(frame)
      }
      window.profileFrame = requestAnimationFrame(frame)
    })
    const start = await read()
    await action()
    const end = await read()
    const intervals = await page.evaluate(() => {
      cancelAnimationFrame(window.profileFrame)
      return window.intervals
    })
    if (!intervals.length) throw Error(name + ' 구간에서 화면 갱신을 측정하지 못했습니다.')
    const delta = key => end[key] - start[key]
    const seconds = delta('Timestamp')
    const round = n => Number(n.toFixed(2))
    intervals.sort((a,b) => a-b)
    results[name] = {
      seconds: round(seconds),
      jsMsPerSec: round(1000 * delta('ScriptDuration') / seconds),
      taskMsPerSec: round(1000 * delta('TaskDuration') / seconds),
      layouts: delta('LayoutCount'),
      rafHz: round(1000 * intervals.length / intervals.reduce((a,b) => a+b, 0)),
      p95Ms: round(intervals[Math.ceil(.95 * intervals.length) - 1]),
      maxMs: round(intervals.at(-1)),
      over50Ms: intervals.filter(n => n > 50).length,
    }
  }

  await page.goto(pathToFileURL(resolve(file)).href)
  await page.waitForSelector('.impact-caption')
  if (rate !== 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate })
  await sample('intro', () => page.waitForSelector('.impact-caption', { state: 'hidden' }))
  // 자동 재생이 추가되기 전과 후 모두 24시간의 정지 상태에서 측정한다.
  await page.click('.jump')
  await page.waitForSelector('.impact-canvas[data-scene=embers]')
  await page.waitForTimeout(500)
  await sample('idle', () => page.waitForTimeout(3500))
  if (await page.locator('[data-picker=speed]').count()) await pick(page,'speed','8')
  else await page.selectOption('.speed select','8')
  await page.click('.play')
  await sample('play8', () => page.waitForTimeout(8000))
  await page.click('.play')
  await page.click('[aria-label="3D 전경"]')
  await page.waitForTimeout(650)
  await sample('pan', async () => {
    await page.mouse.move(600,420)
    await page.mouse.down()
    for (let i=0; i<150; i++) {
      await page.mouse.move(600+190*Math.sin(i/17), 420+100*Math.sin(i/22))
      await page.waitForTimeout(12)
    }
    await page.mouse.up()
  })
  if (errors.length) throw errors[0]
  console.log(JSON.stringify({ chrome: browser.version(), rate, results }, null, 2))
} finally {
  await browser.close()
}
