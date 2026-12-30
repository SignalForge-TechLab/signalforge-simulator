# STEP 14-11 · 계산 검증과 브라우저 수치 대조

[이슈 #1](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/1) · [작업 브랜치](https://github.com/SignalForge-TechLab/signalforge-simulator/tree/feature/1-outage-comparison) · [이전 단계](../14-10/README.md) · [목록](../README.md)

2026-12-30 · 브랜치 구현·검증 완료 · PR 생성 전

두 저장소의 로컬·원격 main 일치를 확인했다. 웹 main은 `bf585e5`이며 STEP 14-7의 `ee36a0c`에서 이어서 작업했다.

## 목표와 구현

분석 환경에서 계산한 결과, 공개용 변환 파일, 실제 브라우저의 표시값을 순서대로 검사한다.

[변환 도구](../../../web/scripts/export-comparison.mjs)의 검사 모드는 결과를 덮어쓰지 않는다. [브라우저 검사](../../../web/scripts/browser.mjs)는 웹의 조회 함수를 재사용하지 않고 원래 JSON 행으로 예상 표시값을 구성한다. 시간 0은 초기 재고, 그 뒤의 잔량은 직전 행, 수요와 공급은 다음 한 시간, 종료 시점에는 마지막 행을 읽는다.

## 재현 방법

1. 웹 저장소 루트에서 `npm --prefix web ci` 후 `npm --prefix web run check`를 실행한다.
2. 계산 환경이 있는 경우 [재계산 절차](../14-6/README.md)에 따라 `npm --prefix web run verify:simulation -- "$RESEARCH_ROOT"`로 대조한다. 연구 경로는 로컬 환경에만 설정한다.
3. Chrome이 설치된 환경에서 `npm --prefix web run build:offline` 다음 `npm --prefix web run test:browser`를 실행한다. 모든 웹 검사는 `npm --prefix web run check:demo`로 한 번에 실행할 수 있다.
4. 검사에 실패하면 파일 갱신 또는 공유를 멈추고 원본 계산, 변환, 시각 선택, 표시 반올림 중 처음 어긋난 지점을 찾는다.

## 검증 결과

| 조건 | 기대값 | 확인값 | 판정 |
|---|---|---|---|
| Python 관련 7개 테스트 파일 | 수요·정전·연료·태양광·ESS·공동 입력 | 176개 통과 | 통과 |
| Python 재계산 | 공개 파일과 일치 | 시간표 528행, 운전 결과 1,584행 일치 | 통과 |
| 웹 조회 | 533시점 × 3조합 | 1,599개 상태 일치 | 통과 |
| Chrome | 5사례 × 3조합 × 시작·24시간·끝 × 2조건 | 90건의 연료·미공급량·상태 일치 | 통과 |
| 연속 72시간 | 초기 재고 72시간분 | B1이 A보다 5,581.24L 적게 사용 | 통과 |
| 3월 96시간 | 마지막 정전 이후 충전과 종료 잔량 구분 | B2 외부 충전 1,600kWh, 종료 잔량 1,599.12kWh | 통과 |

## 공개 범위와 한계

[출처와 사용 범위](../../../DATA_SOURCES.md)를 확인한 [공개용 계산 결과](../../../web/public/data/comparison.v2.json)만 사용한다. 원본 자료와 개인 경로는 포함하지 않는다.

브라우저 테스트는 대표 경계와 사용자 조작을 확인한다. 모든 경과 시각의 수치 대조는 웹 단위 테스트에서 수행한다. 계산 근거 자체의 일반화 가능성과 구현의 일치 여부는 별도 검토 사항이다.

[다음 단계](../14-12/README.md)
