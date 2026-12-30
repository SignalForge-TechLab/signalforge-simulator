# STEP 14-6 · Python 시뮬레이션 결과를 웹용 JSON으로 자동 변환하기

> 이 문서는 해당 단계의 기록입니다. [STEP 14-7](../14-7/README.md)부터 웹 결과 파일은 `comparison.v2.json`이며 현재 실행 방법은 [최신 README](../../../README.md)에 있습니다.

[이슈 #1](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/1) · [작업 브랜치](https://github.com/SignalForge-TechLab/signalforge-simulator/tree/feature/1-outage-comparison) · [이전 단계](../14-4/README.md) · [웹 설계](../../web-simulation.md) · [출처와 공개 범위](../../../DATA_SOURCES.md)

2026-12-30에 기존 브랜치에서 구현하고 검증했다. 시작 전에 연구용·웹용 저장소의 최근 병합 내역과 원격을 확인했다. 두 저장소 모두 각자의 로컬·원격 `main`이 일치했다. 웹 `main`은 초기 설정 이후 병합이 없었고 `bf585e5`가 작업 브랜치의 시작 커밋 `ed34541`에 포함되어 있었다.

## 1. 무엇이 달라졌나

연구 폴더를 지정하면 Python 계산부터 공개용 JSON 검증과 저장까지 한 번에 실행된다. 기존에 전체 결과 파일을 따로 전달받아 가공하던 단계가 줄었다. 웹 화면에서 데이터를 볼 때는 기존과 같이 저장된 파일 한 개만 사용한다.

| 하고 싶은 일 | 명령 | 공개 파일 변경 |
|---|---|---|
| 지금 화면이 계산 결과와 같은지 확인 | `verify:simulation` | 없음. 다르면 실패 |
| 연구 코드를 실행해 결과 갱신 | `sync:simulation` | 검사에 통과하고 내용이 달라진 경우만 교체 |
| 기존 전체 v1 파일에서 재생성 | `export:comparison` | 같은 규칙 적용. `--check`를 붙이면 검사만 수행 |
| 웹 코드와 공개 데이터 확인 | `check` | 테스트와 정적 빌드만 실행. Python 실행 생략 |

## 2. 실행 순서

### 처음 한 번 준비하기

- **화면만 확인할 때**는 [기본 실행 방법](../../../README.md#1-실행)만 필요하다.
- **다시 계산할 때**는 Git으로 받은 신뢰할 수 있는 연구 저장소와 그 저장소에서 쓰는 Python 환경을 준비한다. 지정한 폴더의 Python 모듈을 실행하므로 출처를 확인한다. 연구 폴더는 웹 저장소 밖에 둔다.
- 연구 환경에는 정전 시간표를 만들 영문 정전 자료, 시설 수요 자료와 태양광 시간별 원자료가 필요하다. 연구 저장소의 설치 안내 및 `requirements.txt`를 따른다. 웹 저장소에 CSV를 복사할 필요가 없다.
- 웹 도구는 Node.js 22.13 이상과 npm을 사용한다. 이번 실행은 Node.js 25.2.1, npm 11.6.2, Python 3.13.5에서 확인했다.

아래 예시는 macOS 또는 Linux 셸 기준이다. 모든 명령을 **웹 저장소 최상위 폴더**에서 실행한다. `RESEARCH`는 `src`와 `data`가 있는 연구 폴더의 절대 경로로 바꾼다. 공백이 있는 경로도 따옴표로 묶는다.

```bash
npm --prefix web ci
RESEARCH="/path/to/research-repository"
git -C "$RESEARCH" status -sb
python --version
```

웹 의존성 설치는 처음 또는 잠금 파일이 바뀐 경우에만 필요하다. 새 터미널을 열면 연구 환경을 활성화하고 `RESEARCH`를 다시 설정한다. 실행기는 `PYTHON` 환경변수를 우선 사용한다. 설정하지 않으면 `python`을 찾고, 해당 명령이 없으면 `python3`를 찾는다. 다른 커널의 Python을 쓰려면 `export PYTHON="/path/to/environment/bin/python"`으로 지정한다.

### 기존 화면과 대조하기

```bash
npm --prefix web run verify:simulation -- "$RESEARCH"
```

아래처럼 나오면 현재 웹 파일을 그대로 사용한다.

```text
전체 v1 검증 통과 · 5개 사례 · 수요 528행 · 운전 1584행
공개본 일치 · CONT168_FULL · 168시간 · A/B1 · comparison.v1.json
```

전체 v1을 검증한 뒤 **공개할 항목**을 파일과 비교한다. 이 일치 판정은 공개하지 않은 시나리오나 연구 버전이 과거와 같다는 뜻까지 포함하지 않는다.

### 연구 입력이나 계산이 바뀌었을 때

1. 연구 코드와 데이터의 버전, 조건, [출처](../../../DATA_SOURCES.md)를 확인한다. 로컬 변경 경고가 뜨면 현재 작업 파일이 계산에 쓰인다는 점에 유의한다.
2. 아래 명령으로 갱신한 뒤 변경된 수치와 웹 검산표를 검토한다. 실행할 때마다 전체 v1을 다시 계산하므로 별도 JSON 생성이나 노트북 실행이 필요 없다.

```bash
npm --prefix web run sync:simulation -- "$RESEARCH"
git diff -- web/public/data/comparison.v1.json
npm --prefix web run verify:simulation -- "$RESEARCH"
npm --prefix web run check
```

3. 내용이 달라졌을 때만 `공개본 갱신`이 표시된다. 검증을 통과한 문자열을 같은 디렉터리의 임시 파일에 쓴 뒤 교체한다. 원본 JSON과 새 파일이 같으면 다시 쓰지 않는다. 비교 시 줄바꿈의 CRLF와 LF는 동일하게 취급한다.
4. `npm --prefix web run dev`로 화면을 열고 24시간 검산표를 확인한다. 빌드 미리보기를 쓴다면 `check` 이후 `npm --prefix web run preview`를 실행한다. 웹 테스트에서 기존 기대값과 달라지면 원인을 검토하고 관련 설명과 테스트를 함께 변경한다.

### 기존 파일로 검증하기

계산된 전체 v1이 따로 있으면 Python 환경 없이 사용할 수 있다. 입력은 저장소 밖에 보관한다. 첫 명령은 대조만 하고, 두 번째 명령은 파일 갱신을 원할 때만 실행한다.

```bash
INPUT_PATH="/path/to/simulation.v1.json"
npm --prefix web run export:comparison -- "$INPUT_PATH" --check
npm --prefix web run export:comparison -- "$INPUT_PATH"
```

여기에는 전체 `simulation.v1.json`이 필요하다. 화면용 `comparison.v1.json`은 사례와 열을 줄였으므로 전체 입력으로 사용할 수 없다.

## 3. 기존 Python 코드와 웹의 역할

| 처리 단계 | 담당 코드 | 확인 내용 |
|---|---|---|
| 입력 | [build_simulation.py](../../../web/scripts/build_simulation.py) | 기존 날짜 복원·광역 정전 분류와 `build_outage_schedule`, `build_facility_day`, `pick_typical_day` 사용 |
| 운전 | 같은 Python 파일 | 기존 `build_joint_inputs`, `simulate`, `summarize` 실행. 조건별 시간·수요·초기 재고를 맞추고 태양광 입력과 배분량을 대조 |
| 전체 v1 | [validate-simulation.mjs](../../../web/scripts/validate-simulation.mjs) | Ajv가 [JSON Schema 2020-12](../../../contracts/simulation.v1.schema.json)를 검사한 뒤 시간별 잔량과 요약을 대조 |
| 공개용 선별 | [comparison-output.mjs](../../../web/scripts/comparison-output.mjs) | 허용한 키만 선택하고 [화면 검증 함수](../../../web/src/simulation/comparison.ts)로 직렬화 전후 검사 |
| 실행 | [export-comparison.mjs](../../../web/scripts/export-comparison.mjs) | 연구 폴더와 기존 파일 입력을 구분하고 오류가 나면 종료 코드 1로 중단 |

연구 폴더로 실행하면 전체 JSON은 Python의 표준 출력에서 Node의 메모리로 전달된다. 파일로 남는 결과는 [comparison.v1.json](https://github.com/SignalForge-TechLab/signalforge-simulator/blob/bfdb542166453580c321512fd4d6b89c5ec57f80/web/public/data/comparison.v1.json) 한 개다. 데이터 자동 갱신은 명령을 실행한 시점에 일어난다. 별도 Python 서버나 주기 실행 작업은 없다.

## 4. 어떤 수치까지 확인하는가

| 실험 | 시간표 길이 | 차단 시간 | 초기 연료 기준 | 웹 공개 |
|---|---:|---:|---:|---|
| CONT168_FULL | 168시간 | 168시간 | 24시간분 | A, B1 |
| CONT168_FIRST72 | 72시간 | 72시간 | 72시간분 | 검증만 |
| DEC2024 | 96시간 | 42시간 | 24시간분 | 검증만 |
| MAR2026 | 96시간 | 53시간 | 24시간분 | 검증만 |
| APR2026 | 96시간 | 46시간 | 24시간분 | 검증만 |

각 실험은 A 발전기 단독, B1 태양광 충전, B2 태양광과 복전 시 외부 충전을 계산한다. 72시간 실험은 초기 재고가 3배라 별도로 실행한다. 반복 정전 사례의 차단 시간은 광역 정전 기록으로 구성한 가상 일정이다.

- **시간과 수요** — 각 사례는 0부터 한 시간씩 이어진다. 복전 시간도 유지한다. 군부대·종합병원·고등학교 수요의 합을 매시간 구역 수요와 대조한다.
- **공급량** — 한 시간의 평균 수요(kW)에 1시간을 곱한다. 이 값은 외부 공급, 태양광 직접 공급, ESS 방전, 발전기 공급과 미공급량의 합(kWh)이다. 충전에 쓴 전력은 직접 공급에 더하지 않는다.
- **잔량** — 직전 연료에서 사용량을 뺀다. ESS는 직전 잔량에 충전량의 95%를 더하고 방전량을 0.95로 나누어 뺀다. 초기 2,400kWh, 용량 3,000kWh, 충방전 출력 800kW를 적용한다. A에는 ESS가 없다.
- **복전** — B2만 복전 중 외부 충전을 허용한다. 마지막 차단 이후 충전량을 전체 외부 충전량과 별도로 대조한다. 복전이 없는 연속 정전에서 B1과 B2의 시간별 결과는 같다.
- **요약** — 첫 부족 시각과 종료까지 유지 여부, 정전 중 전력량 공급률, 미공급량 및 연료 사용량 등을 다시 집계한다. 공급률의 분모에는 정전 중 수요만 넣는다. 수지와 요약은 표시용 반올림 전에 절대 오차 `1e-6` 이내로 비교한다.

## 5. 실제 검증 결과

| 검증 | 확인 결과 |
|---|---|
| 기존 전체 v1과 재계산 결과 | 다섯 사례의 시간표·운전값·요약과 설정 일치. 연구 버전 식별자만 변경 |
| 실제 웹 파일 재생성 | 공통 수요 168행과 A·B1 각 168행, 기존 87,323바이트와 완전히 일치 |
| 24시간 경과 | 23번 행 종료 시 연료 A 0L, B1 2,317.93L. 다음 24번 구간 미공급량 A 487.27kWh, B1 0kWh |
| 첫 공급 부족 | A 24.0시간, B1 약 48.9시간. 같은 초기 연료에서 약 24.9시간 차이 |
| 실패 시 파일 보호 | 잘못된 JSON, Python 경로 오류, 공개하지 않는 B2의 요약 불일치에서 기존 파일 보존. 오래된 파일은 검증 전용 명령에서 실패하고 갱신 후 일치 |
| 자동 검사 | 연구 관련 테스트 176개, 웹 테스트 22개 통과. TypeScript 검사와 정적 빌드 성공. 기존 MapLibre 번들 크기 경고 유지 |

[변환 테스트](../../../web/tests/export.test.mjs)는 공개할 수 있는 합성 입력으로 오류와 파일 보호 동작을 재현한다. 실험 수치와의 대조는 별도로 연구 환경을 사용했다.

## 6. 문제가 생기면

| 메시지 또는 증상 | 확인할 내용 |
|---|---|
| 연구 저장소의 최상위 폴더를 지정하라는 메시지 | 절대 경로와 해당 폴더의 `src/simulation/joint_inputs.py` 유무 |
| Python 모듈 또는 파일 누락 | 활성 환경, 연구 저장소 의존성, 원자료 준비 여부. 빠진 수치를 0으로 채우지 않는다. |
| 전체 v1 명세 불일치 | 출력된 필드 경로, 누락·추가된 키, 자료형, 사례 길이, 설비와 대표일 설정 |
| 특정 사례·조건·시간의 검증 실패 | 해당 행과 직전 잔량, kW와 kWh, 차단 상태 및 요약 기준 |
| 공개본이 없거나 계산과 다름 | 입력 변경과 출처를 먼저 검토한다. 의도한 변경이면 갱신한 뒤 일치 검사와 웹 테스트를 반복한다. |

## 7. 공개 범위와 다음 단계

출처는 승인한 항목만 넣는다. 원본 행, 내부 커밋, 실제 좌표, 개인 경로, 전체 v1과 미공개 조건은 정적 빌드에서 제외한다. 계산 검증은 입력 자체의 대표성이나 재배포 권한까지 확인하지 않는다. STEP 14-7에서 사례 선택을 추가할 때는 공개 가능한 필드, 사례별 시간 범위와 B2 외부 충전량 표시를 다시 검토한다.
