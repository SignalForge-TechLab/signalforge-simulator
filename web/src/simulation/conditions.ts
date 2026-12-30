// 화면에 공통으로 표시할 운전 방식. 공급량과 잔량은 검증된 결과 파일에서만 읽는다.
export const conditions = [
  { id: 'A', title: '비상발전기', detail: '정전 중에는 연료로 필수 전력을 공급합니다.' },
  { id: 'B1', title: '태양광 충전', detail: '발전기에 태양광과 ESS를 더하고 태양광으로만 충전합니다.' },
  { id: 'B2', title: '복전 중 추가 충전', detail: 'B1과 같은 설비로 외부 전력이 돌아온 동안에도 ESS를 충전합니다.' },
] as const

export type ConditionId = (typeof conditions)[number]['id']
