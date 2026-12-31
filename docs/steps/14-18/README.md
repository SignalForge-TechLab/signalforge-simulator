# STEP 14-18 · 태양광 대표일 6개와 웹 운전 계산

2026-12-31 · [이슈 #7](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/7) · `feature/7-simulation-controls`

[PR #6](https://github.com/SignalForge-TechLab/signalforge-simulator/pull/6) 병합 후 원격과 로컬 main이 `e21215a`로 일치하는 상태에서 통합했습니다. [실행 방법](../../../README.md) · [자료 출처와 공개 범위](../../../DATA_SOURCES.md)

## 선정과 계산

[한국서부발전 태양광 발전 현황](https://www.data.go.kr/data/15025486/fileData.do) 중 영암의 2017~2020년 기록을 사용했습니다. 24시간 값이 모두 있는 날만 남기고 설비용량을 1,500 kW로 맞췄습니다. 하루 합계가 집단 평균의 ±2% 안에 있는 날 중 시간별 집단 평균과의 평균제곱오차가 가장 작은 날을 평균 대표일로 선택했습니다. 저발전 대표일은 집단별 하루 합계의 10백분위수에 가장 가까운 날입니다.

| 집단 | 유효 일수 | 평균 대표일 | 하루 발전량(kWh) | 저발전 대표일 | 하루 발전량(kWh) |
|---|---:|---|---:|---|---:|
| 연간 | 1,460 | 2017-08-09 | 5,714.1 | 2020-02-29 | 1,796.8 |
| 여름 6~8월 | 367 | 2018-06-29 | 6,175.5 | 2019-06-26 | 2,363.2 |
| 겨울 12~2월 | 361 | 2018-12-17 | 4,411.2 | 2018-12-29 | 1,181.6 |

[운전 계산](../../../web/src/simulation/dispatch.ts)은 가상 구역의 같은 수요와 정전 시간표에 선택한 하루를 24시간마다 반복합니다. 발전기는 최대 두 대(한 대당 400 kW)를 사용하고, 가동 중 대당 25% 미만에서는 25% 연료 소비량을 유지합니다. ESS 용량은 3,000 kWh, 초기 충전율은 80%, 충·방전 한도는 800 kW, 충전과 방전 효율은 각각 95%입니다. 화면에서 계절을 바꿔도 수요의 계절성이나 구름의 연속성은 반영하지 않습니다.

## 원자료가 있는 환경에서 재현

공개 웹 실행에는 [대표일 모듈](../../../web/src/simulation/solarProfiles.ts)만 필요합니다. 유지보수 시 Python 계산 모듈과 자료가 있는 환경에서 저장소 루트 기준으로 아래 명령을 실행합니다. `RESEARCH`는 해당 로컬 폴더로 지정합니다. 생성기는 대표일 모듈을 다시 쓰므로 변경분을 확인합니다. 검산 파일은 공개 경로에 넣지 않습니다.

```bash
CHECK_DIR="$(mktemp -d)"
python -B web/scripts/build-profiles.py "$RESEARCH" --oracle "$CHECK_DIR/results.json"
node --experimental-strip-types web/scripts/check-solar.mjs "$CHECK_DIR/results.json"
git diff -- web/src/simulation/solarProfiles.ts
```

## 검증 결과와 범위

대표일을 다시 추출한 파일이 기존 모듈과 일치했습니다. 대표일 6개 × 정전 일정 5개 × A·B1·B2의 90개 기본 조건에서 Python과 웹의 시간별 9,504행과 요약을 비교했습니다. 최대 절대 오차는 약 5.82 × 10⁻¹¹로 허용치 10⁻⁶ 이내였습니다. 예를 들어 2026년 3월 정전 일정에 겨울 저발전을 적용하면 정전 중 공급률은 B1 65.9%, B2 95.7%입니다. 이는 가정에 따른 모의값입니다. 수동 운전 변경은 별도의 [전원·우선순위 검사](../14-19/README.md)로 확인했습니다.
