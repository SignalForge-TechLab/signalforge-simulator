// 공개 빌드가 필요한 자산만 담는지 업로드 전에 검사한다. 예상하지 못한 파일은 검토 후 허용한다.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

const output = new URL('../dist/', import.meta.url)
const entries = await readdir(output, { recursive: true, withFileTypes: true })
const assets = new URL('assets/', output)
const names = await readdir(assets)
const html = await readFile(new URL('index.html', output), 'utf8')
const required = [
  /^index-[\w-]+\.js$/, /^index-[\w-]+\.css$/, /^maplibre-gl-[\w-]+\.js$/,
  /^district-[\w-]+\.webp$/, /^comparison\.v2-[\w-]+\.json$/, /^LICENSE-[\w-]+\.txt$/,
]
assert.deepEqual((await readdir(output)).sort(), ['assets', 'index.html'])
assert(entries.every(item => item.isFile() || (item.isDirectory() && item.name === 'assets')))
assert.equal(entries.length, required.length + 2)
for (const pattern of required) {
  const found = names.filter(name => pattern.test(name))
  assert.equal(found.length, 1, '공개 빌드 자산을 확인하세요. ' + pattern)
  const name = found[0]
  if (name.startsWith('index-')) assert(html.includes('/signalforge-simulator/assets/' + name))
  if (name.endsWith('.json')) {
    const source = await readFile(new URL('../public/data/comparison.v2.json', import.meta.url))
    assert(source.equals(await readFile(new URL(name, assets))), '웹용 JSON과 배포 데이터가 다릅니다.')
  }
}
console.log('Pages 정적 파일 7개, 프로젝트 경로 및 공개 데이터 일치')
