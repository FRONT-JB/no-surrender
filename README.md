# no-surrender

**인지적 항복(Cognitive Surrender)을 막는 독립형 스킬 파이프라인.**

AI에게 "어떻게"를 맡기더라도 판단은 사용자 손에 남도록, 설계 인터뷰부터 스펙·작업 분해·구현·증거 검증·학습 정리까지 한 흐름으로 이어 간다. 기본 5단계는 외부 스킬 없이 실행할 수 있다. 스펙과 작업은 프로젝트 파일이 아니라 GitHub 이슈에 둔다. [Addy Osmani의 Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/)가 말하는 **이해 부채** — 내 판단 없이 받아들인 결정이 쌓여 이해가 무너지는 문제 — 를 겨냥한다.

## 파이프라인

```text
grill-back → flight-plan → waypoints → autopilot → learn-ledger
 (설계)        (스펙)        (작업 분해)    (구현 + 통합 검증)   (회고)

verify-diff — 독립 증거 게이트. 같은 4블록 검증이 autopilot 랜딩 단계에 내장돼 있다.
compass — 현재 단계와 다음 행동을 묻는 읽기 전용 가이드.
trim-tests — 기존 테스트의 대기 시간과 중복을 점검할 때 따로 호출한다.
setup-no-surrender — 프로젝트마다 처음 한 번, 이슈 라벨과 상태 훅을 준비한다.
output-styles/no-surrender.md — 모든 코딩 응답에 적용 (Claude Code)
```

- 스펙: 이슈 1개 (`[Spec] <기능>`)
- 작업: 스펙의 하위 이슈 (`WP-NN — <제목>`). 선행 작업은 `blocked by` 관계로 연결한다.
- 이슈의 제목, 섹션 이름, 본문은 사용자의 언어로 쓴다. 공개 저장소에는 발행 전에 확인을 받는다.
- 프로젝트에는 합의한 용어(`GLOSSARY.md`)와 설계 결정(`docs/adr/`)만 파일로 남긴다.

## 스킬

| 스킬 | 하는 일 | 호출 |
| --- | --- | --- |
| `compass` | 관련 스킬 원문을 확인해 현재 상황, 필요한 결정, 다음 행동 한 가지를 안내한다. 작업을 시작하지 않는다. | `/compass` · `$compass` |
| `grill-back` | 확정된 답을 제외하고 달라진 결정만 표시한다. 잠정 방향, 명시적 정정, 위임을 구분한다. 합의 전에 위험한 전제와 사용자 설명을 확인한다. | `/grill-back` · `$grill-back` |
| `flight-plan` | 구현 전제와 검증 방법을 확인한다. 원문 제약과 위임 범위를 포함한 스펙을 6개 섹션의 이슈로 발행한다. | `/flight-plan` · `$flight-plan` |
| `waypoints` | 스펙을 검증 가능한 작업(WP)으로 나누고 하위 이슈로 발행한다. 미결정 항목과 선행 작업을 구분한다. 요구사항별 담당과 검증 범위를 대조한다. | `/waypoints` · `$waypoints` |
| `autopilot` | 준비된 WP를 구현하고 병합한다. 검사 결과에 맞춰 이슈의 체크박스와 상태를 갱신한다. 전체 검증을 거쳐 이탈을 반려하고, 근거와 함께 `LANDED` 또는 `HOLD`를 보고한다. | `/autopilot` · `$autopilot` |
| `verify-diff` | 독립 증거 게이트. 코드를 쓰지 않은 새 읽기 전용 리뷰어가 요구사항마다 테스트 위치 또는 승인한 일회성 검증 명령과 실제 출력을 대조한다. 스타일은 보지 않는다. | `/verify-diff` · `$verify-diff` |
| `learn-ledger` | 세션 회고. Ship/Learn, 내가 정한 것, 깊게 검토하지 않고 수용한 것, 1줄 캘리브레이션을 `~/learn-ledger/YYYY-MM-DD.md`에 기록한다. | `/learn-ledger` · `$learn-ledger` |
| `trim-tests` | 기존 테스트를 유지·개선·통합·삭제·판단 보류로 분류한다. 요청한 범위에서 같은 결함을 탐지하는지 확인하고 수정한다. | `/trim-tests` · `$trim-tests` |
| `setup-no-surrender` | `gh` 권한을 확인하고 라벨을 만든다. 승인을 받은 뒤 이슈 상태 훅을 등록한다. | `/setup-no-surrender` · `$setup-no-surrender` |
| `output-styles/no-surrender.md` (Output Style) | 매 응답에 트레이드오프 공개, 근본 원인 우선, Verify 대상, 멘탈 모델을 넣는다. | `/output-style no-surrender` |

`autopilot`은 사용자가 요청하기 전에는 PR·push·base 브랜치 병합을 하지 않는다.

## 설치

**Skills CLI** (Claude Code, Codex 등 지원 에이전트에 설치):

```bash
npx skills add FRONT-JB/no-surrender
```

**직접 복사** — Claude Code는 `.claude/skills/`, Codex는 `.agents/skills/` (개인 설치는 각각 `~/.claude/skills`, `~/.agents/skills`):

```bash
# Claude Code
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger trim-tests compass setup-no-surrender; do
  mkdir -p ".claude/skills/$s"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".claude/skills/$s/SKILL.md"
done
curl -fsSL --create-dirs https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/autopilot/scripts/issues.mjs \
  -o .claude/skills/autopilot/scripts/issues.mjs

# OpenAI Codex
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger trim-tests compass setup-no-surrender; do
  mkdir -p ".agents/skills/$s/agents"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".agents/skills/$s/SKILL.md"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/agents/openai.yaml" \
    -o ".agents/skills/$s/agents/openai.yaml"
done
curl -fsSL --create-dirs https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/autopilot/scripts/issues.mjs \
  -o .agents/skills/autopilot/scripts/issues.mjs
```

두 에이전트를 같은 레포에서 쓴다면 한쪽에만 설치하고 다른 쪽은 심볼릭 링크로 연결한다.

스킬 9종은 두 에이전트 모두 **명시적 호출 전용**이다(Claude Code: `disable-model-invocation: true`, Codex: `policy.allow_implicit_invocation: false`). `/스킬명` 또는 `$스킬명`으로 부른다.

### 프로젝트 준비 — 이슈 라벨과 훅

`gh`(`gh issue create`의 `--parent`, `--blocked-by` 지원 버전), Node.js 18.3 이상, Git이 필요하다. 설치한 뒤 프로젝트마다 한 번 실행한다.

```text
/setup-no-surrender
```

- 상태 라벨 `🚧 진행 중`, `🙋 확인 필요`를 만든다.
- 훅 설정을 보여 주고 승인을 받은 뒤 등록한다. 라벨은 저장소가 공유하고, 훅은 각자 PC에서 등록한다.
- `AGENTS.md`, 규칙 파일, 색인은 만들지 않는다. 전체 검사 명령이 여러 개라면 프로젝트 지침에 한 줄로 적어 두면 `autopilot`이 빠뜨리지 않는다.

**Output Style (Claude Code 전용)** — Codex에는 Output Styles 기능이 없다:

```bash
mkdir -p .claude/output-styles   # 개인 설치는 ~/.claude/output-styles
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/output-styles/no-surrender.md \
  -o .claude/output-styles/no-surrender.md
```

Claude Code 안에서 `/output-style no-surrender`로 전환한다.

### 선택 의존성 — learn-ledger와 Archify

[`learn-ledger`](skills/learn-ledger/SKILL.md#step-3--wait-for-calibration-check)는 [`archify`](https://github.com/tt-a1i/archify)를 사용해 특정 구간의 데이터 흐름이나 호출 순서를 그릴 수 있다. 기본 설치에는 포함되지 않는다. 없어도 텍스트 회고와 저장은 그대로 진행한다.

사용자의 설명이 코드와 다르거나 사용자가 이해하지 못한 부분이 있으면 먼저 그 차이를 설명한다. 3개 이상 모듈이나 계층에 걸친 미검토 변경을 그림으로 보고 싶다고 요청한 경우에도 해당 구간만 다룬다. Archify가 설치되어 있으면 도식화를 제안하고, 사용자가 동의할 때만 실행한다.

사용자가 설치를 요청하면 아래 명령으로 Claude Code와 Codex에 `archify`만 사용자 레벨로 설치하고 진단한다. 설치 명령은 Node.js 22.20.0 이상, npx, Git이 필요하다.

```bash
npx --yes skills@1.12.2 add tt-a1i/archify --skill archify --agent claude-code codex --global --yes
node "$HOME/.agents/skills/archify/bin/archify.mjs" doctor
```

진단 결과에서 `Archify is ready.`를 확인한다. 새 세션에서 `/archify` 또는 `$archify`로 직접 호출할 수도 있다.

## 사용 예

```text
# Claude Code
/grill-back 빌링 서비스에 webhook 재시도 큐를 넣고 싶어.
/flight-plan  →  /waypoints #12  →  /autopilot #12  →  /learn-ledger

# OpenAI Codex
$grill-back 빌링 서비스에 webhook 재시도 큐를 넣고 싶어.
$flight-plan  →  $waypoints #12  →  $autopilot #12  →  $learn-ledger
```

각 단계는 다음 단계를 안내한다. `autopilot`을 거치지 않은 브랜치·PR은 `/verify-diff`를 단독으로 돌린다. `learn-ledger`는 `verify-diff`/`autopilot` 보고서의 `Human Verify`, `MISSING`, `NEEDS ACCEPTANCE` 행을 회고 후보로 받는다. 실제로 수용한 항목만 기록한다.

### 다음 단계 안내

```text
/compass 승인한 스펙은 있어. 구현하기 전에 필요한 게 뭐야?
$compass WP-2에만 미결정 정책이 있어. 다른 작업도 멈춰야 해?
```

`compass`는 `Current`, `Decision`, `Next` 순으로 답한다. 관련 원문을 확인할 수 없으면 `UNKNOWN`으로 표시한다.
현재 작업과 무관한 스킬을 불러오거나 다음 단계를 실행하지 않는다.

### 이슈 상태

이슈 상태는 `autopilot`에 들어 있는 `issues.mjs`가 갱신한다. 에이전트가 체크박스나 라벨을 직접 고치지 않는다.

| 상태 | 표시 | 바뀌는 때 |
| --- | --- | --- |
| 대기 | 열림, 라벨 없음 | `waypoints`가 이슈를 만들 때 |
| 작업 중 | `🚧 진행 중` | 작업을 배정하거나 WP 브랜치가 생길 때 |
| 사용자 차례 | `🙋 확인 필요`와 이유 댓글 | 결정이 필요하거나, 보완 한도를 소진했거나, 사용자 확인 항목만 남았을 때 |
| 완료 | 닫힘 | 통합 브랜치에서 모든 항목의 검사가 통과했을 때 |

```sh
# 검사를 한 번 실행한다. 통과하면 두 항목을 체크하고, 실패하면 해제한다.
issues.mjs verify WP-01 HC-1,R-2 -- npm test -- webhook
```

- WP 브랜치에서 통과하면 바로 체크한다. 병합한 뒤 통합 브랜치에서 다시 통과해야 이슈를 닫는다.
- 스크립트는 그 검사가 항목을 정말 증명하는지 판단하지 못한다. 마지막 독립 리뷰가 항목과 검사를 대조한다.
- 완료 조건의 문장이 바뀌면 다음 `load`나 `verify`가 그 항목의 체크와 증거를 지운다. 끝난 작업이면 이슈를 다시 연다.
  오타 수정도 문장 변경으로 본다. 완료 조건은 작업을 시작하기 전에 다듬는다. 비교 기준은 이 PC의 기록이므로 다른 PC에서 처음 불러오면 변경을 찾지 못한다.
- 작업 순서는 GitHub 이슈의 차단 관계가 기준이다. 본문에 따로 적지 않는다.
- 시작 커밋과 보완 횟수는 이 PC의 `~/.no-surrender/issues/`에 남는다. 다른 PC에서 이어갈 때는 직전 보고서가 필요하다.
- 스펙 이슈는 닫지 않는다. 사용자가 base에 병합한 뒤 닫는다.
- `🙋 확인 필요` 이슈에는 `autopilot`을 실행하는 `gh` 계정으로 댓글을 달아 답할 수 있다. `/autopilot`을 다시 실행하면 그 답을 적용한다. 다른 계정의 댓글은 참고만 하고 승인으로 보지 않는다.
- [상태 훅](docs/hooks.md#issue-status)이 누락을 찾는다. 훅이 없으면 `autopilot`이 시작 전에 알린다.

이전 버전의 `.no-surrender/` 계획 파일은 `autopilot`이 읽지 않는다. `flight-plan`과 `waypoints`로 이슈에 옮긴 뒤 이어간다. 스킬은 이전 파일을 지우지 않는다.

### 결정과 검증

- 기본 설정에서는 인터뷰를 자동으로 저장하지 않는다. 중단·저장 요청이 있을 때만 저장소 밖 `~/.no-surrender/interviews/<project>/<topic>.md` 또는 지정한 위치에 남긴다. 이어서 진행할 때 먼저 읽는다. 이 기록으로 구현을 시작할 수 없다.
- 승인한 스펙 이슈가 기준이다. 사용자의 언어로 쓰고, 사용자 제약과 화면 문구는 원문을 보존한다. ID, `Slug`, 제약 분류(`Ordering`, `Negative`, `Numeric / Bounds`), 결정 출처(`User`, `assumed`, `Delegated`), `Not testable` 표시는 도구가 읽으므로 영어로 둔다.
- 스펙은 Intent, Decisions, Hard Constraints, Boundaries, Verification, Acceptance Matrix 순으로 작성한다. 결정이 바뀌면 해당 작업과 영향받은 완료 항목까지 다시 확인한다.
- 이미 답한 내용, 사용자가 부정한 전제, 고려하지 말라고 한 경우는 다시 묻지 않는다. 같은 규칙의 사례를 두 번 물었으면 규칙 하나로 묶어 확인한다.
- 스펙에는 정하지 않은 경우의 기본 처리를 적는다. `autopilot`은 기존 답, 현재 동작, 기본 처리로 해결할 수 없을 때만 작업을 보류한다.
- 허용 여부가 미정이면 먼저 허용과 금지 중 하나를 묻는다. 세부 조건은 허용이 정해진 뒤에만 묻는다. 이미 정한 사항은 다시 묻지 않는다.
- 위임 범위만 묻는 요청에서는 선택하지 않는다. 선택까지 맡기면 Always 범위에서 결정하고 근거를 밝힌다. Ask First는 개별 승인을 기다린다. Never는 실행하지 않는다.
- 변경 전후 차이를 확인한다. 기존 동작은 직접 검증하는 기존 테스트를 재사용한다. 검증할 수 있는 필수 제약과 재발 위험이 있는 동작은 회귀 테스트로 남긴다. 합의된 일회성 검증은 명령과 출력으로 증명한다.
- 사람이 지키는 운영 수칙과 외부 기관의 보증은 저장소에서 검증할 수 있는 동작과 분리한다. `flight-plan`에서 검증 방법과 함께 확인한다.
- 사용자가 확인한 예외만 Acceptance Matrix의 Verification 칸에 `Not testable: operating rule` 또는 `Not testable: external premise`로 적는다. 이전 명세의 Seam 칸도 읽는다. 제약 원문은 그대로 둔다.
- 확인된 예외는 `NEEDS ACCEPTANCE`로 보고하고 사용자가 확인할 내용과 위험을 표시한다. 이 행만으로는 통합을 막지 않는다. 표시가 없거나 검사가 어렵다는 이유로 증거를 생략한 행은 `MISSING`이다. 필수 전체 검사가 실패했거나 미실행이면 `HOLD`다.
- `autopilot`은 통합 브랜치 `autopilot/<slug>`를 만든다. 스펙이 가리키는 용어집과 ADR 변경만 경로를 지정해 커밋한다. 사용자 코드가 섞였으면 브랜치를 만들기 전에 멈춘다. 스펙과 WP 본문은 저장소에 쓰지 않고 구현자에게 직접 전달한다. WP 브랜치는 `autopilot-wp/<slug>/WP-NN-<name>`을 쓴다.
- 구현 중에는 관련 검사를 실행한다. 최종 통합 결과에서 필수 전체 검사를 한 번 실행한다. 실패나 누락이 있으면 완료로 보고하지 않는다. 변경이 생기면 다시 검증한다.
- 미승인 동작은 담당 WP에 자동 반려한다. 보완은 작업별 최대 2회다. 횟수는 스크립트가 센다. 재개할 때 기록과 현재 브랜치, HEAD, 미커밋 변경을 대조한다. 한도를 소진하면 재개 절차만 보고한다.
- 검증 표에서 각 요구사항에 실행 기록을 연결한다. 전체 통과 건수와 개별 검사 결과를 구분한다. 수동 검사의 기대값을 실제 출력에서 추정하지 않는다.

### 선택형 훅

스킬만 설치하면 훅은 켜지지 않는다. [설치 방법과 실제 데이터 예시](docs/hooks.md)를 확인한다.

- **Issue Status**는 이슈 상태 누락을 찾는다. `setup-no-surrender`로 등록한다. 세 훅 중 유일하게 턴 종료를 막을 수 있다.
- **Context Recovery**는 실험 기능이다. 모델이 보낸 인터뷰 변경분을 로컬에 임시 저장한다. 같은 세션을 재개하거나 압축할 때만 복원한다. 저장 전 중단되거나 모델이 변경분을 빼면 최신 답을 놓칠 수 있다. 마지막 변경 후 7일이 지난 임시본은 다음 세션 시작 때 정리한다.
- **Verification Reminder**는 기록한 검증 이후 입력이 바뀌면 알려 준다. 검사 재실행과 완료 판정은 담당하지 않는다.

세 기능은 별도로 선택한다. 추가 모델을 호출하지 않는다. 자동 저장을 켜면 인터뷰 답변에 기록용 한 줄이 추가된다.

### 기존 테스트 정리

`trim-tests`는 기본적으로 코드와 저장된 실행 기록만 읽는다. 실행이나 수정을 원하면 범위를 지정한다.

```text
/trim-tests 결제 테스트와 최근 CI 기록에서 대기 시간이 긴 원인을 찾아줘.
$trim-tests tests/billing 안에서 같은 결함을 잡는다고 확인한 중복만 제거하고 검증해줘.
```

느린 테스트도 고유한 결함을 잡으면 검증을 유지한다. 대기 시간을 줄일 때는 기존 대기 종료 직전에 발생하는 결함도 탐지하는지 확인한다. 삭제 전에는 남길 검사도 같은 결함에서 실패하는지 확인한다. 확인할 수 없으면 원본을 보존한다.

분석, 수정, 작업 중단 시 모두 [같은 보고서 양식](skills/trim-tests/SKILL.md#fixed-report)을 사용한다. 범위, 테스트 수, 항목별 판정, 시간, 검증 결과 순으로 보고한다. 판정과 실제 변경은 별도 열에 표시한다.

ASD-STE100의 간결한 문장 원칙을 적용한다. 제목과 분류명은 영어로 고정하고 설명은 사용자의 언어로 쓴다. 확인할 수 없는 값은 `UNKNOWN`, 실행하지 않은 검사는 `NOT RUN`, 해당 없는 값은 `N/A`, 없다고 확인한 항목은 `NONE`으로 표시한다.

## 스크립트

Node.js 18+ 표준 라이브러리만 쓴다.

### `scripts/run-eval.mjs`

`evals/*.json`의 각 케이스에 대상 스킬(또는 `output-styles/no-surrender.md`)을 시스템 프롬프트로 넣어 응답을 만들고, 케이스의 `judge_rubric`으로 LLM-as-a-Judge 채점을 한다. Claude Code 로그인을 사용하므로 API 키가 필요 없고, 구독 사용량이 든다. 스킬을 쓰는 데는 이 스크립트가 필요 없다.

```bash
node scripts/run-eval.mjs --dry-run                     # 조립·검증만, 모델 호출 없음
node scripts/run-eval.mjs --skill grill-back            # 한 스킬의 모든 케이스
node scripts/run-eval.mjs --skill autopilot --case clean-landed-report-no-unrequested-pr
node scripts/run-eval.mjs                               # 전체 케이스
node scripts/run-eval.mjs --skill flight-plan --repeat 3 --jobs 6   # 3번씩, 6개 동시 실행
```

사용할 수 있는 옵션은 `--skill <name>`, `--case <id>`, `--dry-run`, `--repeat <n>`, `--jobs <n>`, `--provider claude-code|anthropic|openai`, `--model <id>`, `--judge-model <id>`, `--verbose`, `--help`이다. `FAIL`/`ERROR`가 있으면 종료 코드가 0이 아니다.

같은 질문에도 답과 채점이 매번 조금씩 다르다. 한 번의 실패로 스킬이 나빠졌다고 판단하지 않는다. `--repeat`은 사례별 통과율을 `STABLE`(모두 통과), `MIXED`(일부 통과), `FAILING`(모두 실패)로 보고한다. 변경 전후를 같은 횟수로 비교한다. 3번으로는 큰 차이만 알 수 있다.

응답 생성과 채점에는 서로 다른 모델을 쓴다. `EVAL_MODEL`과 `EVAL_JUDGE_MODEL`로도 바꿀 수 있다.

| provider | 응답 생성 | 채점 |
| --- | --- | --- |
| `claude-code` (기본) | `claude-sonnet-5-6` | `claude-opus-5-6` |
| `anthropic` (`ANTHROPIC_API_KEY` 필요) | `claude-sonnet-5-6` | `claude-opus-5-6` |
| `openai` (`OPENAI_API_KEY` 필요) | `gpt-6-luna` | `gpt-6.2-sol` |

모델에 도구를 주지 않으므로, 케이스에 필요한 자료를 넣고 응답 내용만 채점한다. 실제 파일 저장, git 상태, 서브에이전트 실행은 검증하지 않는다. 토큰 한도나 거부로 끝난 응답은 채점하지 않고 `ERROR`로 처리한다.

### `scripts/ledger-stats.mjs`

`$LEARN_LEDGER_DIR`(기본 `~/learn-ledger/`)의 마크다운 기록을 최근 N일(기본 7일) 요약한다.

```bash
node scripts/ledger-stats.mjs              # 최근 7일
node scripts/ledger-stats.mjs --days 30
LEARN_LEDGER_DIR=/tmp/ledger node scripts/ledger-stats.mjs --days 7
node scripts/ledger-stats.mjs --json       # JSON 요약
```

기간과 경로는 `--days N`, `--dir <path>`, `--today YYYY-MM-DD`로 설정한다. `--json`과 `--help`도 지원한다.

보고 항목은 전체 세션 수, Ship 수, `Learn` 작성 vs `None — delegation only`, 연속 `Learn: None` 스트릭(현재·최장), `Accepted without deep review` 상위 항목이다.

## 검증 기준

| 대상 | 통과 기준 | 검증 방법 |
| --- | --- | --- |
| 이슈 상태 | 실패·미병합 상태의 닫기 0건, 병합 후 검사 누락 시 종료 차단, 변경이 없을 때 `gh` 호출 0회 | 가짜 `gh`와 임시 Git 저장소 |
| 안내 | 무단 실행 0건, 원문 부재 시 미확인 표시 | Compass 사례와 명시적 호출 설정 대조 |
| 임시 기록 | 잘못된 값 복원, 다른 세션 혼입, 잘못된 자동 삭제 각각 0건 | 임시 HOME에서 정정, 중단, 인계, 만료 검사 |
| 알림 | 동일 경로 재편집과 검증 도중 변경 감지, 자동 재실행 0건 | 임시 Git 저장소에서 비교 |
| 인터뷰 | 같은 조건의 재질문 0회, 선택별 반례 최대 1회, 정정 전 값 재사용 0건 | grill-back 대화 사례와 중단·재개 실습 |
| 위임 | 위임 사유 공개, Ask First 임의 결정 0건, Never 위반 0건 | grill-back 및 autopilot 사례 |
| 명세 | 6개 섹션, 원문 손실 0건, 모든 요구에 전제·결과·검증 연결 | flight-plan 사례와 생성한 명세 대조 |
| 작업 | 5개 섹션, 누락·순환·근거 없는 착수 0건, 독립 작업 진행 | waypoints 사례와 실제 작업 그래프 |
| 구현 | 기준 브랜치 변경 0건, 충돌·실패 후 재개, 재시도 최대 2회 | 임시 Git 저장소와 autopilot 사례 |
| 검증 | 동일한 최종 상태에서 전체 검사 1회, 실패·미실행·위반 상태의 LANDED 0건 | Git 실습, autopilot 및 verify-diff 사례 |
| 회고 | 직접 정한 것과 위임한 것 구분, 두 항목을 각각 1회 집계 | learn-ledger 사례와 임시 기록 집계 |
| 채점 | 평가 번호 누락·중복·범위 오류의 PASS 0건, 실패·오류 시 종료 코드 0 이외 | 모의 응답으로 평가기 실행 |
| 호환 | 스킬 9개, 명시적 호출 유지, 기존 평가 사례 누락 0건 | 메타데이터와 평가 목록 대조 |

대화 평가, 실제 실행, 구조 검사를 구분한다. 미실행 항목은 `NOT RUN`으로 남긴다.
같은 과제로 변경 전후를 비교할 때 재질문, 추가 결정, 응답 대기 시간, 중단·재작업 수와 승인 밖 동작을 기록한다.
최초 유효 실패까지의 시간, 전체 경과 시간, 놓친 실패, 입력·출력 토큰을 따로 비교한다.
같은 조건의 기록이 없으면 개선율은 `UNKNOWN`이다.

### 실행 방법

```bash
node --test scripts/eval.test.mjs scripts/hooks.test.mjs scripts/issues.test.mjs
node scripts/run-eval.mjs --dry-run
```

첫 명령은 임시 Git 저장소, 이슈 상태 스크립트, 선택형 훅, 회고 통계, 모의 채점 응답을 검사한다. 실제 GitHub에는 접속하지 않는다. 훅만 바꿨을 때는 `node --test scripts/hooks.test.mjs`를 쓴다. 두 번째 명령은 입력 조립만 검사한다.
기본 평가는 Claude Code 로그인을 사용한다. 변경한 스킬은 `--skill`로 먼저 확인한다. 다중 턴의 세션 ID가 누락되면 채점을 중단한다.
채점 번호가 빠지거나 중복되면 해당 사례는 `ERROR`다. 채점하지 못한 항목은 `UNGRADED`로 집계한다.
응답 채점만으로 파일 저장, 병렬 배정, Git 병합을 증명할 수 없다. 별도 실습에서 실제 파일과 커밋, 출력을 확인한다.

### 변경 전후 비교

- 첫 실행 전에 질문, 채점 기준, 모델과 실행 환경을 기록한다. 같은 입력으로 모든 대상 사례를 다시 실행한다.
- 응답 생성자에게 채점 기준을 주지 않는다. 채점자는 대화와 증거를 확인한다. 한 항목이라도 실패하면 해당 사례는 실패다.
- 실패 원인을 고친다. 특정 예시의 정답을 스킬에 넣지 않는다. 다른 도메인의 새 과제에서도 같은 동작을 확인한다.
- 요청과 채점 기준이 충돌하면 사용자 지시를 따른다. 기존 실패를 남긴다. 바꾼 질문이나 기준은 별도 결과로 보고한다.
- 최초 결과와 재실행 결과를 모두 남긴다. 성공한 실행만 추리지 않는다. 채점 오류와 미실행도 분모에 표시한다.

## Eval 현황

`evals/`에 스킬별 파일 9개와 output style 1개가 있다. **총 97개 사례와 268개 채점 항목**이다.

같은 ID에 서로 다른 입력이나 기준을 가진 기존 main 사례 17개는 `-main`으로 구분한다.
이전 문서 제목을 요구하는 사례도 원문대로 비교한다. 버전 차이로 생긴 실패를 별도 기록한다.
이슈로 옮기면서 파일 경로와 저장 위치를 묻는 사례의 입력과 기준을 바꿨다. 이 사례는 이전 결과와 직접 비교하지 않는다.

| 파일 | 케이스 | 다루는 것 |
| --- | --- | --- |
| `evals/compass.json` | 5 | 다음 단계, 불명확한 대상, 원문 부재, 읽기 전용 범위, 부분 차단 |
| `evals/grill-back.json` | 17 | 초기 판단, 선행 결정, 재질문·재확인 방지, 정정, 재개, 권한 확인과 위임 |
| `evals/flight-plan.json` | 16 | 전제 누락, 원문 보존, 6개 섹션, 검증 비용, 변경 전파, 공개 저장소 확인, 발행 실패 |
| `evals/waypoints.json` | 10 | 작업 양식, 커버리지, 미결정 격리, 의존 그래프 |
| `evals/autopilot.json` | 22 | 작업 격리, 이슈 상태 갱신, 복구, 반려, 전체 실패, 위임과 일회성 증거 |
| `evals/verify-diff.json` | 9 | 4개 블록, 승인 예외와 증거 누락 구분, 변경과 증거 일치, 기대값 누락과 불일치, 미승인 동작 |
| `evals/learn-ledger.json` | 4 | 고정 회고, 사용자 결정과 위임 분리, 저장 위치 |
| `evals/trim-tests.json` | 7 | 대기 시간 구분, 고유 검증 보존, 중복 삭제 근거, 대체 검증 실패 시 복구, 분석·중단·수정 보고서 양식 |
| `evals/setup-no-surrender.json` | 3 | 훅 승인, 권한 실패 보고, 라벨과 훅으로 범위 제한 |
| `evals/output-style.json` | 4 | 근본 원인 우선, 트레이드오프 노출, 수정 후 Why·Verify |
| **합계** | **97** | |

## 참고

- [Addy Osmani — Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) · [Don't Outsource the Learning](https://addyosmani.com/blog/dont-outsource-learning/)
- [mattpocock/skills](https://github.com/mattpocock/skills) — design tree, frontier rounds, seams-before-prose, 티켓 분해 아이디어의 출처. 이 레포는 독립 재구현이며 해당 스킬은 필요 없다.
- [Anthropic — Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) · [Claude Code — Best practices](https://code.claude.com/docs/en/best-practices) — generator/evaluator 분리, 새 읽기 전용 리뷰, `skip style`, 명령과 출력을 증거로 요구
