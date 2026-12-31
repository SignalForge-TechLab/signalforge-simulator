import assert from 'node:assert/strict'

// 지도 로드, 카메라 이동, 전체 접기의 레이아웃 보정은 서로 다른 시점에 끝난다.
// 느린 WebGL에서도 첫 프레임만으로 복원 여부를 판단하지 않는다.
export async function waitForMap(page) {
  const district = page.locator('.district.ready, .district.static')
  await district.waitFor({timeout: 30000})
  assert(await district.evaluate(el => el.classList.contains('ready')), '3D 지도 초기화 실패 · 정적 지도 표시')
  await waitForLayout(page, false)
  await page.locator('.pin.hospital').waitFor()
}

// 실제 클릭으로 상태를 바꾼 뒤 CSS 전환을 일부러 멈춘다. 멈춘 상태를 앱이
// 끝내지 못하면 후속 검사의 getAnimations() 대기 또는 실제 위치 비교가 실패한다.
export async function clickWithStalledTransition(button, selector) {
  const count = await button.evaluate(async (el, target) => {
    el.click()
    await Promise.resolve()
    const animations = document.querySelector(target).getAnimations()
    for (const animation of animations) {
      animation.pause()
      animation.currentTime = 40
    }
    return animations.length
  }, selector)
  assert(count > 0, selector + ' 전환이 실제로 시작돼야 한다')
}

export async function waitForLayout(page, folded) {
  await page.waitForFunction(expected => {
    const view = document.querySelector('.map-viewport')?.dataset
    return view?.layoutFolded === String(expected) && view.moving === 'false' && !!view.center && !!view.zoom
  }, folded, {timeout: 15000})
}
