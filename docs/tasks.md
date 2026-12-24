# 태스크

> 한 줄 = 한 태스크 = 30~60분 안에 끝나는 조각. 잡을 때 `/claim`, 새로 넣을 때 `/task`, 끝낼 때 `/ship`.
> **자기 줄만 고친다.** 새 줄은 표 맨 아래에 붙인다. 충돌이 나면 줄마다 주인이 고친 쪽을 살린다.
> 상태: `대기` → `진행` → `완료`. 막히면 `막힘`, 안 하기로 하면 `취소`. 담당은 git user.name 그대로.

| id | 영역 | 할 일 | 완료 기준 | 담당 | 상태 | 비고 |
|---|---|---|---|---|---|---|
| T1 | 위험 확인 | 실제 키로 외부 호출을 하나씩 확인한다: Gemini 글 1회, Gemini TTS 1문장 wav, IG `GET /me`, Cloudinary 인증 | 네 호출이 성공하고, 출력·로그 어디에도 키 문자열이 없다 | | 대기 | 필요 키: `GEMINI_API_KEY`·`IG_ACCESS_TOKEN`·`CLOUDINARY_URL`. 막히면 spec 의 대안으로 `/replan` |
| T2 | 대본(F1) | `npm run make` 로 실제 Gemini 대본을 만들고 프롬프트를 다듬는다 (해요체, 지어낸 수치 없음, checks 출력, 금지 표현 없음) | 콘셉트 2개로 만든 `script.json` 이 zod 를 통과하고, 콘셉트에 없는 수치가 대본에 없거나 checks 에 올라 있다 | 임성주 | 완료 | 콘셉트 2개 통과(reel-2c59c0df, 체크카드 대본). 글 모델 gemini-3.6-flash. 3.6-flash 가 해시태그를 가끔 망가뜨려 1회 재요청으로 통과. 미확인: 금지 표현(종목 추천·사칭)은 프롬프트로만 막음 |
| T3 | 영상(F2) | 장면별 Gemini TTS 를 실제로 만들고 캐시를 확인한다 | 같은 id 로 `make` 를 두 번째 돌리면 "새로 요청 0개" 가 출력되고, 한도 초과 시 몇 번째까지 만들었는지 출력한다 | 임성주 | 완료 | reel-2c59c0df 두 번째 make 에서 "새로 요청 0개" 확인. 미확인: 실제 429 한도 초과 상황(코드·메시지만 있음) |
| T4 | 영상(F2) | 첫 실제 영상을 만든다. ffprobe 로 규격을 확인하고, 장면마다 프레임을 뽑아 눈으로 본다 | ffprobe: h264·yuv420p·1080x1920·30fps·aac ≤48kHz·25~40초, 박스 검사 통과(moov 앞·elst 없음), 장면별 프레임에 글자 잘림·겹침·안전 영역 침범 없음 | 임성주 | 완료 | reel-2c59c0df: h264 High·yuv420p(tv, bt709)·1080x1920·30fps·aac 48kHz 2ch·27.9초, moov 앞·elst 없음. 장면 7개 프레임 직접 확인, 잘림·겹침·안전 영역 침범 없음 |
| T5 | 게시(F3) | `npm run check -- <id>` 를 실제로 돌린다 (Cloudinary 업로드 + 컨테이너 FINISHED, 게시 안 함) | Cloudinary 주소와 FINISHED 컨테이너 id 가 출력되고 계정에 새 게시물이 없다 | | 대기 | 필요 키: `CLOUDINARY_URL`·`IG_ACCESS_TOKEN`. 의존: T4 |
| T6 | 게시(F3) | 첫 실제 릴스를 게시한다 (`npm run post -- <id>`) | **사용자 확인 뒤** 실행해 permalink 가 출력되고, 같은 명령을 다시 돌리면 "이미 게시된 영상" 으로 끝난다 | | 대기 | 되돌릴 수 없음. 필요 키: `IG_ACCESS_TOKEN`·`CLOUDINARY_URL`. 의존: T5 |
| T7 | 게시(F3) | 예약을 실제로 연결한다: GitHub Secret `IG_ACCESS_TOKEN` 등록, `npm run schedule -- <id> <날짜>`, 그날 Actions `publish` 실행 확인 | 예약한 날 Actions 가 성공하고 queue.json 이 `posted` 로 커밋되며, workflow_dispatch 로 다시 돌려도 게시 0건 | | 대기 | 필요: GitHub Secret `IG_ACCESS_TOKEN`. 중복 방지는 목 테스트(`test/publish.test.ts`)로 확인됨. 의존: T6 |
