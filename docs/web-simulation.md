# STEP 14 웹 구조와 표시 기준

## 책임 분리

| 계층 | 담당 범위 |
|---|---|
| 별도 Python 환경 | 시간표 구성, 수요와 발전량 산출, 발전기·ESS 운전 계산, 결과 검증 |
| [데이터 명세](../contracts/simulation.v1.schema.json) | 계산 환경과 웹이 공유하는 형식과 단위, 사례 길이와 필수 값 |
| React + TypeScript | 사례, 비교 조건, 시간, 재생, 배속, 선택 시설과 테마를 관리할 화면 |
| MapLibre GL JS | 로컬 가상 GeoJSON에 기반한 단일 지도와 클릭 이벤트 |
| Vite | 개발 서버와 정적 빌드. 프로젝트 경로는 `/signalforge-simulator/` |

[STEP 14-3](steps/14-3/README.md)의 연속 정전 A·B1 비교 화면에 [STEP 14-4](steps/14-4/README.md)의 가상 지도와 주야간 전환을 연결했다. 나머지 사례와 자동 재생은 후속 범위다.

## 결과를 읽는 순서

1. 전체 v1은 공개 작업 폴더 밖에서 보관한다. 현재는 `web/public/data/comparison.v1.json`에 허용된 부분집합만 담는다. [출처 안내](../DATA_SOURCES.md)에 따라 배포 대상을 먼저 확정한다.
2. Vite가 명시적으로 가져온 결과의 URL을 생성하고 `web/src/simulation/load.ts`가 파일을 읽는다. 버전, 필수 키, 길이, 시각 순서와 단위를 검사한다. 누락이나 오류는 별도로 표시한다.
3. [App.tsx](../web/src/App.tsx)의 Screen이 경과 시간을 관리한다. 테마는 App, 시설 선택은 District에서 관리한다. 테마와 시설을 변경해도 경과 시각을 유지한다.
4. `selectors.ts`는 같은 시점의 수요와 공급, 잔량을 조회해 지도·카드·시간 막대에 전달한다. 공급 부족은 `unserved_kwh`를 기준으로 판정한다.
5. [District.tsx](../web/src/map/District.tsx)는 지도를 한 번 생성하고 도면과 카메라를 보존한다. 주야간 전환은 화면·도면 색과 조명만 변경한다. [SiteDetail.tsx](../web/src/map/SiteDetail.tsx)는 같은 구간의 시설 수요 또는 B1 공급원별 전력량을 표시한다.

## 전체 v1 데이터 기준

아래 내용은 계산 환경의 명세다. 공개본은 별도의 `comparison-1.0` 형식이며 [검증 코드](../web/src/simulation/comparison.ts)에서 읽는 필드를 제한한다.

`schema_version`은 `1.0`이다. `source_commit`은 계산 기준 버전의 식별자다. `settings`에 공통 조건, `cases`에 사례별 입력과 결과가 있다. 검증한 파일은 계산 환경에서 전달하며 개인 경로나 비공개 주소를 포함하지 않는다.

| 사례 | 관찰 시간 | 입력 기준 |
|---|---:|---|
| CONT168_FULL | 168시간 | 연속 정전, 초기 연료 24시간분 |
| CONT168_FIRST72 | 72시간 | 초기 연료 72시간분으로 별도 계산 |
| DEC2024, MAR2026, APR2026 | 각각 96시간 | [광역 정전 기록](https://energy-map.info/en/datasets/0f8f9882-1fb2-47c6-81dc-31fbad914f16)으로 재구성한 가상 구역의 반복 정전 |

한 사례의 세 조건은 같은 `timeline`과 초기 연료를 공유한다. 연속 정전은 A와 B1, 반복 정전은 B1과 B2를 우선 비교한다. B2의 연료 사용량과 함께 복전 중 외부 충전량도 표시한다.

| 경과 시점 | 잔량 | 수요와 흐름 |
|---|---|---|
| 시작 | 초기 연료와 초기 저장량 | 첫 1시간 |
| t시간 경과, 종료 전 | `series[t-1]`의 종료 잔량 | `timeline[t]`와 `series[t]` |
| 관찰 종료 | 마지막 구간 종료 잔량과 `summary` | 직전 1시간으로 명시하고 재생 정지 |

- `demand_kw`는 시간 구간의 평균 전력, 공급량과 `soc_kwh`는 에너지, `fuel_left_l`는 연료 잔량이다. `served_share`는 표시할 때만 백분율로 바꾼다.
- `grid_on`은 외부망 상태다. 정전 중 발전기나 ESS로 수요를 충족할 수 있다. 지도에서 시설별로 보여줄 수 있는 것은 수요이며, 부족량은 구역 전체 값이다.
- `held_to_end`가 참이면 관찰 종료까지 유지됐다고 표시한다. 실제 연료가 소진되는 시각을 관찰 종료 시각으로 단정하지 않는다.
- 지도에는 [세 시설 ID](../web/src/map/README.md)를 사용한다. 군부대·병원·고등학교 수요의 합과 구역 수요가 매시간 일치해야 한다.
