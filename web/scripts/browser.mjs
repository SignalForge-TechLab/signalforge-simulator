import { selectSeason, pick } from './choice-ui.mjs'
// 실제 Chrome에서 사용자의 조작을 재현한다. 기본 대상은 file:// 단일 파일이다.
import { chromium } from 'playwright-core'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const target = process.env.DEMO_URL ?? pathToFileURL(resolve('dist-offline/SignalForge.html')).href
const offline = target.startsWith('file:')
const { cases, ess_capacity_kwh } = JSON.parse(await readFile('public/data/comparison.v2.json', 'utf8'))
const format = n => n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const captures = process.env.SCREENSHOT_DIR
if (captures) await mkdir(captures, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  // Mac에서 실제 GPU로 모션을 확인할 때만 지정한다. 기본 검사는 기존 소프트웨어 렌더러를 사용한다.
  args: process.env.SF_CHROME_GPU === 'metal'
    ? ['--enable-gpu', '--use-angle=metal']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})

try {
  const context = await browser.newContext({ offline, reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } })
  const errors = []
  context.on('request', req => {
    if (offline && /^https?:/.test(req.url())) errors.push('외부 연결 ' + req.url().slice(0, 120))
  })
  context.on('page', p => p.on('pageerror', e => errors.push(e.message.slice(0, 150))))
  context.setDefaultTimeout(12000)
  const page = await context.newPage()
  const seek = t => page.locator('#elapsed').fill(String(t))
  const time = async () => Number(await page.inputValue('#elapsed'))
  const setCase = id => pick(page,'scenario', id)
  const shot = async name => {
    if (!captures) return
    await page.waitForTimeout(500)
    await page.screenshot({ path: resolve(captures, name + '.png'), fullPage: true })
  }
  await page.goto(target)
  await page.waitForSelector('.district.ready')
  await page.waitForSelector('.pin.hospital')
  assert.equal(await page.locator('.impact-caption').count(), 0)
  await page.click('.begin')
  assert.equal(await time(), 0)
  assert.deepEqual(await page.locator('.result .status').allTextContents(), ['정상 공급', '정상 공급'])
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  assert.equal(await page.innerText('.mix-total em'), '· 100%')
  // 수동 시간 이동은 첫 장면을 끝내고 그 시각에서 멈춘다.
  await page.click('.jump')
  assert.equal(await time(), 24)
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  assert.equal(await page.locator('.impact-caption').count(), 0)
  await page.click('.map-mode button:first-child')
  assert.equal(await page.innerText('.mix-total em'), '· 0%')
  await page.click('.map-mode button:last-child')
  await shot('auto-midnight')
  const canvas = await page.locator('.maplibregl-canvas').elementHandle()
  await page.click('[aria-label="입체와 평면 전환"]')
  await page.waitForFunction(() => document.querySelector('[aria-label="입체와 평면 전환"]').innerText === '3D')
  await page.click('[data-light=day]')
  await shot('day')
  assert.ok(await canvas.evaluate(node => node === document.querySelector('.maplibregl-canvas')))
  assert.equal(await time(), 24)
  await page.click('[data-light=auto]')
  await page.click('[aria-label="처음 위치로"]')
  await page.waitForFunction(() => document.querySelector('[aria-label="입체와 평면 전환"]').innerText === '2D')
  assert.equal(await page.locator('.gain, .B1 .shortage').count(), 0)
  assert.equal(await page.locator('.A .shortage').count(), 1)
  await seek(23)
  assert.equal(await page.locator('.shortage').count(), 0)
  await seek(36)
  assert.match(await page.innerText('.mix-cell[data-source=solar] strong'), /599 kW/)
  assert.match(await page.innerText('.mix-cell[data-source=ess] strong'), /402 kW/)
  await seek(47)
  assert.equal(await page.locator('.B1 .shortage').count(), 0)
  await seek(49)
  assert.equal(await page.innerText('.B1 .status'), '공급 중단')
  await page.click('.B1 .shortage')
  assert.equal(await time(), 48)
  assert.equal(await page.innerText('.B1 .status'), '부분 공급')
  await seek(58)
  assert.equal(await page.innerText('.B1 .status'), '정상 공급')
  assert.equal(await page.innerText('.B1 .fuel strong'), '0 L')
  assert.equal(await page.locator('.B1 .missing').count(),0)
  assert.equal(await page.locator('.B1 .shortage').count(),1)
  await page.click('[aria-label="종료 시점"]')
  await page.click('.gain')
  assert.match(await page.innerText('.summary'), /48\.86시간/)
  assert.match(await page.innerText('.solar-note'), /대표일.*매일 반복/)
  assert.doesNotMatch(await page.innerText('.solar-note'), /73\.2%/)
  await page.keyboard.press('Escape')
  console.log('첫 부족과 공급 회복, 기간 결과 확인')

  // 5개 정전 일정 × 허용되는 B 충전 방식의 8가지 조합을 5개 시점에서 화면을 JSON 원래 행과 독립적으로 대조한다.
  let count = 0
  for (const [id, data] of Object.entries(cases)) {
    await setCase(id)
    if (count > 0) {
      assert.equal(await time(), 0)
      assert.deepEqual(await page.locator('.result .mode').allTextContents(),
        ['A', 'B'])
    }
    const charge = page.locator('.pairs')
    const continuous = data.hours === data.outage_hours
    assert.equal(await charge.isDisabled(), continuous)
    assert.equal(await charge.getAttribute('data-value'), continuous ? 'A-B1' : 'A-B2')
    assert.equal(await page.locator('.charge-list [data-option]').count(), continuous ? 1 : 3)
    assert.deepEqual(await page.locator('.result .equipment').allTextContents(),
      ['정전 + 예비 발전기', '정전 + 예비 발전기 + 태양광 + ESS'])
    for (const source of continuous ? ['B1'] : ['B1','B2']) {
      const pair = ['A',source]
      const before = await time()
      if (!continuous) await pick(page,'charge','A-' + source)
      assert.equal(await time(), before)
      for (const t of [0, 24, data.hours / 2, data.hours - 1, data.hours]) {
        await seek(t)
        const index = Math.min(t, data.hours - 1)
        const actual = await page.locator('.result').evaluateAll(items => items.map(el => [
          el.querySelector('.mode').textContent, el.querySelector('.fuel strong').textContent, el.querySelector('.fuel strong').title,
          el.querySelector('.missing dd')?.title ?? null, el.querySelector('.status').textContent,
          el.querySelector('.storage strong').title, el.querySelector('.meter-title span').textContent,
        ]))
        assert.deepEqual(actual, pair.map(mode => {
          const series = data.conditions[mode].series
          const flow = series[index]
          const missing = flow.unserved_kwh > 1e-6
          const supplied = data.timeline[index].demand_kw - flow.unserved_kwh
          const stock = t ? series[t - 1].fuel_left_l : data.initial_fuel_l
          const soc = t ? series[t - 1].soc_kwh : data.conditions[mode].initial_soc_kwh
          return [mode === 'A' ? 'A' : 'B', Math.round(stock).toLocaleString('ko-KR') + ' L', format(stock) + ' L', missing ? format(flow.unserved_kwh) + ' kWh' : null,
            missing ? supplied > 1e-6 ? '부분 공급' : '공급 중단' : '정상 공급',
            mode === 'A' ? 'ESS 미사용' : format(soc) + ' kWh / ' + ess_capacity_kwh + ' kWh',
            Math.round(100 * stock / data.initial_fuel_l) + '%']
        }), id + ' ' + pair.join('/') + ' ' + t)
        assert.equal(await page.innerText('.interval b'), index + '~' + (index + 1) + '시간')
        count++
      }
    }
  }
  assert.equal(count, 40)
  console.log('화면 40개 상태 · 운전 조건별 80건 일치')
  await setCase('CONT168_FIRST72')
  assert.equal(await page.locator('.gain').count(), 0)
  await seek(71)
  await pick(page,'speed','8')
  await page.click('.play')
  await page.waitForSelector('[aria-label="처음부터 다시 재생"]')
  assert.equal(await time(), 72)
  assert.match(await page.innerText('.gain'), /5,581 L/)
  assert.equal(await page.locator('.result dd').filter({hasText:'종료까지 유지'}).count(), 2)
  await page.click('.play')
  await page.waitForFunction(() => +document.querySelector('#elapsed').value >= 1)
  await page.click('.about')
  const assumption = await page.innerText('dialog[aria-labelledby="info-title"]')
  assert.match(assumption, /전남 영암.*2017년 8월 9일.*시간별 출력을 매일 반복/)
  const paused = await time()
  await page.waitForTimeout(350)
  assert.equal(await time(), paused)
  assert.ok(paused < 72)
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.activeElement.blur())
  await page.keyboard.press('Space')
  await page.waitForSelector('.play[aria-label="일시정지"]')
  await setCase('MAR2026')
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  assert.equal(await page.locator('.gain').count(), 0)
  await seek(96)
  assert.match(await page.innerText('.gain'), /정전 중 공급률 차이/)
  await seek(0)
  await page.click('.play')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForSelector('.play[aria-label="재생"]')
  await seek(0)
  await pick(page,'charge', 'A-B2')
  await page.selectOption('.strip-switch select','single')
  assert.equal(await page.locator('.periods').isVisible(),false)
  for(const type of ['fuel','soc','unserved','charging']) {
    await page.selectOption('.strip select',type)
    await page.fill('.strip input','44')
    assert.equal(await time(),44)
    assert.equal(await page.locator('.strip-dot').count(),['soc','charging'].includes(type) ? 1 : 2)
    assert.equal(await page.locator('.strip-outage').count(),4)
    assert.equal(await page.innerText('.interval b'),'44~45시간')
  }
  await page.locator('.strip input').click()
  assert.equal(await time(),48)
  // 0.5배에서 시각이 바뀌기 전에도 진행 방향과 그래프 위치가 같은지 확인한다.
  const head = () => page.evaluate(() => {
    const rect = s=>document.querySelector(s).getBoundingClientRect()
    return { x:rect('.rail b').left, line:rect('.strip-time').left,
      percent:(rect('.rail b').left-rect('.rail').left)/rect('.rail').width }
  })
  await pick(page,'speed','0.5')
  await page.click('.play')
  await page.waitForFunction(()=>Number(document.querySelector('.slider').style.getPropertyValue('--fraction'))>.12)
  const moving=await head()
  assert(moving.percent>.5 && moving.percent<.5+1/96)
  assert(Math.abs(moving.line-moving.x)<.1)
  await page.click('.play')
  const stopped=await head()
  await page.waitForTimeout(150)
  assert.deepEqual(await head(),stopped)
  await seek(0)
  assert.equal((await head()).percent,0)
  await seek(96)
  assert(Math.abs((await head()).percent-1)<.00001)
  await pick(page,'speed','8')
  console.log('부분 진행률, 작은 그래프, 일시정지, 양 끝점 정렬 통과')
  await page.selectOption('.strip-switch select','dual')
  await pick(page,'charge', 'B1-B2')
  assert.deepEqual(await page.locator('.result .mode').allTextContents(),['B1','B2'])
  assert.match(await page.innerText('.gain'), /2,002 L/)
  assert.equal(await page.locator('.grid-total').count(),1)
  assert.equal(await page.locator('.demand-band .strip-played path').count(),6)
  await page.fill('.demand-band input','45')
  assert.equal(await time(),45)
  assert.equal(await page.locator('.grid-total,.gain,.result dl').count(),0)
  assert.match(await page.innerText('.band-key'),/511 kW/)
  assert.match(await page.innerText('.mix-cell[data-source=grid] strong'), /511 kW/)
  assert.match(await page.innerText('.mix-cell[data-source=ess] strong'), /800 kW/)
  for(const mode of ['B1','B2']) {
    await page.click('.map-mode button:'+(mode==='B1' ? 'first' : 'last')+'-child')
    assert.equal(await page.getAttribute('.district','data-mode'),mode)
    assert.equal(await page.getAttribute('.demand-band','data-mode'),mode)
    assert(await page.locator('.strip-time').evaluateAll(nodes => nodes.length===2 &&
      nodes.every(n=>Math.abs(n.getBoundingClientRect().left-document.querySelector('.rail b').getBoundingClientRect().left)<.1)))
  }
  await selectSeason(page,'winter')
  assert.equal(await page.getAttribute('.district','data-season'),'winter')
  assert.equal(await time(),45)
  await selectSeason(page,'annual')
  await pick(page,'charge', 'A-B2')
  await page.selectOption('.strip-switch select','none')
  await seek(0)
  await page.click('.next-grid')
  const first = cases.MAR2026.timeline.find(row => row.grid_on !== cases.MAR2026.timeline[0].grid_on)
  assert.equal(await time(), first.hour)
  await page.click('.jump')
  await page.click('[data-light=day]')
  await page.click('[data-light=night]')
  assert.equal(await time(), 24)
  assert.equal(await page.innerText('.badge'), '외부망 복전')
  await shot('night')
  await page.click('.mix-total')
  assert.match(await page.innerText('.site-detail'), /800\.00/)
  await shot('energy')
  await page.click('[aria-label="시설 상세 닫기"]')
  await seek(96)
  await page.click('.gain')
  assert.match(await page.innerText('.summary'), /10,972\.04/)
  assert.match(await page.innerText('.summary'), /1,600\.00/)
  assert.match(await page.innerText('.summary'), /1,599\.12/)
  assert.doesNotMatch(await page.innerText('.solar-note'), /73\.2%/)
  await page.keyboard.press('Escape')
  await pick(page,'charge', 'A-B1')
  await page.click('.gain')
  assert.match(await page.innerText('.solar-note'), /별도 실험.*하위 10%.*나흘.*B.*100%에서 73\.2%/)
  await shot('solar')
  await page.keyboard.press('Escape')
  await pick(page,'charge', 'A-B2')
  await seek(24)
  console.log('재생, 종료, 복전, 외부 충전, ESS와 태양광 가정 검증')
  for (const site of ['military', 'hospital', 'high_school']) {
    await page.click('.pin.' + site)
    assert.equal(await page.locator('.profile button').count(), 24)
    await page.locator('.profile button').nth(11).click()
    assert.equal(await time(), 35)
    const kw = cases.MAR2026.timeline[35].facilities_kw[site]
    assert.equal(await page.innerText('.current-value strong'), kw.toFixed(2) + ' kW')
    if (site === 'hospital') await shot('hospital')
    await page.click('[aria-label="시설 상세 닫기"]')
  }
  await page.click('.jump')
  await page.click('.trend-open')
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  await page.locator('.metric-buttons button').nth(3).click()
  assert.match(await page.innerText('.trend-values'), /800.00/)
  await page.locator('.plot input').fill('96')
  assert.match(await page.innerText('.plot-heading'), /95~96h/)
  assert.match(await page.innerText('.trend-values'), /800.00/)
  await page.locator('.metric-buttons button').nth(1).click()
  assert.match(await page.innerText('.trend-values'), /1,599.12/)
  await page.locator('.plot input').fill('34')
  await shot('trends-night')
  await page.keyboard.press('Escape')
  assert.equal(await time(), 34)
  await seek(96)
  for (const [width, height] of [[1280, 720], [1024, 768], [851, 720], [768, 1024], [390, 844], [320, 700]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(150)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.equal(overflow, 0, width + 'px 페이지 가로 넘침')
    const fits = await page.evaluate(() => {
      const card = document.querySelector('.mix-cells').getBoundingClientRect()
      const heading = document.querySelector('.mix-heading').getBoundingClientRect()
      return heading.bottom <= card.top &&
        Array.from(document.querySelectorAll('.mix, .mix-cell, .mix-total')).every(el => el.scrollWidth <= el.clientWidth + 1)
    })
    if (width<=850) assert.equal(await page.locator('.strip-switch').isVisible(),false)
    assert(fits, width + 'px 시설 전력 흐름의 제목과 값 겹침')
    for (const selector of ['.play', '.jump', '.theme', '.pairs', '.gain', '.mix', '.trend-open']) {
      const rect = await page.locator(selector).boundingBox()
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width + 1, width + 'px ' + selector)
    }
    if (width === 390) {
      await page.click('.gain')
      await page.locator('.solar-note').scrollIntoViewIfNeeded()
      assert.ok(await page.locator('.summary').evaluate(el => el.scrollWidth <= el.clientWidth))
      await page.keyboard.press('Escape')
      await page.locator('.play').focus()
      await page.locator('.play').blur()
      await shot('mobile')
    }
    await page.click('.trend-open')
    assert.ok(await page.locator('.trends').evaluate(el => el.scrollWidth <= el.clientWidth), width + 'px 그래프 넘침')
    if (width === 390) await shot('trends-mobile')
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.click('.about')
  await page.click('.reset-demo')
  await page.waitForSelector('.district.ready')
  await page.click('.begin')
  assert.equal(await page.getAttribute('.scenario','data-value'), 'CONT168_FULL')
  assert.equal(await page.getAttribute('[data-picker=speed]','data-value'), '1')
  assert.equal(await page.getAttribute('[data-light=auto]', 'aria-pressed'), 'true')
  assert.equal(await time(), 0)
  await page.waitForSelector('.impact-caption')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.impact-canvas[data-scene=embers]')
  assert.equal(await page.getAttribute('.play', 'aria-label'), '재생')
  await page.click('[data-light=day]')
  await page.click('.trend-open')
  await shot('trends')
  await page.locator('.plot input').click()
  assert.equal(await time(), 84)
  await page.locator('.plot input').fill('24')
  await page.locator('.metric-buttons button').nth(1).click()
  assert.match(await page.innerText('.trend-values'), /미사용/)
  await page.locator('.metric-buttons button').nth(2).click()
  assert.match(await page.innerText('.trend-values'), /487.27/)
  await page.locator('.metric-buttons button').nth(3).click()
  assert.match(await page.innerText('.plot-note'), /두 조건 모두/)
  await page.keyboard.press('Escape')
  console.log('시설 3개, 상세 지표 4개와 화면 너비 6개 검증')
  // 첫 화면 복원 시에도 시스템의 동작 줄이기 설정을 존중한다.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.click('.about')
  await page.click('.reset-demo')
  await page.waitForSelector('.district.ready')
  await page.click('.begin')
  await page.waitForSelector('.district.ready .impact-actions')
  assert.equal(await page.locator('.impact-canvas').count(), 0)
  assert.equal(await time(), 0)
  assert.equal(await page.getAttribute('.play', 'aria-label'), '일시정지')
  await page.waitForFunction(() => +document.querySelector('#elapsed').value >= 1)
  await page.close()
  console.log('첫 화면 복원, Esc 중단, 동작 줄이기에서 수동 시작 확인')
  // GPU를 사용할 수 없는 환경에서도 안내와 이름표, 시간 조작을 유지한다.
  const fallback = await context.newPage()
  await fallback.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : get.call(this, type, ...args)
    }
  })
  // 잘못된 수치가 화면에 남는 대신 오류와 재시도를 제공하는지 확인한다.
  await fallback.addInitScript(() => {
    const original = window.fetch
    window.fetch = (resource, init) => {
      if (String(resource).startsWith('data:application/json') || String(resource).includes('comparison.v2')) {
        return Promise.resolve(new Response('{}'))
      }
      return original(resource, init)
    }
    window.restoreData = () => { window.fetch = original }
  })
  await fallback.goto(target)
  await fallback.waitForSelector('.notice [role="alert"]')
  assert.equal(await fallback.locator('.result').count(), 0)
  await fallback.evaluate(() => window.restoreData())
  await fallback.click('.notice button')
  await fallback.waitForSelector('.district.static[data-skin=neon]')
  await fallback.click('.begin')
  assert.equal(await fallback.inputValue('#elapsed'), '0')
  assert.equal(await fallback.getAttribute('.play', 'aria-label'), '재생')
  await fallback.locator('#elapsed').fill('36')
  assert.equal(await fallback.getAttribute('.district', 'data-skin'), 'campus')
  await fallback.locator('#elapsed').fill('24')
  await fallback.click('.map-mode button:first-child')
  assert.ok(await fallback.locator('.alarm').isVisible())
  await fallback.click('.pin.hospital')
  await fallback.waitForSelector('.site-detail.hospital')
  await fallback.click('[aria-label="1시간 후"]')
  assert.equal(await fallback.inputValue('#elapsed'), '25')
  const background = await fallback.evaluate(async () => {
    const value = getComputedStyle(document.querySelector('.markers'), '::before').backgroundImage
    if (!value.startsWith('url(')) return false
    const image = new Image()
    image.src = value.slice(5, -2)
    await image.decode()
    return image.naturalWidth > 0
  })
  assert.ok(background, '대체 지도 배경')
  assert.deepEqual(errors, [])
  console.log(offline ? '오프라인 3D·정적 지도 통과, HTTP 요청 0건' : '서버 3D·정적 지도 통과')
} finally {
  await browser.close()
}
