---
description: push 전 변경을 code-reviewer 에이전트로 점검한다
argument-hint: [기준 ref, 기본 origin/main]
---

기준: $ARGUMENTS (비어 있으면 `origin/main`)

1. `git fetch -q origin` 후 `code-reviewer` 에이전트에게 기준 ref 와 `docs/contract.md` · `docs/spec.md` 경로를 넘긴다. 결론을 미리 알려 주지 않는다.
2. 돌아온 **차단** 지적은 코드로 사실인지 확인하고 고친다. **권장** 은 목록만 보여주고 사용자가 고르게 한다.
3. 고쳤으면 `node scripts/verify.mjs` 를 다시 돌린다.
