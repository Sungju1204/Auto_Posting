# 계약

> 두 사람의 코드가 만나는 곳의 **유일한 약속**. 바꾸려면 이 문서부터 고치고 `contract:` 로 커밋한 뒤 `/handoff` 로 알린다.
> 제공하는 쪽은 구현 전에 아래 예시를 그대로 돌려주는 목부터 올린다.

## 공통

- 모든 명령은 `npm run <명령> -- <인자>` 로 실행하고 플래그(`--x`)는 받지 않는다. 옵션은 명령으로 나눈다.
- 결과물 폴더는 `out/<id>/`. `<id>` 는 `^[a-z0-9-]+$` (지금은 `reel-` + 콘셉트 sha1 앞 8자).
- 시각은 ISO 8601 UTC (`2026-12-27T10:08:41.000Z`), 날짜는 KST `YYYY-MM-DD`.
- 실패는 `UserError`(사용자가 고칠 수 있음) 또는 일반 `Error` 로 던진다. `src/cli.ts` 가 메시지를 비밀값을 가린 뒤 출력하고 exit 1 로 끝낸다.

## script.json (F1 대본 → F2 영상 · F3 게시)

| 항목 | 값 |
|---|---|
| 담당 | F1 `src/features/script/` |
| 정의 | `src/features/script/schema.ts` 의 `ScriptSchema` |
| 목 | `src/features/script/mock.ts` 의 `mockScript` (아래 예시와 같다) |
| 상태 | 구현됨 |

```json
{
  "id": "reel-mock0001",
  "concept": "용돈 받으면 통장 3개로 나눠요. 생활비 70%, 저축 20%, 비상금 10%",
  "coverTitle": ["통장 3개로", "쪼개 봤어요"],
  "mood": "smile",
  "hook": "용돈 받자마자 3개로 쪼개요",
  "scenes": [
    { "type": "bigText", "narration": "저는 용돈이 들어오면 그날 바로 통장 세 개로 나눠요.", "headline": "들어온 날 바로 나눠요" },
    { "type": "list", "narration": "생활비 통장, 저축 통장, 비상금 통장. 이렇게 세 개예요.", "headline": "통장 3개", "items": ["생활비 통장", "저축 통장", "비상금 통장"] },
    { "type": "number", "narration": "생활비에는 70퍼센트를 넣어요.", "headline": "생활비", "value": "70%" },
    { "type": "compare", "narration": "나머지는 저축에 20퍼센트, 비상금에 10퍼센트예요.", "headline": "나머지는 이렇게", "left": { "label": "저축", "text": "20%" }, "right": { "label": "비상금", "text": "10%" } },
    { "type": "bigText", "narration": "생활비 통장 잔액만 보면 돼서, 이번 달에 얼마 쓸 수 있는지 바로 보여요.", "headline": "잔액 = 쓸 수 있는 돈" },
    { "type": "bigText", "narration": "여러분은 용돈이 들어오면 어디에 먼저 나눠 둬요?", "headline": "여러분은 어떻게 나눠요?" }
  ],
  "caption": "용돈 받자마자 통장 3개로 나누는 방법 💸\n생활비 70 / 저축 20 / 비상금 10\n여러분 비율도 궁금해요!",
  "hashtags": ["#통장쪼개기", "#재테크초보", "#금융기초", "#용돈관리"],
  "checks": []
}
```

- `coverTitle`: 표지 제목 두 줄, 한 줄에 공백 포함 9자 이하 (7자 안팎 권장). `mood`: `smile` · `curious` · `compare` · `worry`.
- `hook`: 여는 화면에서 캐릭터가 하는 첫 대사. 20자 안팎. 여는 화면에는 `coverTitle` 이 한 줄씩 크게 박히고, 말풍선에 단어 자막이 나온다.
- 대사(`hook`·`narration`)에서 `*별표*` 로 감싼 말은 자막에 형광펜을 긋는다. 별표는 음성으로 읽지 않는다.
- `headline` 을 `\n` 으로 나누면 둘째 줄부터는 그 말을 하는 순간에 나온다.
- `scenes` 5~7개. `type` 별 필수: `number` → `value`, `list` → `items`(2~4), `compare` → `left`·`right`.
- `checks` 가 비어 있지 않으면 `auto` 는 게시하지 않는다. 사람이 확인한 뒤 `[]` 로 비운다.
- 형식이 틀리면 `parseScript()` 가 어디가 틀렸는지 담아 에러를 던진다.

## content/scripts/<id>.json · content/art/<이름>.svg (직접 쓴 대본 → `make` · Actions `produce`)

| 항목 | 값 |
|---|---|
| 담당 | 쓰는 쪽: 채팅의 Claude 또는 사람. 코드는 고치지 않고 이 두 폴더에 파일만 더한다. 읽는 쪽: F1 `ensureScript`, F3 `src/features/publish/produce.ts` |
| 정의 | `src/features/script/schema.ts` 의 `HandScriptSchema` (= script.json 본문 + 선택 필드 `date`·`sources`·`concept`), 그림은 `src/features/video/art.ts` |
| 상태 | 구현됨 (테스트). 실제 ep02 실행은 미확인 |

- 파일 이름이 id 다 (`^[a-z0-9-]+$`, 예: `ep02`). `id` 필드는 쓰지 않는다.
- `date` (KST `YYYY-MM-DD`): 게시할 날. **이 값이 있는 대본만** 자동으로 만든다. 오늘보다 이르면 만들지 않고 경고만 한다.
- `sources`: 사실을 확인한 기사·자료 주소 목록 (사람이 승인할 때 보는 용도).
- `verified`: 대조 기록 `[{ "fact", "url" }]`. 대본을 쓰지 않은 에이전트가 확인한 사실과 그 사실이 적힌 주소다. 대본의 숫자(소수, %, 돈)가 모두 들어 있고, 지수와 증시 코너의 사고판 금액(`compare`)은 서로 다른 매체 두 곳에서 확인했으면 **2026-12-26 저녁에 올리는 영상부터 승인 없이 올라간다**. 없으면 승인을 기다린다. 규칙은 `docs/check-guide.md`, 검사는 `src/features/script/verified.ts`.
- `day`: 표지에 적을 날짜. 장이 열린 날보다 늦게 올릴 때만 쓴다 (예: 24일 종례를 25일에 올리면 `date` 는 25일, `day` 는 24일). 파일 이름은 `day` 를 따른다.
- `series`: 없으면 수업(N교시), `morning` 은 아침 조례(미국장), `closing` 은 오늘의 종례(국장), `week` 는 이번 주 총정리(토), `plan` 은 다음 주 시간표(일). 표지 색·이름표와 게시 시각이 달라진다. 수업 파일은 `epNN`, 조례는 `open-YYMMDD`, 종례는 `close-YYMMDD`, 총정리는 `week-YYMMDD`, 시간표는 `plan-YYMMDD` (예: `close-261228`. 처음 두 편만 `open-1224`·`close-1224`).
- 잘못 올라간 영상을 지우고 다시 올릴 때는 같은 대본을 원래 이름 뒤에 `b` 를 붙여 넣는다 (`close-261229b`). 이미 게시된 `id` 는 다시 만들지 않기 때문이다. 큐의 옛 항목은 그대로 두고, 인스타그램의 옛 영상은 사용자가 지운다.
- `npm run make -- <id>` 도 이 파일을 가장 먼저 찾는다. 있으면 Gemini 대본을 만들지 않는다. 정본은 이 파일이고 `out/<id>/script.json` 은 복사본이다.
- 쓰는 법은 `docs/video-guide.md`(공통)와 `docs/market-guide.md`(조례·종례)를 따른다.
- **2027-01-02 에 올리는 대본부터** `hashtags` 는 5개까지, 그림 없는 장면은 3개까지다. 어기면 `look` · `make` · 테스트가 무엇이 걸렸는지 알려 주고 멈춘다 (`src/features/script/rules.ts`). 그림 있는 장면은 `art` 를 넣은 장면과 `coins` 다. 그 전에 쓴 대본은 보지 않는다.
- `concept` 이 없으면 표지 제목 두 줄을 이어 쓴다.
- Gemini 응답 스키마에는 `date`·`sources` 가 없다 (모델이 지어내지 않게).

```json
{
  "date": "2026-12-25",
  "sources": ["https://example.com/article"],
  "coverTitle": ["예금과 적금", "뭐가 달라요?"],
  "mood": "compare",
  "hook": "예금이랑 적금, 저만 헷갈렸나요?",
  "scenes": [{ "type": "bigText", "narration": "...", "headline": "..." }],
  "caption": "...",
  "hashtags": ["#금융새내기", "#예금", "#적금"],
  "checks": []
}
```

- `content/voice/<id>/` 폴더가 있으면 프로그램의 목소리 대신 그 안의 음성(예: 직접 녹음한 목소리)을 쓴다. 파일 이름은 `<읽을 문장(별표 뺀 것)의 sha1 앞 12자>.wav` (16비트 mono WAV). 대사와 맞는 파일이 하나라도 없으면 멈춘다. 폴더를 지우면 다시 프로그램의 목소리로 만든다.

장면에는 아래를 더 쓸 수 있다. Gemini 응답 스키마에는 들어가지 않는다.

| 필드 | 쓰는 장면 | 뜻 |
|---|---|---|
| `art` | `bigText` · `number` · `flow` · `list`, `compare` 의 `left` · `right` 안 | `content/art/<이름>.svg` 그림. 없으면 렌더 전에 멈춘다. `flow` · `list` 에 넣으면 그림이 제목 위에 놓이고 `items` 는 3개까지다 |
| `hold` | 모두 | 말이 끝난 뒤 화면을 더 보여 줄 시간 0~3초. 없으면 `number` 0.6, `coins` 0.8, `recap` 1.6, 그 밖 0 |
| `mood` | 모두 | 그 장면의 캐릭터 표정 (없으면 `compare` 장면은 `compare`, 그 밖은 `smile`) |
| `type: "coins"` | - | 동전 탑. `value`(큰 숫자)·`towers`(탑마다 동전 수 0~12, 2~12개) 필수, `ends`(첫·마지막 탑 아래 글자. 대사에서 둘째 말을 하면 마지막 탑에 동그라미를 친다)·`note`(계산 기준) 선택 |
| `type: "board"` | - | 시세판. `rows` 1~3개 필수: `name`(지수), `value`(종가), `change`(`+0.44%` 처럼 부호와 소수 둘째 자리) |
| `type: "flow"` | - | 원인 → 결과 상자. `items` 2~4개 필수 |
| `type: "recap"` | 마지막 장면 | 필기 정리. `items`(2~4줄) 필수. `→` 는 화살표 그림으로 바뀐다 |

```json
{ "type": "coins", "narration": "적금은요, 마지막 달에 넣은 돈은 딱 *한 달만* 일해요. 그래서 *2만 6천 원*이에요.",
  "headline": "적금은 늦게 넣을수록 짧게", "mood": "worry", "value": "이자 26,000원",
  "towers": [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], "ends": ["첫 달", "마지막 달"], "note": "연 4% 단리, 세금 떼기 전" }
```

## out/produce.json (`produce` → `schedule-made`)

| 항목 | 값 |
|---|---|
| 담당 | F3 `src/features/publish/produce.ts` |
| 상태 | 구현됨 (테스트) |

`npm run produce` 가 이번에 만든 영상만 날짜순으로 적는다. 만들 것이 없으면 `[]`. push 로 돌 때는 그 push 에 들어 있는 대본만 만든다 (`PRODUCE_IDS`). `approval` 은 사람의 승인이 필요한 이유이고, 모든 항목에 없을 때만 승인 없이 이어서 예약한다. 실행마다 따로 승인하고, 승인 전에 대본이 바뀌면 옛 영상은 예약되지 않는다. `lesson` 은 만들 때의 번호이고, `schedule-made` 가 승인 시점의 큐로 다시 정해 다르면 다시 렌더한다.

```json
[{ "id": "ep02", "lesson": 2, "date": "2026-12-25", "videoUrl": "https://res.cloudinary.com/<cloud>/video/upload/v1/auto-posting/ep02-3f9a1c0b7d2e.mp4" }]
```

`videoUrl` 의 파일 이름은 `<id>-<영상 sha1 앞 12자>` 이고 덮어쓰지 않는다. 승인한 주소의 영상은 바뀌지 않는다.

## out/<id>/ (F2 영상 → F3 게시)

| 항목 | 값 |
|---|---|
| 담당 | F2 `src/features/video/` (`makeReel(arg)`) |
| 상태 | 구현됨 |

| 파일 | 내용 |
|---|---|
| `script.json` | 위 계약 |
| `caption.txt` | `caption` + AI 표시(`AI_NOTE`, 본문에 이미 "AI로 만들" 이 있으면 생략) + 빈 줄 + `hashtags.join(' ')`. 2,200자·해시태그 30개 이하 (`composeCaption`) |
| `video.mp4` | 1080x1920, 30fps, 30~60초, H.264 yuv420p, AAC 48kHz, moov 맨 앞, edit list 없음. 첫 장면은 여는 화면, 맨 끝 0.6초는 표지(프로필에 보이는 그림). 표지 이름표는 수업이 `3교시`, 조례가 `밤사이 미국 증시`, 종례가 `오늘의 한국 증시`, 총정리가 `이번 주 증시 정리`, 시간표가 `다음 주 경제 일정` 이고, 날짜와 코너 이름은 책에 적힌다 |
| `look.png` | `npm run look -- <id>` 가 만드는 그림: 음성 없이 모든 장면과 프로필 표지를 한 장에. 올리기 전에 눈으로 본다. 글자가 상자나 화면 밖으로 나가거나 말풍선에 덮이면 `look` 과 `make` 둘 다 실패로 끝난다 (그 영상은 올라가지 않는다) |
| `render.json` | `{ "lesson": 3, "coverMs": 46700 }`. 이 영상에 박힌 교시 번호(게시 때 확정 번호와 다르면 다시 렌더한다)와, 프로필 표지로 쓸 장면(밀리초) |
| `audio/*.wav` | 장면별 음성 캐시 (F2 내부) |
| `publish.json` | F3 내부 기록: `{ "videoUrl", "videoSha1", "checked": { "containerId", "at" }, "posted": { "mediaId", "permalink", "postedAt" } }` |

## content/queue.json (F3 `schedule` → GitHub Actions `publish-due`)

| 항목 | 값 |
|---|---|
| 담당 | F3 `src/features/publish/queue.ts` |
| 상태 | 구현됨 (목 테스트). 실제 Actions 실행은 미확인 |

```json
[
  {
    "id": "reel-1a2b3c4d",
    "lesson": 2,
    "date": "2026-12-27",
    "videoUrl": "https://res.cloudinary.com/<cloud>/video/upload/v1/auto-posting/reel-1a2b3c4d.mp4",
    "caption": "캡션 본문\n\n#금융기초 #재테크초보",
    "status": "pending"
  },
  {
    "id": "reel-9f8e7d6c",
    "lesson": 1,
    "date": "2026-12-26",
    "videoUrl": "https://res.cloudinary.com/<cloud>/video/upload/v1/auto-posting/reel-9f8e7d6c.mp4",
    "caption": "…",
    "status": "posted",
    "mediaId": "17900000000000000",
    "permalink": "https://www.instagram.com/reel/XXXXXXXX/",
    "postedAt": "2026-12-26T10:08:41.000Z"
  }
]
```

- 손으로 고치지 않는다. `schedule` 이 넣고 커밋·push 하며, Actions 가 게시 뒤 `posted` 로 바꿔 커밋한다.
- 로컬 `post` 로 바로 올린 영상도 `date` = 게시한 날, `status: "posted"` 로 들어간다. 그래서 이 파일이 교시 번호의 정본이다.
- `coverMs`: 프로필 표지로 쓸 장면(밀리초). 영상 맨 끝에 있는 표지의 한가운데다. 게시할 때 `thumb_offset` 으로 넘긴다. 인스타그램이 거절하면 로그에 ⚠ 를 남기고 표지 지정 없이 한 번 더 만든다. 없으면(2026-12-27 까지의 영상) 첫 프레임이 표지다.
- `series`: 조례(`morning`)·종례(`closing`)·총정리(`week`)·시간표(`plan`)면 있다. 이때 `lesson` 은 0 이고 교시 번호와 날짜 순서 검사에 들어가지 않는다.
- 게시 시각: 조례는 대조 통과나 승인 직후(정오 전까지만), 총정리는 토요일 12:07, 종례와 시간표는 그날 18:07, 수업은 20:07 KST 쯤. 정본은 `src/features/publish/queue.ts` 의 `POST_AT` 한 곳이다. `publish-due` 는 언제 돌려도 올릴 시각이 된 것만 올린다.
- 제시각에 부르는 것은 `produce.yml` 이다: 예약한 뒤 올릴 시각까지 90분 안이면 기다렸다가 `publish` 를 실행한다 (`npm run release-made`). `publish.yml` 의 예약(12:07~23:07 KST, 한 시간마다)은 놓친 것을 줍는 용도다. GitHub 의 예약 실행은 몇 시간씩 늦기도 한다.
- `lesson`: 교시 번호. 다음 번호 = 이 파일의 가장 큰 `lesson` + 1. 예약은 날짜 순서대로만 받는다 (이미 있는 `pending` 항목보다 이른 날짜는 거절).

## IgClient (F3 내부, 목 교체 지점)

`src/features/publish/instagram.ts` 의 `IgClient` 인터페이스. 실제 구현은 `InstagramClient`, 테스트 목은 `test/publish.test.ts` 의 `MockIg`.

| 메서드 | 실제 호출 (`https://graph.facebook.com/v26.0`, Instagram API with Unified Login) |
|---|---|
| `createReel(videoUrl, caption)` | `POST /<IG_ID>/media` `{ media_type: "REELS", video_url, caption, share_to_feed: true, is_ai_generated: true }` → `{ id }` |
| `status(containerId)` | `GET /<containerId>?fields=status_code,status` → `IN_PROGRESS·FINISHED·ERROR·EXPIRED·PUBLISHED` |
| `publish(containerId)` | `POST /<IG_ID>/media_publish` `{ creation_id }` → `{ id }` |
| `permalink(mediaId)` | `GET /<mediaId>?fields=permalink` |
| `recentMedia()` | `GET /<IG_ID>/media?fields=id,caption,permalink&limit=20` |

`<IG_ID>` 는 `.env` 의 `IG_USER_ID` (17841 로 시작). 값은 `GET /me/assigned_instagram_accounts?fields=id,username` 의 `id` 다. Unified Login 에서는 `/me` 가 인스타그램 계정을 돌려주지 않는다.

게시·확인 전에 한 번 `GET /me/permissions` 로 `instagram_basic`·`instagram_content_publish` 가 `granted` 인지 본다. 없으면 이름을 적어 멈춘다. 토큰 갱신(`ig_refresh_token`)은 쓰지 않는다.

**토큰은 60일이 지나면 끊기고, 그때부터 게시가 모두 실패한다.** 발급일 2026-12-24, 만료 2027-02-22 쯤. 새로 발급하면 `.env` 와 GitHub Secret `IG_ACCESS_TOKEN` 을 바꾸고 이 두 날짜도 고친다.

**게시가 `API access blocked` (code 200/5258005) 로 실패하면 메타가 앱의 접속을 막은 것이다.** 영상·코드·토큰을 고치지 않고, 계속 다시 시도하지도 않는다. 임성주가 PC 에서 https://developers.facebook.com/apps/ 에 로그인해 나오는 안내(계정 확인 등)를 끝내면 풀린다. 그다음 `gh workflow run publish.yml --repo Sungju1204/Auto_Posting --ref main` 을 한 번 실행하면 오늘 날짜로 남은 것이 올라간다. 자정이 지나면 올라가지 않는다. (2026-12-26 16:59 에 막혔고, 로그인한 뒤 17:15 에 올라갔다)
