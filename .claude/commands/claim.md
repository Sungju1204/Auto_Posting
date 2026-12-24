---
description: 표에 있는 태스크를 잡고 바로 push 해 선점을 알린다
argument-hint: <태스크 id>
---

잡을 태스크: $ARGUMENTS

1. `git pull --rebase`. 커밋 안 한 변경 때문에 막히면 그 변경이 무엇인지 보고 `/ship` 할지 stash 할지 정한다.
2. `docs/tasks.md` 에서 그 줄을 본다.
   - 담당이 다른 사람이고 `진행` 이면 **멈추고** 알린다. 덮어쓰지 않는다.
   - 비고의 `의존:` 태스크가 끝나지 않았으면 알리고, 목으로 시작할 수 있는지 본다.
3. 그 줄만 고친다: 담당 = `git config user.name` 의 값 그대로, 상태 = `진행`.
4. `git add docs/tasks.md` → `git commit -m "chore(<id>): claim"` → `git push`.
   - push 가 거절되면 `git pull --rebase`. 옆줄이 바뀌어 충돌하면 **남의 줄은 원격 것, 내 줄은 내 것**으로 합친다. 그사이 남이 같은 태스크를 잡았으면 내 커밋을 버리지 말고 그 줄을 상대 것으로 두고 알린다.
5. 완료 기준과 관련 계약을 읽고, 손댈 파일과 순서를 3줄 이내로 보고한 뒤 바로 시작한다.
