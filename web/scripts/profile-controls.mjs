// 구역 공급 A ↔ B1 선택을 비교한다. 스크린샷 저장, 자동화 명령의 전송 시간,
// 지도 타일 작업은 제외하고 브라우저에서 들어온 클릭과 UI 갱신 시각을 기록한다.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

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
  await page.goto(pathToFileURL(resolve(process.argv[2] ?? 'dist-offline/SignalForge.html')).href)
  await page.waitForSelector('.impact-caption')
  await page.click('.jump')
  await page.waitForSelector('.impact-canvas[data-scene=embers]')
  await page.waitForTimeout(1000)
  assert.equal(await page.inputValue('#elapsed'), '24')
  await page.evaluate(() => {
    const district = document.querySelector('.district')
    window.samples = []
    document.addEventListener('click', event => {
      const button = event.target.closest('.map-mode button')
      if (!button) return
      const start = event.timeStamp
      const mode = button.textContent === 'B' ? 'B1' : button.textContent
      const off = mode === 'A'
      const observer = new MutationObserver(() => {
        if (district.dataset.mode !== mode || district.dataset.supply !== (off ? 'off' : 'full') ||
          !!district.querySelector('.hub .alarm') !== off) return
        observer.disconnect()
        const domMs = performance.now() - start
        // 다음 rAF 진입은 합성·화면 표시 완료보다 앞설 수 있다. INP와 구분해서 기록한다.
        requestAnimationFrame(() => {
          window.samples.push({ mode, domMs, rafMs: performance.now() - start })
        })
      })
      observer.observe(district, { attributes: true, attributeFilter: ['data-mode','data-supply'] })
    }, true)
  })
  const buttons = page.locator('.map-mode button')
  for (let i = 0; i < 22; i++) {
    await buttons.nth(i % 2).click()
    await page.waitForFunction(n => window.samples.length === n, i+1, { timeout: 3000 })
    await page.waitForTimeout(200)
  }
  const samples = await page.evaluate(() => window.samples.slice(2))
  assert.equal(samples.length, 20)
  assert.equal(samples.filter(x => x.mode === 'A').length, 10)
  assert.deepEqual(errors, [])
  const summarize = key => {
    const sorted = samples.map(row => row[key]).sort((a,b) => a-b)
    return { median: (sorted[9]+sorted[10])/2, p95: sorted[18], max: sorted[19] }
  }
  console.log(JSON.stringify({
    chrome: browser.version(), domMs: summarize('domMs'), rafMs: summarize('rafMs'), samples,
  }, null, 2))
} finally {
  await browser.close()
}
