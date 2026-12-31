# STEP 14-17 · 전력 공급과 충전 표시, 시간 그래프

2026-12-31 · [이슈 #7](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/7) · `feature/7-simulation-controls`

[PR #6](https://github.com/SignalForge-TechLab/signalforge-simulator/pull/6) 병합 후 원격과 로컬 main이 `e21215a`로 일치하는 상태에서 통합했습니다. [실행 방법](../../../README.md) · [자료 출처와 공개 범위](../../../DATA_SOURCES.md)

## 시설 공급과 충전 구분

[전력 흐름](../../../web/src/map/EnergyMix.tsx)과 [시간 그래프](../../../web/src/components/TrendStrip.tsx)를 같은 시간 구간에 맞췄습니다. 시간은 구간 시작, 잔량은 해당 구간 직전의 값입니다. 그래프의 수요는 시설 세 곳의 합계입니다. 충전 전력은 시설 수요에 더하지 않습니다.

1. 초기값으로 시작하고 연속 정전 168시간에서 36시간으로 이동합니다.
2. 지도에서 B를 고릅니다. 태양광 활용량 약 1,001 kW가 시설 공급 599 kW와 ESS 충전 402 kW로 나뉩니다.
3. PC 하단에서 두 줄 그래프를 선택합니다. 위쪽은 두 조건의 연료 잔량, 아래쪽은 선택한 조건의 시설 수요와 공급 구성입니다. 시간 막대와 그래프를 각각 움직여 비교합니다.

## 확인 결과

[브라우저 검사](../../../web/scripts/browser.mjs)에서 40개 화면 상태의 운전 조건별 결과 80건과 시간 막대 양 끝, 소수 진행률, 지도·그래프 동기화를 확인했습니다. 지도 이름표의 수치는 시설별 수요입니다. 공급 중단 판정은 구역 전체에 한 번 적용합니다.
