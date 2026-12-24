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
    { "type": "bigText", "narration": "여러분은 용돈 어떻게 나눠요? 댓글로 알려 주세요.", "headline": "여러분은 어떻게 나눠요?" }
  ],
  "caption": "용돈 받자마자 통장 3개로 나누는 방법 💸\n생활비 70 / 저축 20 / 비상금 10\n여러분 비율도 궁금해요!",
  "hashtags": ["#통장쪼개기", "#대학생재테크", "#금융기초", "#용돈관리"],
  "checks": []
}
```

- `coverTitle`: 표지 제목 두 줄, 한 줄에 공백 포함 9자 이하 (7자 안팎 권장). `mood`: `smile` · `curious` · `compare` · `worry`.
- `hook`: 표지 위로 나가는 첫 대사. 화면 글자로는 표지 제목이 대신한다.
- `scenes` 5~7개. `type` 별 필수: `number` → `value`, `list` → `items`(2~4), `compare` → `left`·`right`.
- `checks` 가 비어 있지 않으면 `auto` 는 게시하지 않는다. 사람이 확인한 뒤 `[]` 로 비운다.
- 형식이 틀리면 `parseScript()` 가 어디가 틀렸는지 담아 에러를 던진다.

## content/scripts/<id>.json (직접 쓴 대본 → Actions `produce`)

| 항목 | 값 |
|---|---|
| 담당 | 쓰는 쪽: 채팅의 Claude (손으로 push). 읽는 쪽: F3 `src/features/publish/produce.ts` |
| 정의 | `src/features/script/schema.ts` 의 `HandScriptSchema` (= script.json 본문 + 선택 필드 `date`·`sources`·`concept`) |
| 상태 | 구현됨 (테스트). 실제 ep02 실행은 미확인 |

- 파일 이름이 id 다 (`^[a-z0-9-]+$`, 예: `ep02`). `id` 필드는 쓰지 않는다.
- `date` (KST `YYYY-MM-DD`): 게시할 날. **이 값이 있는 대본만** 자동으로 만든다. 오늘보다 이르면 만들지 않고 경고만 한다.
- `sources`: 사실을 확인한 기사·자료 주소 목록 (사람이 승인할 때 보는 용도).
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

## out/produce.json (`produce` → `schedule-made`)

| 항목 | 값 |
|---|---|
| 담당 | F3 `src/features/publish/produce.ts` |
| 상태 | 구현됨 (테스트) |

`npm run produce` 가 이번에 만든 영상만 날짜순으로 적는다. 만들 것이 없으면 `[]`. `lesson` 은 만들 때의 번호이고, `schedule-made` 가 승인 시점의 큐로 다시 정해 다르면 다시 렌더한다.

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
| `caption.txt` | `caption` + 빈 줄 + `hashtags.join(' ')`. 2,200자·해시태그 30개 이하 (`composeCaption`) |
| `video.mp4` | 1080x1920, 30fps, 25~40초, H.264 yuv420p, AAC 48kHz, moov 맨 앞, edit list 없음. 첫 장면은 N교시 표지 |
| `render.json` | 이 영상에 박힌 교시 번호 `{ "lesson": 3 }`. 게시 때 확정 번호와 다르면 다시 렌더한다 |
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
    "caption": "캡션 본문\n\n#금융기초 #대학생재테크",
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
