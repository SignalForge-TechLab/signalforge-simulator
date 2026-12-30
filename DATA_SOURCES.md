# 공개 자료와 출처

[v1 명세](contracts/simulation.v1.schema.json)는 계산 환경의 전체 형식을 설명합니다. STEP 14-7에서는 다섯 가상 사례의 세 조건을 [웹용 결과](web/public/data/comparison.v2.json)로 공유합니다. 원본 CSV, 노트북, 계산 저장소 이력과 실제 시설 위치는 포함하지 않습니다.

- 실험 5개, 외부망 상태를 포함한 공통 수요 528행, A·B1·B2의 운전 결과 각 528행입니다. 시간별 시설 수요는 아래 BDG2의 가공 자료로, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)을 적용합니다. 복제하거나 가공해 공유할 때 저작자, 출처, 변경 및 동일조건 표시를 유지하세요.
- 파일의 `sources`에 원저작자, 원자료 링크와 가공 정보를 기록했습니다. 오른쪽 위 정보 버튼에서도 확인할 수 있습니다. 연속 정전 2개는 가정입니다. 반복 정전 3개는 Energy Map의 무료 광역 정전 기록을 번역·가공해 구성했습니다. 달력 날짜를 제외하고 경과 시간별 외부 전력 공급 여부만 사용합니다. 특정 시설의 실제 정전 여부나 지속시간을 나타내지 않습니다.
- 운전 수치는 연구용 모의 결과입니다. 실제 부대 운영 정보, 정전 예보 또는 개별 시설의 공급 보장을 뜻하지 않습니다.

| 항목 | 출처와 사용 범위 |
|---|---|
| 정전 일정 | [DiXi Group · Energy Map](https://energy-map.info/en/datasets/0f8f9882-1fb2-47c6-81dc-31fbad914f16) 무료 우크라이나어 자료를 팀이 번역·집계했습니다. 반복 정전 사례의 시간 구성에 사용하며, 연속 정전은 별도 가정입니다. [이용약관 제6조](https://energy-map.info/en/terms-of-service)에 따라 자료 링크와 가공 사실을 유지합니다. |
| 가상 시설의 수요 | [Miller 외, Building Data Genome Project 2](https://doi.org/10.1038/s41597-020-00712-x)의 병원과 학교 시각별 값을 선별·정규화하고 가상 평균 수요에 맞춥니다. [원자료 이용 조건](https://github.com/buds-lab/building-data-genome-project-2/blob/9b97ccbe90096aff42ed4fd6493bf7ae692d7118/LICENSE)에 따라 해당 파생 수요 자료를 공유할 때 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)을 명시합니다. |
| 태양광 | [한국서부발전 태양광 발전 현황](https://www.data.go.kr/data/15025486/fileData.do)의 2023-06-30 파일에서 대표일을 선정하고 가상 설비 용량에 맞게 환산합니다. |
| 발전기 | [Generac MD400 사양서](https://www.generac.com/globalassets/products/business/stationary-generators/diesel-industrial-generators/spec-sheets/md400-400kw-diesel-generator-mps-specsheet.pdf#page=5)의 부하별 연료 소비량을 참고합니다. 제조사 사양과 가상 운전 가정을 구분합니다. |
| 지도 | [직접 생성한 도면](web/src/map/geometry.ts)을 가상 원점에 배치합니다. 외부 타일과 실제 시설 위치는 사용하지 않습니다. WebGL을 사용할 수 없을 때는 팀의 [기존 그림](web/src/map/district.webp)을 표시합니다. |
| 지도 도구 | MapLibre GL JS의 설치 버전에 포함된 LICENSE.txt를 [출처 대화상자](web/src/components/Header.tsx)에 연결해 빌드에 동봉합니다. |
| 시설 설명 | 군부대 500명, 종합병원 300병상, 대피소로 쓰는 고등학교 한 곳은 실험에서 정한 가정입니다. 시간별 수요와 일 최대값은 같은 웹용 결과에서 읽습니다. |

[자동 변환](docs/steps/14-7/README.md)은 계산 환경의 전체 v1을 검사한 뒤 각 실험의 시간표·수요·운전 흐름·수지·요약과 출처를 저장합니다. 내부 커밋, 원본 정전 행, 일사 원자료, 개인 경로는 내보내지 않습니다. 수치 검증이 자료의 재배포 조건까지 판단해 주지는 않습니다.

## 결과 파일이나 지도 자산을 추가·갱신할 때

1. 제공처, 버전, 변환 내용, 배포 가능 근거와 적용 범위를 기록합니다. 조건이 다른 자료를 한 라이선스로 묶지 않습니다.
2. 실제 좌표, 비공개 링크, 로컬 경로와 인증정보가 남지 않았는지 확인합니다. 공개 전 자료는 작업 폴더 밖에서 검토합니다.
3. `contracts/`의 형식, 시간 경계, 단위, 시설 합계와 공급량을 대조합니다. 출처는 화면과 결과 파일의 동봉 문서에서 모두 찾을 수 있게 합니다.
4. 같은 PR에서 `.gitignore`, `web/vite.config.ts`와 `web/tests/contract.test.mjs`를 함께 검토합니다. 승인된 파일만 배포하도록 설정하고 빌드 결과의 목록을 확인합니다.

Git에서 무시한 파일도 빌드 도구가 복사할 수 있어 Vite의 정적 폴더 복사를 끄고 필요한 결과 파일만 경로를 명시해 빌드합니다. `VITE_`로 시작하는 변수는 브라우저에서 볼 수 있으므로 인증정보를 넣지 않습니다.
