# STEP 14-21 · 정전 시나리오·충전·발전 조건 선택

2026-12-31 · [이슈 #7](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/7) · `feature/7-simulation-controls`

[PR #6](https://github.com/SignalForge-TechLab/signalforge-simulator/pull/6) 병합 후 원격과 로컬 main이 `e21215a`로 일치하는 상태에서 통합했습니다. [실행 방법](../../../README.md) · [자료 출처와 공개 범위](../../../DATA_SOURCES.md)

## 실험 조건 선택

[공통 선택창](../../../web/src/components/ChoicePicker.tsx)은 항목의 그림, 선택 색상과 체크를 한 번에 표시합니다. 화면 가장자리에서 잘리지 않게 목록을 본문에 따로 배치하고 남은 높이에 맞춰 펼칩니다.

| 선택 | 시간과 결과 |
|---|---|
| 다른 정전 시나리오 | 0시간으로 돌아가고 연속 정전은 A와 B1, 반복 정전은 A와 B2를 표시합니다. |
| B 충전 | 반복 정전에서 A와 B1, A와 B2, B1과 B2를 고를 수 있습니다. 현재 시각을 유지합니다. |
| 계절과 평균·저발전 | 날짜와 하루 발전량을 확인해 대표일을 선택합니다. 같은 시각에서 운전 결과를 다시 계산합니다. |

시나리오 또는 대표일이 바뀌면 시작 전 설정은 남고 실행 중에 따로 바꾼 조작은 해제됩니다. 같은 항목을 재선택하거나 목록을 닫으면 재생이 계속됩니다.

## 검증

[선택창 검사](../../../web/scripts/check-choices.mjs)에서 다섯 정전 일정과 충전 잠금, 계절·발전 조건별 날짜와 수치, 키보드 이동, 취소와 재생 유지를 확인했습니다. 1440px 마우스와 390px·320px 터치 에뮬레이션을 사용했습니다. [검사 실행](../14-22/README.md)
