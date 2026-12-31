# STEP 14-22 · 전력 순서와 재생 배속 선택

2026-12-31 · [이슈 #7](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/7) · `feature/7-simulation-controls`

[PR #6](https://github.com/SignalForge-TechLab/signalforge-simulator/pull/6) 병합 후 원격과 로컬 main이 `e21215a`로 일치하는 상태에서 통합했습니다. [실행 방법](../../../README.md) · [자료 출처와 공개 범위](../../../DATA_SOURCES.md)

## 전력 순서와 배속 비교

- [전력 순서](../../../web/src/map/PowerOrder.tsx)는 B에서 ESS 우선 또는 발전기 우선을 한 번 눌러 바꿉니다. 시작 전에 선택하면 0시간부터 적용됩니다. 실행 중 순서를 바꾸면 그 시점에서 멈춰 새 결과를 보여 줍니다. 메뉴의 시각은 적용할 구간의 시작입니다. A와 관찰 종료 시점은 조회만 가능합니다.
- [재생 배속](../../../web/src/components/Timeline.tsx)은 시작 후 재생 버튼 옆에 표시됩니다. 0.5·1·2·4·8배속은 실제 1초에 각각 모의 30분·1시간·2시간·4시간·8시간을 목표로 합니다. 배속 변경은 재생과 일시정지 상태를 유지합니다.
- 위아래 방향키로 이동하고 Enter로 확정합니다. Esc나 바깥 클릭으로 취소할 수 있습니다. 전환 시간은 열기 0.26초, 닫기 0.21초입니다. 시스템에서 동작 줄이기를 사용하면 애니메이션을 생략합니다.

## STEP 14-17~14-22 통합 검증

저장소 루트에서 Chrome과 Node.js 22.13 이상을 사용합니다. 로컬 Chrome의 WebGL 설정에 따라 3D 렌더링 성능은 달라질 수 있습니다.

```bash
npm --prefix web ci
npm --prefix web run check:demo
node web/scripts/check-pages.mjs
```

이미 오프라인 빌드가 있으면 `npm --prefix web run test:controls`로 조작 검사만 반복할 수 있습니다. macOS에서 하드웨어 가속 경로를 확인할 때는 `SF_CHROME_GPU=metal`을 설정합니다.

| 항목 | 확인 결과 |
|---|---|
| 단위 테스트 및 빌드 | 74개 통과, 정적 자산 7개와 공개 JSON 일치, 오프라인 빌드 성공 |
| 기존 결과와 시계 | 40개 화면 상태에서 80건 일치, 8배속 재생과 지도 확대·이동·전경 복귀 확인 |
| 전력 순서 | 반복 정전 2026년 3월, 연간 평균 B2의 56시간에 태양광 306 kW 유지, 잔여 218 kW 공급원이 ESS에서 발전기로 전환 |
| [조작 검사](../../../web/scripts/check-order-speed.mjs) | 1440px 마우스, 390px·320px 터치 에뮬레이션에서 순서 변경·취소, 배속 5종, 재생 유지, 메뉴 경계, 키보드, 접힌 재생 바 확인 |
| [계산 검증](../14-18/README.md) | 기본 운전 90개 조합과 시간별 9,504행의 Python 대조 통과 |

모바일 검사는 Chrome 에뮬레이션으로 진행했습니다. 실기기 및 다른 브라우저의 동작은 별도 확인이 필요합니다. 배포 전에 생성한 HTML, 테스트 출력과 검산 파일은 저장소에 넣지 않습니다.
