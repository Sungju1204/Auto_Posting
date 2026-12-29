# 레포 규칙

> 모든 사람과 모든 에이전트(Claude Code · Codex · Cursor)가 따르는 유일한 규칙 문서. `AGENTS.md` 는 이 파일을 가리키기만 한다.
> 목표는 둘이다. **핵심 시나리오가 늘 돌아간다.** **여러 명이 동시에 밀어도 서로 깨뜨리지 않는다.**

## 1. 시작할 때 (매 세션)

1. `git pull --rebase` 부터 한다. SessionStart 훅이 진행 중 태스크와 나에게 온 부탁을 보여준다.
2. `docs/spec.md` 의 핵심 시나리오를 읽는다. 시나리오에 없는 기능은 만들지 않는다.
3. 코드를 고치기 전에 태스크를 잡는다. 표에 있으면 `/claim <id>`, 없으면 `/task <설명>`. 사용자가 명령 없이 "이거 만들어줘"라고 해도 같은 절차를 먼저 밟는다. 오타 수정처럼 5분 안에 끝나는 일은 태스크 없이 한다.

## 2. 파일 소유: 충돌을 막는 핵심

**기능 하나 = 폴더 하나 = 담당자 한 명.** 새 기능은 새 폴더로 만들고, 공용 라우터에 손으로 등록하지 않아도 붙게 한다.


| 위치 | 주인 | 규칙 |
|---|---|---|
| `src/features/script/` (F1 대본) · `src/features/video/` (F2 영상, Remotion 화면·토큰 포함) · `src/features/publish/` (F3 게시) | 태스크 담당자 | 담당자만 고친다. 새 명령은 그 폴더의 `commands.ts` 에 더하면 `src/cli.ts` 가 자동으로 붙인다 |
| `src/cli.ts` · `src/lib/` · `package.json` 의 `scripts` · `.github/workflows/` · `public/fonts/` | 공용 | 고치면 `/handoff` 를 남긴다 |
| `content/queue.json` | `schedule` 명령과 게시 Actions | 손으로 고치지 않는다 |
| `docs/contract.md` | 공용 | 기능 사이 약속의 정본. 여기부터 고치고 코드를 고친다 |
| 의존성 파일 (`package.json` 등) | 공용 | 의존성 변경만 단독 커밋하고 바로 push 한다 |

남의 기능 폴더를 고쳐야 하면 직접 고치지 말고 `/handoff` 로 부탁한다.

| 사람 | git user.name | GitHub |
|---|---|---|
| 임성주 | 임성주 | Sungju1204 |

`docs/tasks.md` 의 담당과 handoff 의 To 에는 **git user.name 을 그대로** 쓴다. 이름이 다르면 훅과 `/status` 가 본인을 못 알아본다.

## 3. 계약 먼저, 목(mock) 먼저

- 두 사람의 코드가 만나는 곳(API·공용 함수·데이터 모양)은 `docs/contract.md` 에 예시를 먼저 적고 push 한다.
- 제공하는 쪽은 예시를 그대로 돌려주는 목부터 올린다. 쓰는 쪽은 목에 붙여 바로 시작한다.
- 계약을 바꾸는 커밋은 `contract:` 로 시작한다.

## 4. 커밋·push

- **main 하나로 간다.** PR 을 기다리지 않는 대신 push 전 검사(`scripts/verify.mjs`)가 main 을 지킨다.
- **작업 단위가 끝나면 사용자에게 묻지 않고 `/ship` 절차로 커밋·push 한다.** 작업 단위는 태스크 하나 또는 따로 돌려도 되는 조각 하나다. 사용자가 올리지 말라고 했거나 검사가 실패하면 올리지 않는다.
- 커밋 하나에 변경 하나. 형식은 `<type>: <설명>` 또는 `<type>(T3): <설명>`. type 은 `feat` · `fix` · `contract` · `docs` · `chore` · `refactor` · `test` · `style`. commit-msg 훅이 검사한다.
- 파일은 이름으로 하나씩 `git add` 한다.
- 30분 넘게 push 안 한 변경은 충돌 위험이다. 작게 자주 올린다.
- 이미 push 한 커밋은 `git revert` 로 되돌린다. 히스토리를 고쳐 쓰지 않는다.

## 5. 기록: 말 대신 파일로 소통한다

| 파일 | 언제 | 형식 |
|---|---|---|
| `docs/tasks.md` | 태스크를 잡을 때·끝낼 때 | 표에서 자기 줄만 고친다 |
| `docs/handoff/` | 공용 파일·계약을 바꿨을 때, 부탁할 때, 하던 일을 넘길 때 | 한 건 = 새 파일 하나 (`/handoff`) |
| `docs/decisions.md` | 방향·기술을 고를 때 | 맨 아래에 한 줄: 시각 · 결정 · 이유 · 버린 안 |

시각은 `date '+%Y-%m-%d %H:%M'` 로 확인하고 쓴다.

## 6. 에이전트 행동 규칙

- **시나리오 우선.** 핵심 시나리오를 통과시키는 최소 코드만 쓴다. 추측으로 추상화나 설정 옵션을 만들지 않는다.
- **외과수술식.** 태스크와 무관한 코드와 포맷은 고치지 않는다.
- **에러를 삼키지 않는다.** 빈 `catch` 금지. 실패가 성공처럼 보이면 안 된다.
- **비밀값은 `.env` 에만.** 새 키는 `.env.example` 에 이름만 추가한다.
- **같은 에러를 3번 고쳐도 안 되면 멈춘다.** 태스크를 `막힘` 으로 바꾸고 원인을 적은 뒤 사람에게 묻는다.
- **안 해 본 것은 안 했다고 쓴다.** 확인하지 않은 일을 완료로 적지 않는다.
- 한 시간이 넘을 것 같으면 `planner` 에이전트로 먼저 쪼갠다.
- 사용자에게는 한국어로 보고한다. 파일·명령·식별자는 영문 그대로 둔다.

## 7. 명령

| 명령 | 하는 일 |
|---|---|
| `/kickoff <무엇을 만드는지>` | 프로젝트당 1회. 스펙·뼈대·계약·태스크를 만든다 |
| `/claim <id>` | 표에 있는 태스크를 잡고 바로 push 해 알린다 |
| `/task <설명>` | 표에 없는 새 일을 추가하고 바로 잡는다 |
| `/ship` | 검사 → 커밋 → rebase → push → 완료 표시 |
| `/handoff` | 인계나 부탁을 파일로 남긴다 |
| `/replan <변경>` | 기획 변경을 스펙·결정·태스크·계약에 반영한다 |
| `/review` | push 전 변경을 점검한다 |
| `/build-fix` | 빌드·테스트 에러를 하나씩 최소 수정한다 |
| `/demo-check` | 핵심 시나리오를 실제로 돌려 본다 |
| `/status` | 누가 무엇을 하는지, 무엇이 멈췄는지 본다 |

## 8. 실행


```bash
npm install                          # 처음 한 번
npm run look -- <id>                 # 모든 장면을 그림 한 장으로 본다 → out/<id>/look.png (영상은 안 만든다)
npm run make -- "콘셉트"              # 영상만 만든다 → out/<id>/
npm run check -- <id>                # 업로드·컨테이너까지만 (게시 안 함)
npm run post -- <id>                 # 실제 게시
npm run auto -- "콘셉트"              # 만들기 + 게시
npm run schedule -- <id> 2026-12-27  # 예약 (Actions 가 20:07 KST 쯤 게시)
npm run studio                       # Remotion 화면 미리보기 (목 대본)
npm test                             # 테스트
node scripts/verify.mjs              # push 전 검사 (push 할 때 자동 실행)
node scripts/status.mjs              # 진행 상황
```
