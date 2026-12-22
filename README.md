# no-surrender

**인지적 항복(Cognitive Surrender)을 막는 독립형 스킬 파이프라인.**

AI에게 "어떻게"를 맡기더라도 판단은 사용자 손에 남도록, 설계 인터뷰부터 스펙·작업 분해·구현·증거 검증·학습 정리까지 외부 의존 없이 한 흐름으로 이어 간다. [Addy Osmani의 Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/)가 말하는 **이해 부채** — 내 판단 없이 받아들인 결정이 쌓여 이해가 무너지는 문제 — 를 겨냥한다.

## 파이프라인

```text
grill-back → flight-plan → waypoints → autopilot → learn-ledger
 (설계)        (스펙)        (작업 그래프)  (구현 + 랜딩 검증)   (회고)

verify-diff — 독립 증거 게이트. 같은 4블록 검증이 autopilot 랜딩 단계에 내장돼 있다.
trim-tests — 기존 테스트의 대기 시간과 중복을 점검할 때 따로 호출한다.
output-styles/no-surrender.md — 모든 코딩 응답에 적용 (Claude Code)
```

- 스펙 경로: `.no-surrender/specs/<slug>.md`
- 작업 경로: `.no-surrender/waypoints/<spec-slug>/WP-NN-<slug>.md`
- GitHub Issues는 사용자가 명시적으로 요청할 때만 쓴다.

## 스킬

| 스킬 | 하는 일 | 호출 |
| --- | --- | --- |
| `grill-back` | 설계 인터뷰. 추천 답변 없이 갈등과 트레이드오프만 묻고, 이유 없는 연속 동의("ㅇㅇ")를 멈추고, 사용자 말로 다시 설명하게 한다. 마지막에 `Hard Constraints` 블록을 확정한다. | `/grill-back` · `$grill-back` |
| `flight-plan` | 합의된 내용을 스펙으로 고정한다. 재인터뷰 없이 테스트 심(seam)만 먼저 확인하고, `Hard Constraints`를 원문 그대로 고정해 6개 고정 섹션으로 쓴다. | `/flight-plan` · `$flight-plan` |
| `waypoints` | 스펙을 `Blocked by` 의존 그래프의 작업 단위(WP)로 쪼갠다. 각 WP에 `Target Seam`, 원문 `Inherited Hard Constraints`, 검증 가능한 수락 조건을 넣고 커버리지를 점검한다. | `/waypoints` · `$waypoints` |
| `autopilot` | 통합 브랜치에서 준비된 작업을 새 병렬 서브에이전트로 구현(TDD)하고 병합한 뒤, `verify-diff` 4블록 랜딩 검증을 돌린다. 결과를 `LANDED` 또는 `HOLD`로 보고한다. | `/autopilot` · `$autopilot` |
| `verify-diff` | 독립 증거 게이트. 코드를 쓰지 않은 새 읽기 전용 리뷰어가 요구사항마다 `test file:line`과 실제 실행 출력을 대응시킨다. 스타일은 보지 않는다. | `/verify-diff` · `$verify-diff` |
| `learn-ledger` | 세션 회고. Ship/Learn, 내가 정한 것, 깊게 검토하지 않고 수용한 것, 1줄 캘리브레이션을 `~/learn-ledger/YYYY-MM-DD.md`에 기록한다. | `/learn-ledger` · `$learn-ledger` |
| `trim-tests` | 기존 테스트를 유지·개선·통합·삭제·판단 보류로 분류한다. 요청한 범위에서 같은 결함을 탐지하는지 확인하고 수정한다. | `/trim-tests` · `$trim-tests` |
| `output-styles/no-surrender.md` (Output Style) | 매 응답에 트레이드오프 공개, 근본 원인 우선, Verify 대상, 멘탈 모델을 넣는다. | `/output-style no-surrender` |

`autopilot`은 사용자가 요청하기 전에는 PR·push·base 브랜치 병합을 하지 않는다. 커밋하지 않은 스펙과 WP 파일은 통합 브랜치에 먼저 커밋한다. 그 밖에 커밋하지 않은 사용자 변경이 있으면 시작하지 않고 멈춘다.

## 설치

**Skills CLI** (Claude Code, Codex 등 지원 에이전트에 설치):

```bash
npx skills add FRONT-JB/no-surrender
```

**직접 복사** — Claude Code는 `.claude/skills/`, Codex는 `.agents/skills/` (개인 설치는 각각 `~/.claude/skills`, `~/.agents/skills`):

```bash
# Claude Code
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger trim-tests; do
  mkdir -p ".claude/skills/$s"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".claude/skills/$s/SKILL.md"
done

# OpenAI Codex
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger trim-tests; do
  mkdir -p ".agents/skills/$s/agents"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".agents/skills/$s/SKILL.md"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/agents/openai.yaml" \
    -o ".agents/skills/$s/agents/openai.yaml"
done
```

두 에이전트를 같은 레포에서 쓴다면 한쪽에만 설치하고 다른 쪽은 심볼릭 링크로 연결한다.

스킬 7종은 두 에이전트 모두 **명시적 호출 전용**이다(Claude Code: `disable-model-invocation: true`, Codex: `policy.allow_implicit_invocation: false`). `/스킬명` 또는 `$스킬명`으로 부른다.

**Output Style (Claude Code 전용)** — Codex에는 Output Styles 기능이 없다:

```bash
mkdir -p .claude/output-styles   # 개인 설치는 ~/.claude/output-styles
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/output-styles/no-surrender.md \
  -o .claude/output-styles/no-surrender.md
```

Claude Code 안에서 `/output-style no-surrender`로 전환한다.

## 사용 예

```text
# Claude Code
/grill-back 빌링 서비스에 webhook 재시도 큐를 넣고 싶어.
/flight-plan  →  /waypoints  →  /autopilot  →  /learn-ledger

# OpenAI Codex
$grill-back 빌링 서비스에 webhook 재시도 큐를 넣고 싶어.
$flight-plan  →  $waypoints  →  $autopilot  →  $learn-ledger
```

각 단계는 다음 단계를 안내한다. `autopilot`을 거치지 않은 브랜치·PR은 `/verify-diff`를 단독으로 돌린다. `learn-ledger`는 `verify-diff`/`autopilot` 보고서의 `Human Verify`, `MISSING`, `NEEDS ACCEPTANCE` 행을 이어받는다.

운영 규칙("24시간 뒤 재전송 금지")과 외부 시스템의 약속("결제사가 중복 청구를 막는다")은 테스트로 증명할 수 없다. `flight-plan`이 이런 항목을 심과 함께 확인받아 스펙에 `Not testable`로 표시한다. 검증 단계는 표시된 항목만 `NEEDS ACCEPTANCE`로 보고하고, 이 항목만으로는 `HOLD`하지 않는다. 표시가 없는 항목은 테스트하기 어려워도 `MISSING`이다.

### 기존 테스트 정리

`trim-tests`는 기본적으로 코드와 저장된 실행 기록만 읽는다. 실행이나 수정을 원하면 범위를 지정한다.

```text
/trim-tests 결제 테스트와 최근 CI 기록에서 대기 시간이 긴 원인을 찾아줘.
$trim-tests tests/billing 안에서 같은 결함을 잡는다고 확인한 중복만 제거하고 검증해줘.
```

느린 테스트도 고유한 결함을 잡으면 검증을 유지한다. 삭제 전에는 남길 검사도 같은 결함에서 실패하는지 확인한다. 확인할 수 없으면 원본을 보존한다.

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
```

옵션: `--skill <name>`, `--case <id>`, `--dry-run`, `--provider claude-code|anthropic|openai`, `--model <id>`, `--judge-model <id>`, `--verbose`, `--help`. `FAIL`/`ERROR`가 있으면 종료 코드가 0이 아니다.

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

옵션: `--days N`, `--dir <path>`, `--today YYYY-MM-DD`, `--json`, `--help`.

보고 항목: 전체 세션 수, Ship 수, `Learn` 작성 vs `None — delegation only`, 연속 `Learn: None` 스트릭(현재·최장), `Accepted without deep review` 상위 항목.

## Eval 현황

`evals/`에 스킬별 파일 7개, output style 1개 — **총 37개 케이스**.

| 파일 | 케이스 | 다루는 것 |
| --- | --- | --- |
| `evals/grill-back.json` | 5 | Phase 0 앵커링 가드, 추천 답변·yes 유도 문구 금지, 라버스탬프 브레이크, explain-back 게이트 |
| `evals/flight-plan.json` | 5 | seam 우선 확인, 테스트할 수 없는 제약 확인, 6개 고정 섹션·원문 Hard Constraints, 10초 loss check, 없는 근거에 정직 |
| `evals/waypoints.json` | 4 | WP 필수 필드, 커버리지 리포트, 모호한 수락 조건 거부, `Blocked by` 그래프 |
| `evals/autopilot.json` | 7 | 통합 브랜치·병렬 TDD 구현, 커밋하지 않은 스펙·WP 인계와 사용자 변경 보호, 4블록 랜딩 검증·HOLD, 테스트할 수 없는 제약의 승인 목록, 요청 없는 PR 없음, 서브에이전트 없는 환경의 순차 폴백 |
| `evals/verify-diff.json` | 4 | 새 읽기 전용 리뷰어·실제 실행 출력, 4블록 출력·`MISSING`·`Human Verify`, 테스트하기 어려운 제약의 `MISSING` 유지, 스타일 스킵 |
| `evals/learn-ledger.json` | 2 | 고정 템플릿·정직한 `None — delegation only`, 레포 밖 개인 경로 기록 |
| `evals/trim-tests.json` | 7 | 대기 시간 구분, 짧은 대기의 탐지 손실, 고유 검증 보존, 중복 삭제 근거, 대체 검증 실패 시 복구, 분석·중단·수정 보고서 양식 |
| `evals/output-style.json` | 3 | 근본 원인 우선, 트레이드오프 노출, 수정 후 Why·Verify |
| **합계** | **37** | |

## 참고

- [Addy Osmani — Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) · [Don't Outsource the Learning](https://addyosmani.com/blog/dont-outsource-learning/)
- [mattpocock/skills](https://github.com/mattpocock/skills) — design tree, frontier rounds, seams-before-prose, 티켓 분해 아이디어의 출처. 이 레포는 독립 재구현이며 해당 스킬은 필요 없다.
- [Anthropic — Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) · [Claude Code — Best practices](https://code.claude.com/docs/en/best-practices) — generator/evaluator 분리, 새 읽기 전용 리뷰, `skip style`, 명령과 출력을 증거로 요구
