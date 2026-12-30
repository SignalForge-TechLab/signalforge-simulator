# SignalForge Simulator

정전 중 가상 구역의 필수 전력을 얼마나 오래 공급할 수 있을까? 비상발전기만 쓰는 경우와 태양광·에너지저장장치(ESS)를 더한 경우를 같은 정전 일정과 초기 연료량에서 비교합니다.

**현재 단계 · STEP 14 웹 기반 구성**

시작 화면에서 세 운전 조건을 확인할 수 있습니다. 지도, 시간별 결과, 재생 기능은 구현 예정입니다. 공개본에는 실제 운전 결과나 원본 데이터가 들어 있지 않습니다.

[설계와 데이터 기준](docs/web-simulation.md) · [단계별 기록](docs/steps/README.md) · [자료 출처](DATA_SOURCES.md) · [협업 방법](CONTRIBUTING.md)

## 로컬에서 실행하기

Node.js 22.13 이상과 npm을 사용합니다. 저장소를 처음 받을 때 다음 명령을 실행합니다.

```bash
git clone https://github.com/SignalForge-TechLab/signalforge-simulator.git
cd signalforge-simulator/web
npm ci
npm run dev
```

터미널에 표시된 주소를 엽니다. 기본 주소는 [localhost:5173/signalforge-simulator/](http://localhost:5173/signalforge-simulator/)입니다. 실행 중단은 Ctrl+C입니다. 이미 설치했다면 `web/`에서 `npm run dev`만 실행하세요. 잠금 파일이 바뀌면 `npm ci`를 다시 실행합니다.

| `web/`에서 실행할 명령 | 확인할 내용 |
|---|---|
| `npm test` | v1 형식의 사례 길이, 운전 모드, 공개 파일 범위 |
| `npm run build` | TypeScript 검사와 `dist/` 정적 빌드 |
| `npm run check` | 테스트와 빌드 모두 실행 |
| `npm run preview` | 빌드한 결과를 로컬에서 확인 |

## 비교할 세 가지 조건

| 조건 | 공급 설비 | ESS 충전 |
|---|---|---|
| A | 비상발전기 | 미사용 |
| B1 | 비상발전기, 태양광, ESS | 태양광 |
| B2 | B1과 동일 | 태양광과 복전 중 외부 전력 |

필수 수요는 가상 군부대·종합병원·고등학교의 합계입니다. 공급 부족은 구역 합계로 판단합니다. 시설마다 실제로 언제 전기가 끊길지는 추정하지 않습니다.

## 구성

계산 환경에서 먼저 시간별 결과를 만든 뒤 검증과 공개 검토를 거칩니다. 웹은 승인된 결과를 읽어 같은 시점을 보여주는 구조입니다. 로컬 개발에 Python 서버나 API 키는 필요하지 않습니다.

```text
contracts/               웹과 계산 환경이 맞춰야 하는 JSON Schema
docs/                    설계, 단계별 작업 기록과 검증 방법
web/
├── public/data/         공개 검토를 마친 결과를 둘 자리
├── public/map/          가상 구역 지도 파일을 둘 자리
├── src/
│   ├── App.tsx          화면 조립
│   ├── simulation/      운전 조건, 향후 데이터 검증과 시점 조회
│   ├── map/             가상 지도 설계와 MapLibre 구현 위치
│   ├── components/      조건 설명과 비교 화면
│   └── styles/          공통 스타일
└── tests/               형식과 공개 범위 검사
.github/                 이슈 4종과 PR 양식
```

## 다음 작업

1. STEP 14-3에서 공개 가능한 입력을 연결하고 A와 B1의 24시간 경과 상태를 비교합니다.
2. STEP 14-4~5에서 가상 구역의 3D 지도와 주간·야간 전환을 구현합니다.
3. STEP 14-6 이후에는 검증된 결과를 받아 사례 전환, 시간 재생과 시설별 수요를 연결합니다. 상세 대시보드는 지도 시연 이후에 검토합니다.

변경을 시작하기 전에는 [진행 중인 이슈](https://github.com/SignalForge-TechLab/signalforge-simulator/issues)를 확인하고 최신 `main`을 기준으로 작업합니다. 시뮬레이터의 정식 웹 배포는 별도로 진행합니다.
