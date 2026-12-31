# STEP 14-15 · main 병합 후 GitHub Pages 자동 배포

[사이트 열기](https://signalforge-techlab.github.io/signalforge-simulator/) · [이슈 #3](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/3) · [워크플로](../../../.github/workflows/pages.yml) · [실행 목록](https://github.com/SignalForge-TechLab/signalforge-simulator/actions/workflows/pages.yml)

## 배포 기준

수동으로 빌드한 이전 배포본은 gh-pages 브랜치에 보존한다. 저장소의 Pages 게시 소스는 GitHub Actions, 배포 환경은 github-pages다. main 보호 규칙과 리뷰 절차를 유지한다.

| 작업 | 빌드 | 사이트 변경 |
|---|---|---|
| main 대상 PR | 테스트, 타입 검사, 빌드, 공개 파일 점검 | 없음 |
| main 병합으로 발생한 push | 같은 검사 | 성공 후 새 버전 게시 |
| Run workflow에서 main 선택 | 같은 검사 | 성공 후 같은 버전 재배포 |
| 다른 브랜치 수동 실행 | 같은 검사 | 없음 |

## 검증과 운영

1. 저장소 루트에서 Node.js 22.13 이상으로 `npm --prefix web ci`, `npm --prefix web run check`, `node web/scripts/check-pages.mjs` 순서로 확인한다.
2. [검사 스크립트](../../../web/scripts/check-pages.mjs)는 HTML, JS 두 개, CSS, 공개 JSON, 대체 지도, 라이선스까지 7개와 경로를 확인한다. 승인된 JSON과 빌드 안의 JSON은 바이트 단위로 같아야 한다. 새 파일이 필요하면 [자료 공개 기준](../../../DATA_SOURCES.md)을 검토한 뒤 허용 목록도 수정한다.
3. 빌드에는 읽기 권한만 준다. 배포 작업에서만 Pages 쓰기와 OIDC 토큰 권한을 부여한다. 분석용 저장소 및 비공개 데이터는 가져오지 않는다.
4. 병합 후 Actions에서 main 커밋과 build, deploy 성공을 확인한다. Chrome이 설치된 환경에서 `DEMO_URL=https://signalforge-techlab.github.io/signalforge-simulator/ npm --prefix web run test:browser`로 화면을 검증한다.

검증 실패 시 배포 작업은 건너뛴다. 일시 오류라면 최신 main에서 다시 실행한다. 코드 문제는 수정 PR 또는 원인 커밋을 되돌리는 PR로 처리한다. 이전 배포본으로 급히 복구할 때는 Pages 설정에서 보존한 gh-pages의 루트를 선택하고, 복구 후 Actions로 다시 지정한다. [GitHub Pages 공식 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
