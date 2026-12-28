# auto-posting · 금융새내기

콘셉트 한 줄을 넣으면 대본·음성·자막이 든 세로 릴스를 만들어 인스타그램에 올려 주는 명령줄 프로그램.
돈 공부가 처음인 누구나 보는 금융 기초 채널 **금융새내기**(통장, 적금, 세금, 금리, 소비 습관)에 매일 영상을 올리려고 만들었다.

- 대본·음성: Gemini API (무료 등급) · 영상: Remotion · 영상 보관: Cloudinary · 예약 게시: GitHub Actions

## 준비

Node 22, Git 이 필요하다. ffmpeg 은 Remotion 에 들어 있는 것을 쓰므로 따로 설치하지 않는다.
Remotion 공식 에이전트 스킬은 `npx remotion skills add` 로 설치한다 (`skills-lock.json`).

```bash
npm install
cp .env.example .env   # GEMINI_API_KEY, GEMINI_TEXT_MODEL, IG_ACCESS_TOKEN, CLOUDINARY_URL
```

예약 게시를 쓰려면 GitHub 저장소 Settings → Secrets and variables → Actions 에 `IG_ACCESS_TOKEN` 을 넣는다.

## 쓰는 법

```bash
npm run make -- "용돈 받으면 통장 3개로 나눠요"   # out/<id>/ 에 video.mp4, caption.txt, script.json
npm run make -- ep02                             # content/scripts/ep02.json 에 직접 쓴 대본으로 (Gemini 대본 생략)
npm run check -- <id>                            # 업로드·컨테이너 생성까지만 (게시 안 함)
npm run post -- <id>                             # 실제 게시, 게시물 주소 출력
npm run auto -- "콘셉트"                          # 만들기 + 게시 (확인할 사실이 남아 있으면 멈춤)
npm run schedule -- <id> 2026-12-27              # 그날 20:07 KST 쯤 Actions 가 게시
npm run studio                                   # 화면 미리보기 (목 대본)
npm test
```

- 옵션은 플래그 대신 명령으로 나눠져 있다. PowerShell 에서 npm 이 `--플래그` 를 가로채는 사고를 막기 위해서다.
- 대본의 `checks` 에 확인할 사실이 나오면 확인한 뒤 `out/<id>/script.json` 의 `checks` 를 `[]` 로 비운다.
- 대본을 고쳤으면 `npm run make -- <id>` 로 다시 렌더한다. 바뀐 문장만 음성을 새로 만든다.
- 배경음은 `assets/bgm/` 에 파일을 넣을 때만 깔린다.
- 영상은 표지 제목이 크게 박히는 화면으로 시작하고, "N교시" 표지는 맨 끝에 나온다(프로필에 보이는 그림). 번호는 `post`·`schedule` 할 때 게시 순서대로 정해지고(`content/queue.json`), 미리 보기와 다르면 그때 다시 렌더한다. 예약은 날짜 순서대로 한다.
- 무료 등급 음성은 분당 3회라 장면 사이에 20초쯤 기다린다. 영상 하나에 2~3분 걸린다.

## 협업 규칙

규칙은 [CLAUDE.md](CLAUDE.md), 사용법은 [docs/guide.md](docs/guide.md), 스펙은 [docs/spec.md](docs/spec.md), 할 일은 [docs/tasks.md](docs/tasks.md).

글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL OFL 1.1, `public/fonts/LICENSE.txt`), [Jua](https://github.com/google/fonts/tree/main/ofl/jua) (SIL OFL 1.1, `public/fonts/Jua-OFL.txt`).

## 직접 쓴 대본 → 대조나 승인 → 예약 (Actions)

1. `content/scripts/<id>.json` 을 main 에 push 한다 (형식은 `docs/contract.md`, `date` 필수).
2. Actions `produce` 가 영상을 만들어 Cloudinary 에 올리고, 실행 요약에 교시·날짜·미리보기 주소·대사·자료를 적는다. 대조 기록(`verified`)이 다 갖춰진 대본은 바로 4번으로 가고, 아니면 승인 대기에서 멈춘다.
3. 실행 화면의 **Review deployments → approval → Approve and deploy** 를 누르면 `content/queue.json` 에 예약된다. 누르지 않으면 그 영상은 올라가지 않는다.
4. `publish` 가 조례는 바로, 총정리는 토요일 12:07, 종례와 시간표는 그날 18:07, 수업은 20:07 KST 쯤 게시한다. 승인이 그 시각보다 늦으면 바로 실행된다.

자동 게시를 멈추려면 Claude 의 예약 작업을 끄거나, `src/features/publish/produce.ts` 의 `AUTO_FROM` 을 먼 날짜로 바꾼다 (모두 승인을 기다리게 된다).

로컬에서도 같다: `npm run produce` (만들기·업로드), `npm run schedule-made` (예약).
