import { tolerance, validateComparison } from '../src/simulation/comparison.ts'

// 검증 전용 허용 오차는 해당 단위에서 마지막 비교 자리의 절반이다.
// 정수 시각, 정전 여부, 조건과 출처 등 비교 목록에 없는 필드는 정확히 일치해야 한다.
const quantities = new Set([
  'demand_kw', 'military', 'hospital', 'high_school', 'held_hours',
  'initial_fuel_l', 'fuel_used_l', 'fuel_left_l', 'soc_kwh', 'grid_kwh', 'grid_charge_kwh',
  'pv_direct_kwh', 'pv_charge_kwh', 'generator_kwh', 'ess_kwh', 'unserved_kwh',
  'post_outage_grid_charge_kwh',
])

export function sameValue(field, actual, expected) {
  if (actual === expected) return true
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false
  const limit = field === 'served_share' ? 0.000005 : quantities.has(field) ? 0.0005 : 0
  if (!limit) return false

  // 작은 차이라도 시간 구간의 공급 부족 판정이 바뀌면 놓치지 않는다.
  if (field === 'unserved_kwh' && (actual > tolerance) !== (expected > tolerance)) return false

  // 큰 수에서 뺄셈을 할 때 생기는 경계 오차만 보정한다. 상대 오차로 한도를 늘리지 않는다.
  const rounding = Number.EPSILON * Math.max(Math.abs(actual), Math.abs(expected))
  return Math.abs(actual - expected) <= limit + rounding
}

// 두 자료의 키, 자료형과 시간별 행 수는 validateComparison으로 먼저 검증한다.
// 객체의 키 순서는 무시하되 배열은 같은 인덱스끼리 비교한다.
function compareFields(stored, expected, path = '') {
  for (const [key, value] of Object.entries(expected)) {
    const label = Array.isArray(expected) ? path + '[' + key + ']' : path ? path + '.' + key : key
    if (typeof value === 'object') {
      compareFields(stored[key], value, label)
    } else if (!sameValue(key, stored[key], value)) {
      throw new Error('공개본의 ' + label + ' 값이 계산 결과와 다릅니다. 입력 버전과 변경 사유를 확인하세요.')
    }
  }
}

// expected는 buildComparison을 통과한 계산 결과다. 저장본에서 읽은 임의의 값은 로그에 남기지 않는다.
export function verifyPublished(text, expected) {
  if (text === undefined) throw new Error('공개본이 없습니다. 파일 경로를 확인하세요.')
  let stored
  try {
    stored = JSON.parse(text)
  } catch {
    throw new Error('공개본 JSON 형식을 확인하세요.')
  }
  try {
    validateComparison(stored)
  } catch (error) {
    throw new Error('공개본 검증 실패 · ' + error.message)
  }
  compareFields(stored, expected)
}
