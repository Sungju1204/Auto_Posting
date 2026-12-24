# AGENTS.md

이 레포의 규칙은 전부 `CLAUDE.md` 에 있다. **작업 전에 읽고 그대로 따른다.**

Claude Code 가 아닌 도구(Codex · Cursor 등)에서 달라지는 점만 적는다.

- 처음 한 번 `git config core.hooksPath .githooks` 를 실행한다. 커밋 형식 검사와 push 전 검사가 켜진다.
- `.claude/hooks/` 의 가드는 Claude Code 에서만 돈다. 아래는 스스로 지킨다.
  - `git push --force` · `git commit --no-verify` · `git reset --hard` · `git add -A` 금지
  - `.env` 와 API 키를 커밋하거나 코드에 쓰지 않는다
- 슬래시 명령은 평범한 절차서다. `/ship` 이 필요하면 `.claude/commands/ship.md` 를 읽고 순서대로 한다.
- 세션을 시작하면 `node scripts/status.mjs` 로 상황을 보고, `docs/handoff/` 의 최근 파일에서 나에게 온 부탁을 확인한다.
