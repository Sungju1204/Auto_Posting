---
description: 기획 변경을 스펙·결정·태스크·계약에 반영하고 알린다
argument-hint: <무엇이 어떻게 바뀌었나>
---

변경: $ARGUMENTS

1. `git pull --rebase` 후 `docs/spec.md` · `docs/tasks.md` · `docs/contract.md` 를 읽는다.
2. 변경이 닿는 시나리오 장면·태스크·계약을 짧게 보여준다. 남이 진행 중인 태스크가 걸리면 이름을 같이 적는다.
3. **스펙**: 해당 부분을 고친다. 빠지는 기능은 "범위 밖"으로 옮긴다.
4. **결정**: `docs/decisions.md` 맨 아래에 한 줄 적는다.
5. **태스크**: 필요 없어진 `대기` 줄은 `취소` 로, 새 일은 맨 아래에 `대기` 로 넣는다. 남이 진행 중인 줄은 상태를 바꾸지 않고 비고에 `기획 변경 확인` 만 적는다.
6. **계약**: 모양이 바뀌면 `docs/contract.md` 를 고친다.
7. `docs: replan <한 줄>` (계약이 바뀌면 `contract: replan <한 줄>`)로 커밋하고 push 한다.
8. 영향받는 사람을 To 에 넣어 `/handoff` 를 남긴다.
