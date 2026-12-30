// 시연용 복사본만 한 파일로 묶는다. 일반 빌드와 공개 디렉터리는 그대로 둔다.
import { build } from 'vite'
import { resolve } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base = '/signalforge-simulator/'
const { output } = await build({
  base,
  build: {
    write: false, cssCodeSplit: false, modulePreload: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: resolve('src/main.tsx'),
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
})
const chunks = output.filter(item => item.type === 'chunk')
const styles = output.filter(item => item.fileName.endsWith('.css'))
assert.equal(chunks.length, 1)
assert.equal(styles.length, 1)
let script = chunks[0].code
let css = styles[0].source

// 파일 전체를 탐색하지 않는다. 새 에셋을 추가하면 공개 여부를 먼저 확인한다.
const allowed = new Map([
  ['comparison.v2.json', 'application/json'],
  ['district.webp', 'image/webp'],
  ['LICENSE.txt', 'text/plain'],
])
for (const item of output) {
  if (item.type !== 'asset' || item === styles[0]) continue
  const name = item.names[0]
  const type = allowed.get(name)
  assert.ok(type, '확인되지 않은 파일 ' + name)
  const url = base + item.fileName
  assert.ok(script.includes(url) || css.includes(url), '사용하지 않는 파일 ' + name)
  const embedded = 'data:' + type + ';base64,' + Buffer.from(item.source).toString('base64')
  script = script.replaceAll(url, embedded)
  css = css.replaceAll(url, embedded)
  allowed.delete(name)
}
assert.equal(allowed.size, 0, '필수 내장 자료 누락 ' + [...allowed.keys()].join(', '))
const template = await readFile('index.html', 'utf8')
const entry = '<script type="module" src="/src/main.tsx"></script>'
assert.ok(template.includes(entry))
const html = template.replace('</head>', () => '<style>' + css + '</style>\n  </head>')
  .replace(entry, () => '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script>')
assert.ok(!html.includes(base + 'assets/'), '외부 에셋 경로가 남았습니다.')
await mkdir('dist-offline', { recursive: true })
await writeFile('dist-offline/SignalForge.html', html)
console.log('오프라인 파일 완성 · dist-offline/SignalForge.html · ' + Buffer.byteLength(html) + ' bytes')
