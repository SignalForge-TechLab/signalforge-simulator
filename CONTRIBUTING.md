# SignalForge Simulator 협업 규칙

이슈 하나에 브랜치 하나와 PR 하나를 기본으로 합니다. 한 기능에 속한 여러 단계는 같은 브랜치에서 개발합니다. 단계마다 README에 검증 기록을 남기고 검토 가능한 단위에서 PR을 엽니다.

## 1. 진행 상태를 확인하고 이슈를 만듭니다

[열린 이슈](https://github.com/SignalForge-TechLab/signalforge-simulator/issues)에서 중복을 확인하고 [새 이슈](https://github.com/SignalForge-TechLab/signalforge-simulator/issues/new/choose)를 등록합니다. 목표, 작업 위치와 완료 기준을 적고, 팀이 맡은 작업의 담당자는 본인을 Assignees로 지정합니다. 공개 이슈에 개인 연락처, 비공개 자료나 원본 행을 붙이지 않습니다.

| 이슈 양식 | 라벨 | 브랜치 예시 | PR 제목 예시 |
|---|---|---|---|
| [Feature] | Feature | `feature/12-time-slider` | [Feature] 시간 이동 추가 (#12) |
| [Bug] | bug | `fix/13-end-hour` | [Fix] 마지막 시각의 조회 오류 수정 (#13) |
| [Modify] | modify | `modify/14-map-theme` | [Modify] 지도 테마 변경 (#14) |
| [Issue] | issue | `docs/15-data-sources` | [Docs] 출처 표시 기준 정리 (#15) |
| [Issue] | issue, analysis | `analysis/16-fuel-check` | [Analysis] 연료 잔량 검산 (#16) |

번호는 예시입니다. 이 저장소에서 받은 번호를 사용하세요. 오류는 기존 버그 이슈에서 수정합니다. 추가 분류에는 `data`, `visualization`, `documentation`, `accessibility`, `chore`를 씁니다. 발표나 실행을 막는 긴급 오류만 `hotfix`를 씁니다.

## 2. 매 STEP 시작 전 main을 최신화합니다

`git status -sb`로 미완성 작업을 확인합니다. 변경이 남았다면 현재 브랜치에서 먼저 보관합니다. [최근 병합 PR](https://github.com/SignalForge-TechLab/signalforge-simulator/pulls?q=is%3Apr+is%3Amerged+sort%3Aupdated-desc)을 확인한 후 아래 순서로 진행합니다.

```bash
git switch main
git pull --ff-only --no-prune origin main
git status -sb
git rev-parse HEAD origin/main
```

두 커밋이 같은지 확인합니다. 로컬 이력이 갈라졌다면 강제로 덮어쓰지 않습니다. 새 작업이면 `git switch -c feature/12-time-slider`로 시작합니다. 기존 작업이면 원래 브랜치로 돌아갑니다. 필요할 때 작업 브랜치에서 `git merge origin/main`으로 최신 내용을 반영합니다.

- 브랜치 형식은 `유형/이슈번호-영문-작업명`입니다. 번호에 #을 붙이지 않고 영문 소문자와 하이픈으로 씁니다.
- 유형은 `feature`, `fix`, `modify`, `analysis`, `docs`, `test`, `chore`, `hotfix`입니다. 별도 develop 브랜치는 두지 않습니다.
- GitHub에서 이슈의 Development에 작업 브랜치나 PR을 연결합니다. 원격에만 있는 브랜치는 `git fetch origin` 후 `git switch --track origin/브랜치명`으로 가져옵니다.

## 3. 검증하고 푸시합니다

공개 저장소에서는 **첫 푸시 전**에 이름과 이메일을 확인합니다. GitHub Settings → Emails에서 제공하는 noreply 주소를 이 저장소의 `git config --local user.email`에 설정할 수 있습니다. 공개 브랜치에 올린 파일은 PR을 열기 전에도 보일 수 있습니다.

저장소 루트에서 아래 순서로 검토합니다. 경로와 번호는 실제 작업으로 바꿉니다.

```bash
npm --prefix web run check
git status -sb
git add -- web/src/App.tsx
git diff --cached --check
git diff --cached
git commit -m "feat: 시간 이동 추가 (#12)"
git push -u origin feature/12-time-slider
```

커밋은 `유형: 한글 작업 내용 (#번호)` 형식입니다. `feat`, `fix`, `modify`, `data`, `analysis`, `viz`, `docs`, `test`, `refactor`, `chore`를 씁니다. 수치, 단위, 표시 기준을 바꾸면 테스트와 문서도 함께 고칩니다.

[자료 공개 기준](DATA_SOURCES.md)을 확인합니다. 공개 여부가 확정되지 않은 자료, 원본 CSV와 노트북, 계정 정보, 비공개 링크, 개인 경로는 올리지 않습니다. 이슈와 리뷰, 로그와 캡처에도 같은 원칙을 적용합니다.

## 4. PR과 병합

1. base를 `main`, compare를 작업 브랜치로 선택합니다. [PR 양식](.github/pull_request_template.md)에 맞춰 작업 유형, 이유, 검증 결과와 검토할 내용을 적습니다.
2. 완료되는 이슈는 본문에 `Closes #12`, 후속 작업이 남으면 `Refs #12`를 씁니다. PR 제목 끝의 번호는 이슈 번호입니다.
3. PR의 Assignees는 본인, Reviewers는 본인을 제외한 팀원으로 지정합니다. 작성자는 Files changed를 직접 확인합니다. 검토자는 Approve, Comment 또는 Request changes로 의견을 남깁니다.
4. 수정 요청은 같은 브랜치에 반영하고 다시 검토를 요청합니다. 최신 변경에 다른 팀원 한 명 이상이 승인하고 검증을 마치면 **Squash and merge**합니다. `main`에 직접 푸시하지 않습니다.
5. 병합과 연결 이슈의 상태를 확인하고 2절대로 로컬 `main`을 최신화합니다. **원격과 로컬 작업 브랜치를 모두 보존하고 다음 작업에 재사용하지 않습니다.**

## 5. 복구

`v0`는 이 웹 저장소의 초기 설정입니다. 태그를 옮기거나 공유 이력을 강제로 덮어쓰지 않습니다. 최신 `main`에서 먼저 차이를 비교합니다.

```bash
git fetch origin --tags
git diff v0 HEAD -- web/src/App.tsx
```

되돌릴 파일 전체를 확인한 후 복구 이슈를 등록합니다. 작업 트리가 깨끗한지 확인하고 새 브랜치에서만 복구합니다.

```bash
git switch -c fix/17-restore-app
git restore --source=v0 -- web/src/App.tsx
git diff -- web/src/App.tsx
npm --prefix web run check
```

해당 파일의 후속 변경도 사라질 수 있으니 필요한 부분만 선별합니다. 한 변경만 되돌릴 때는 그 병합 커밋을 `git revert`하는 방법도 검토합니다. 복구 역시 PR로 진행합니다.
