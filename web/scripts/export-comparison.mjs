import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { updateComparison } from './comparison-output.mjs'

const target = fileURLToPath(new URL('../public/data/comparison.v1.json', import.meta.url))
const bridge = fileURLToPath(new URL('./build_simulation.py', import.meta.url))

function compute(root) {
  // 경로를 개별 인자로 넘긴다. 전체 JSON은 메모리로만 받고 진행 메시지는 stderr로 분리한다.
  const args = ['-B', '-X', 'utf8', bridge, root]
  const options = { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] }
  let result = spawnSync(process.env.PYTHON || 'python', args, options)
  if (!process.env.PYTHON && result.error?.code === 'ENOENT') result = spawnSync('python3', args, options)
  if (result.error?.code === 'ENOENT') throw new Error('연구용 Python 실행 경로를 PYTHON에 지정하세요.')
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('Python 계산이 완료되지 않았습니다.')
  return result.stdout
}

function main() {
  const { values, positionals } = parseArgs({
    options: { research: { type: 'boolean' }, check: { type: 'boolean' } },
    allowPositionals: true,
  })
  const [input] = positionals
  if (positionals.length !== 1 || !input) {
    throw new Error(values.research
      ? '연구 저장소의 최상위 폴더 경로 하나를 지정하세요.'
      : '전체 simulation.v1.json 경로 하나를 지정하세요.')
  }
  const raw = values.research ? compute(input) : readFileSync(input, 'utf8')
  const full = JSON.parse(raw)
  const status = updateComparison(full, target, values.check)
  const cases = Object.values(full.cases)
  const hours = cases.reduce((total, item) => total + item.hours, 0)
  console.log('전체 v1 검증 통과 · %d개 사례 · 수요 %d행 · 운전 %d행', cases.length, hours, hours * 3)
  console.log('%s · CONT168_FULL · 168시간 · A/B1 · comparison.v1.json', status)
}

try {
  main()
} catch (error) {
  // 구문 오류 메시지에 원문 일부가 붙을 수 있으므로 그대로 출력하지 않는다.
  console.error('변환 중단 ·', error instanceof SyntaxError ? '전체 JSON 형식을 확인하세요.' : error.message)
  process.exitCode = 1
}
