# collab-starter

여러 명이 각자 Claude Code 로 동시에 작업해도 안 꼬이게 하는 협업 틀. 언어와 프레임워크는 정해져 있지 않고, 킥오프 때 고른다.

> 이 README 는 `/kickoff` 가 프로젝트 소개로 바꾼다. 팀 사용법은 `docs/guide.md` 에 남는다.

## 새 프로젝트 시작하기

1. GitHub 에서 **Use this template → Create a new repository** 를 누른다.
2. 팀원을 Collaborator 로 초대한다 (Settings → Collaborators).
3. 한 명이 clone 하고 그 폴더에서 `claude` 를 실행한 뒤 입력한다.

   ```
   /kickoff 팀 회식 장소 투표 앱. 4명, 화면은 React, 서버는 Express, 마감 1월 10일
   ```

4. 끝나면 팀원은 clone 하고 `claude` 를 실행해 `/claim T1` 처럼 하나씩 잡는다.

필요한 것: Git, Node 18 이상(훅이 Node 로 돈다. 프로젝트 언어와는 상관없다), Claude Code.

자세한 사용법은 [docs/guide.md](docs/guide.md) 를 본다.
