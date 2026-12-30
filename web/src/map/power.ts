import { tolerance, type Flow } from '../simulation/comparison.ts'
import { supplyMix, percentLabel } from '../simulation/mix.ts'
import type { Theme } from './sites.ts'

export type Lighting = 'auto' | 'day' | 'night'
// 밝기와 스타일은 항상 같이 바뀐다. 이전에 선택한 스타일을 별도로 저장하지 않는다.
const skins = { day: 'campus', night: 'neon', twilight: 'blend' } as const
export type Supply = 'full' | 'partial' | 'off' | 'idle'
export const supplyNames = { full: '정상 공급', partial: '부분 공급', off: '공급 중단', idle: '수요 없음' }

// 기기의 현지 시각과 무관하게 실험 시작을 자정으로 둔다. 종료 시각도 시계에는 그대로 표시한다.
export function mapClock(elapsed: number, setting: Lighting) {
  const hour = elapsed % 24
  const theme: Theme = setting !== 'auto' ? setting :
    hour === 6 || hour === 18 ? 'twilight' : hour >= 7 && hour < 18 ? 'day' : 'night'
  const name = theme === 'day' ? '캠퍼스' : theme === 'night' ? '네온' : hour === 6 ? '새벽' : '노을'
  return { theme, skin: skins[theme], name, hour, label: String(hour).padStart(2, '0') + ':00' }
}

export type MapClock = ReturnType<typeof mapClock>

// 연료나 배터리 잔량은 공급 가능 여부를 단독으로 설명할 수 없다.
// 이미 계산된 한 시간의 부하 공급분만 세며, 외부망 충전과 태양광 충전은 제외한다.
export function mapSupply(flow: Flow) {
  const { delivered, share } = supplyMix(flow)
  const state: Supply = share === null ? 'idle' : delivered <= tolerance ? 'off'
    : flow.unserved_kwh > tolerance ? 'partial' : 'full'
  return { state, label: supplyNames[state], percent: percentLabel(flow) }
}
