# STEP 14-12 · 오프라인 실행과 시연 복구

[이슈 #1](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/1) · [작업 브랜치](https://github.com/SignalForge-TechLab/signalforge-simulator/tree/feature/1-outage-comparison) · [이전 단계](../14-11/README.md) · [목록](../README.md)

2026-12-30 · 브랜치 구현·검증 완료 · PR 생성 전

두 저장소의 로컬·원격 main 일치를 확인했다. 웹 main은 `bf585e5`이며 STEP 14-7의 `ee36a0c`에서 이어서 작업했다.

## 목표와 구현

인터넷이나 서버가 없는 환경에서 한 파일로 실행하고 시연을 다시 시작할 수 있게 한다.

[build-offline.mjs](../../../web/scripts/build-offline.mjs)는 Vite로 앱과 지도를 하나의 스크립트로 묶고 CSS, 허용한 JSON, 정적 지도, 지도 라이선스를 넣는다. 예상하지 못한 에셋이 있으면 생성을 중단한다. 일반 정적 사이트 빌드와 출력 폴더를 분리했다.

## 재현 방법

1. 개발 환경에서 최초 한 번 Node.js 22.13 이상으로 `npm --prefix web ci`를 실행한다. 의존성 설치에는 네트워크가 필요할 수 있다.
2. `npm --prefix web run build:offline`으로 `web/dist-offline/SignalForge.html`을 생성한다. 데이터나 코드를 바꾸면 다시 만든다. 이 폴더는 Git 추적 대상에서 제외한다.
3. `npm --prefix web run test:browser`와 `npm --prefix web run test:map`으로 설치된 Chrome에서 확인한다. 다른 Chromium 실행 파일은 `CHROME_PATH` 환경 변수로 지정한다. 기존 서버 검사는 `DEMO_URL`에 로컬 주소를 지정한다. 화면을 저장하려면 `SCREENSHOT_DIR`을 저장소 밖 절대 경로로 지정한다.
4. 시연 PC에서는 해당 HTML 하나를 Chrome으로 연다. 정보 버튼의 **첫 화면으로 돌아가기**로 카메라, 시설, 실험, 시간과 속도를 초기화한다. 현재 [STEP 14-16](../14-16/README.md)에서는 테마도 자동으로 초기화한다. 아래 표는 14-12 당시의 검증 기록이다.

## 검증 결과

| 조건 | 기대값 | 확인값 | 판정 |
|---|---|---|---|
| 네트워크 차단 | 지도와 데이터 재생 | HTTP 요청 0건 | 통과 |
| WebGL 비활성화 | 정적 지도와 버튼 | 이미지 디코딩, 시설 선택과 25시간 이동 | 통과 |
| 모바일·태블릿·PC | 가로 넘침 없음 | 폭 320·390·768·851·1024·1280px 확인, 기본 1440px | 통과 |
| 재시작 | 첫 사례, 24시간, 1배속 | 야간 테마 유지와 초기 화면 복귀 | 통과 |

## 공개 범위와 한계

[출처와 사용 범위](../../../DATA_SOURCES.md)를 확인한 [공개용 계산 결과](../../../web/public/data/comparison.v2.json)만 사용한다. 원본 자료와 개인 경로는 포함하지 않는다.

출처 사이트 방문은 인터넷이 필요하다. 브라우저의 로컬 스크립트 차단 정책 또는 모바일 파일 미리보기 앱에서는 작동이 제한될 수 있다. 일반 빌드의 dist/index.html은 정적 서버용이다.

[다음 단계](../14-13/README.md)
