# 태스크

> 한 줄 = 한 태스크 = 30~60분 안에 끝나는 조각. 잡을 때 `/claim`, 새로 넣을 때 `/task`, 끝낼 때 `/ship`.
> **자기 줄만 고친다.** 새 줄은 표 맨 아래에 붙인다. 충돌이 나면 줄마다 주인이 고친 쪽을 살린다.
> 상태: `대기` → `진행` → `완료`. 막히면 `막힘`, 안 하기로 하면 `취소`. 담당은 git user.name 그대로.

| id | 영역 | 할 일 | 완료 기준 | 담당 | 상태 | 비고 |
|---|---|---|---|---|---|---|
| T1 | 위험 확인 | 실제 키로 외부 호출을 하나씩 확인한다: Gemini 글 1회, Gemini TTS 1문장 wav, IG `GET /me`, Cloudinary 인증 | 네 호출이 성공하고, 출력·로그 어디에도 키 문자열이 없다 | 임성주 | 완료 | Gemini 글·TTS, IG(Unified Login) assigned_instagram_accounts·permissions, Cloudinary ping 성공. 출력에 키 없음 (redact) |
| T2 | 대본(F1) | `npm run make` 로 실제 Gemini 대본을 만들고 프롬프트를 다듬는다 (해요체, 지어낸 수치 없음, checks 출력, 금지 표현 없음) | 콘셉트 2개로 만든 `script.json` 이 zod 를 통과하고, 콘셉트에 없는 수치가 대본에 없거나 checks 에 올라 있다 | 임성주 | 완료 | 콘셉트 2개 통과(reel-2c59c0df, 체크카드 대본). 글 모델 gemini-3.6-flash. 3.6-flash 가 해시태그를 가끔 망가뜨려 1회 재요청으로 통과. 미확인: 금지 표현(종목 추천·사칭)은 프롬프트로만 막음 |
| T3 | 영상(F2) | 장면별 Gemini TTS 를 실제로 만들고 캐시를 확인한다 | 같은 id 로 `make` 를 두 번째 돌리면 "새로 요청 0개" 가 출력되고, 한도 초과 시 몇 번째까지 만들었는지 출력한다 | 임성주 | 완료 | reel-2c59c0df 두 번째 make 에서 "새로 요청 0개" 확인. 미확인: 실제 429 한도 초과 상황(코드·메시지만 있음) |
| T4 | 영상(F2) | 첫 실제 영상을 만든다. ffprobe 로 규격을 확인하고, 장면마다 프레임을 뽑아 눈으로 본다 | ffprobe: h264·yuv420p·1080x1920·30fps·aac ≤48kHz·25~40초, 박스 검사 통과(moov 앞·elst 없음), 장면별 프레임에 글자 잘림·겹침·안전 영역 침범 없음 | 임성주 | 완료 | reel-2c59c0df: h264 High·yuv420p(tv, bt709)·1080x1920·30fps·aac 48kHz 2ch·27.9초, moov 앞·elst 없음. 장면 7개 프레임 직접 확인, 잘림·겹침·안전 영역 침범 없음 |
| T5 | 게시(F3) | `npm run check -- <id>` 를 실제로 돌린다 (Cloudinary 업로드 + 컨테이너 FINISHED, 게시 안 함) | Cloudinary 주소와 FINISHED 컨테이너 id 가 출력되고 계정에 새 게시물이 없다 | 임성주 | 완료 | reel-fe04fbc2: Cloudinary 업로드, 컨테이너 1분 만에 FINISHED, 게시 안 함 |
| T6 | 게시(F3) | 첫 실제 릴스를 게시한다 (`npm run post -- <id>`) | **사용자 확인 뒤** 실행해 permalink 가 출력되고, 같은 명령을 다시 돌리면 "이미 게시된 영상" 으로 끝난다 | 임성주 | 완료 | 사용자 확인 뒤 reel-fe04fbc2 를 1교시로 게시 (https://www.instagram.com/reel/DhVUslgvznJ/). 다시 돌리면 "이미 게시된 영상" 으로 멈춤, 계정 게시물 1개 |
| T7 | 게시(F3) | 예약을 실제로 연결한다: GitHub Secret `IG_ACCESS_TOKEN`·`IG_USER_ID` 등록, `npm run schedule -- <id> <날짜>`, 그날 Actions `publish` 실행 확인 | 예약한 날 Actions 가 성공하고 queue.json 이 `posted` 로 커밋되며, workflow_dispatch 로 다시 돌려도 게시 0건 | | 대기 | 필요: GitHub Secret `IG_ACCESS_TOKEN`. 중복 방지는 목 테스트(`test/publish.test.ts`)로 확인됨. 의존: T6 |
| T8 | 영상(F2) | BrandCover.tsx 를 \`src/features/video/remotion/\` 으로 옮겨 첫 장면에 쓴다. Jua 글꼴 파일을 넣고 delayRender 로 불러온다. 표지 위로 훅 대사 | 렌더한 영상의 0프레임에 N교시·표지 제목이 Jua 로 보이고, 표지 디자인이 원본과 같다 | 임성주 | 완료 | reel-fe04fbc2 0프레임에 1교시·표지 제목(Jua)·curious 표정. BrandCover 는 글꼴 import 제거·Mascot 에 선택 인자(sway·look·blink) 추가 외 원본 그대로 |
| T9 | 영상(F2) | 본문 장면을 교시 테마 색·새싹 동전 캐릭터로 바꾸고, 말하는 동안 눈·잎이 살짝 움직이게 한다. 제목 Jua, 자막 Pretendard | 장면 유형 4개 프레임에서 테마 색·캐릭터가 보이고, 연속 프레임 두 장에서 눈·잎 위치가 다르며, 글자가 안전 영역 안에 있다 | 임성주 | 완료 | 목 대본 1·2·3교시 테마 프레임 확인. 연속 프레임(127·139)에서 잎 각도·눈동자 위치가 다름. 글자는 y 250~1480 안 |
| T10 | 대본(F1) | 대본 JSON 에 coverTitle(2줄, 줄당 공백 포함 7자 안팎)·mood 를 더하고, 말투를 수업 듣고 온 새내기 해요체로, 채널명 금융새내기를 프롬프트에 넣는다 | 실제 Gemini 대본이 새 스키마를 통과하고 coverTitle 각 줄이 9자 이하 | 임성주 | 완료 | 실제 대본 reel-fe04fbc2 통과 (coverTitle "금리가 대체/뭔지 아세요?", mood curious). 모델이 대사에 "1교시"를 넣어 프롬프트에 금지 추가, 이 영상은 손으로 고침 |
| T11 | 게시(F3) | 교시 번호를 post·schedule 때 확정(큐 최대 + 1), 미리 보기 번호와 다르면 다시 렌더 후 업로드. 로컬 post 도 큐에 기록·push. 예약은 날짜 순서대로만 | 목 테스트: 연속 게시에 1·2·3 이 붙고, 이른 날짜 예약이 거절되며, 번호가 다르면 렌더 함수가 불린다 | 임성주 | 완료 | 목 테스트(1·2·3 번호, 이른 날짜 거절, 번호 다를 때만 다시 렌더) 통과. 미확인: 실제 post·schedule 의 커밋·push (키 필요) |
| T12 | 영상(F2) | 새 디자인으로 영상 1개를 다시 만들어 ffprobe 와 장면별 프레임을 확인한다 | ffprobe 규격 통과, 0프레임이 표지, 장면별 프레임에 잘림·겹침·안전 영역 침범 없음 | 임성주 | 완료 | reel-fe04fbc2: h264 High·yuv420p(tv, bt709)·1080x1920·30fps·aac 48kHz 2ch·27.9초, moov 앞·elst 없음. 0프레임 표지, 장면 7개 프레임 직접 확인, 잘림·겹침·침범 없음 |
| T13 | 게시(F3) | Unified Login 토큰(EAA)에 맞춰 IG 호출을 `graph.facebook.com/v26.0` 으로 바꾸고, 계정 ID 는 `.env` 의 `IG_USER_ID` 를 쓰며, 게시 전 `instagram_basic`·`instagram_content_publish` 권한을 확인한다. EAA 토큰을 비밀값 검사·가리기에 더한다 | 실제 토큰으로 권한 확인·최근 게시물 조회(읽기 전용)가 성공하고, 테스트 통과 | 임성주 | 완료 | 실제 토큰으로 assigned_instagram_accounts(fin_saenaegi)·권한·최근 게시물 조회 성공. `npm run check -- reel-fe04fbc2` FINISHED (게시 안 함). 미확인: media_publish |
| T14 | 게시(F3) | main 에 올라온 직접 쓴 대본(`content/scripts/<id>.json`, `date`·`sources`)을 Actions `produce.yml` 이 영상으로 만들어 Cloudinary 에 올리고, `approval` 환경에서 승인된 것만 `schedule-made` 로 예약한다 | 테스트(지난 날짜·큐에 있는 대본 제외, 날짜순 번호, 만들 것 없으면 승인 없음) 통과, 수동 실행에서 ep02 가 승인 대기에서 멈추고 큐는 그대로, 승인 뒤 ep02 가 2026-12-25 로 예약됨 | 임성주 | 진행 | |
