// 모든 선택 메뉴는 실제 버튼을 통해 검증한다. 숨은 요소의 값을 직접 바꾸지 않는다.
export async function pick(page, kind, key) {
  await page.click('[data-picker="' + kind + '"]')
  await page.click('[data-menu="' + kind + '"][data-open=true] [data-option="' + key + '"]')
}
export const selectSeason = (page, key) => pick(page,'season',key)
