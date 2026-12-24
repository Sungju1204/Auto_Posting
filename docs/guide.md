# 팀 사용법

규칙의 정본은 `CLAUDE.md` 다. 여기는 처음 온 팀원이 5분 안에 시작하는 데 필요한 것만 적는다.

## 처음 한 번

```bash
git clone <레포 주소> && cd <폴더>
git config user.name            # 비어 있으면 설정한다. 태스크 담당자 이름으로 쓰인다
git config core.hooksPath .githooks   # Claude Code 를 쓰면 자동으로 켜진다
claude
```

`claude` 가 이 폴더를 신뢰할지 물으면 승인해야 훅과 명령이 켜진다.

## 하루 흐름

| 언제 | 무엇을 |
|---|---|
| 일을 시작할 때 | `/claim T3` 또는 `/task 로그인 화면에 에러 문구` |
| 작업 중 | 말로 시키면 된다. 끝난 조각은 Claude 가 커밋하고 push 한다 |
| 직접 올리고 싶을 때 | `/ship` |
| 남에게 부탁하거나 공용 파일을 바꿨을 때 | `/handoff` |
| 기획이 바뀌었을 때 | `/replan <무엇이 바뀌었나>` |
| 지금 상황이 궁금할 때 | `/status` |
| 발표·배포 전 | `/demo-check` |

handoff 는 상대가 세션을 새로 열 때 보인다. 급한 일은 메신저로 따로 알린다.

## 무엇이 충돌을 막나

| 장치 | 막는 것 |
|---|---|
| 기능 하나 = 폴더 하나 = 담당자 한 명 | 같은 파일 동시 수정 |
| `/claim` 이 바로 push | 같은 일을 둘이 함 |
| `docs/contract.md` + 목 먼저 | 상대를 기다리는 시간, 필드 이름 어긋남 |
| push 전 검사와 CI | 깨진 코드, 남은 충돌 표시, 키, 겹친 태스크 번호가 main 에 들어감 |
| `guard-bash` 훅 | 강제 push, `--no-verify`, `reset --hard`, `git add -A` |
| `guard-secrets` 훅 | API 키가 코드·문서에 써짐 |
| `session-start` 훅 | 남의 진행 상황을 모르고 시작함 |

## 검사 명령 바꾸기

`project.config.json` 의 `verify` 에 적은 명령이 push 할 때와 CI 에서 돈다. `setup` 은 CI 에서만 먼저 돈다.

```json
{ "name": "my-app", "setup": ["npm ci"], "verify": ["npm run build", "npm test"] }
```

`docs/` 와 루트의 `.md` 만 바뀐 push 는 빌드를 건너뛴다. 검사가 1분을 넘으면 push 를 미루게 되니, 느린 테스트는 빼고 CI 에 따로 둔다.

## Claude 없이 할 때

| 명령 | 손으로 하면 |
|---|---|
| `/claim T3` | `git pull --rebase` → `docs/tasks.md` T3 줄에 내 이름·`진행` → `git add docs/tasks.md` → `git commit -m "chore(T3): claim"` → `git push` |
| `/ship` | 파일별 `git add` → `git commit -m "feat(T3): ..."` → `git pull --rebase` → `git push` → tasks 줄을 `완료` 로 |
| `/handoff` | `docs/handoff/_template.md` 를 `YYYYMMDD-HHMM-<영문 제목>.md` 로 복사해 채운다 |
