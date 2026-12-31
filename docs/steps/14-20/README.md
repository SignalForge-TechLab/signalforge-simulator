# STEP 14-20 · 주야간·계절 선택과 패널 접기

2026-12-31 · [이슈 #7](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/7) · `feature/7-simulation-controls`

[PR #6](https://github.com/SignalForge-TechLab/signalforge-simulator/pull/6) 병합 후 원격과 로컬 main이 `e21215a`로 일치하는 상태에서 통합했습니다. [실행 방법](../../../README.md) · [자료 출처와 공개 범위](../../../DATA_SOURCES.md)

## 조명과 화면 접기

상단의 주야간 버튼으로 지도만 바꿉니다. 지도 시계 옆 자동 복귀를 누르면 경과 시각에 따라 색이 변합니다. 계절은 태양광 출력을 바꾸는 별도 메뉴입니다. 야간으로 고정해도 모의 시각이 정오라면 태양광이 발전합니다.

[패널 제어](../../../web/src/components/Disclosure.tsx)는 각 패널의 열림 상태를 따로 유지합니다. 구역 현황과 A·B 카드, 전력 흐름, 시작 안내와 재생 바의 화살표를 눌러 보세요. 오른쪽 위 전체 접기는 카메라를 유지한 채 UI를 숨깁니다. 펼치면 앞서 접어 둔 패널은 접힌 상태로 돌아옵니다. 3D 전경은 지도의 시야를 바꾸는 기능입니다.

## 검증

[패널 검사](../../../web/scripts/check-panels.mjs)와 [시작 설정 검사](../../../web/scripts/check-setup.mjs)에서 36시간 일시정지 상태의 유지, 재생 중 시계 진행, 확대 시점 보존, 설정 복원을 확인했습니다. 1440px 마우스와 390px·320px 터치 에뮬레이션에서 패널별 동작을 확인했습니다. [검사 실행](../14-22/README.md)
