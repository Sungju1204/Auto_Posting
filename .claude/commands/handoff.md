---
description: 인계나 부탁을 docs/handoff/ 에 새 파일로 남기고 push 한다
argument-hint: [제목이나 부탁할 내용]
---

힌트: $ARGUMENTS

1. `date '+%Y%m%d-%H%M'` 로 시각을 확인하고, `git log --oneline -10` 과 `git status` 로 한 일을 모은다.
2. `docs/handoff/_template.md` 형식으로 `docs/handoff/<시각>-<영문-소문자-제목>.md` 를 **새로** 만든다. 기존 파일은 고치지 않는다. 필드마다 한두 줄로 쓴다.
3. **To** 에는 `CLAUDE.md` 사람 표의 git user.name 을 그대로 쓴다. 그 사람이 다음에 세션을 열면 본문이 보인다.
4. **Verified** 에는 실제로 확인한 것만 쓴다.
5. 그 파일만 add 하고 `docs: handoff <제목>` 으로 커밋한 뒤 `git pull --rebase` → `git push`.
6. 급한 부탁이면 메신저에 붙여 넣을 한 줄도 사용자에게 준다.
