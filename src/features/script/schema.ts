// F1 대본의 모양. docs/contract.md 의 "script.json" 이 정본이다.
import { z } from 'zod';

export const SCENE_TYPES = ['bigText', 'number', 'compare', 'list'] as const;
/** 표지 캐릭터 표정. BrandCover.tsx 의 Mood 와 같다. */
export const MOODS = ['smile', 'curious', 'compare', 'worry'] as const;

const short = (max: number) => z.string().trim().min(1).max(max);

/** 수업(N교시)이 아닌 묶음: morning=아침 조례(미국장), closing=오늘의 종례(국장), week=이번 주 총정리(토), plan=다음 주 시간표(일) */
export const SERIES = ['morning', 'closing', 'week', 'plan'] as const;
export type Series = (typeof SERIES)[number];
export const SERIES_NAME: Record<Series, string> = { morning: '조례', closing: '종례', week: '총정리', plan: '시간표' };
/** 대본 파일 이름의 앞부분 (open-261229.json) */
export const SERIES_FILE: Record<Series, string> = { morning: 'open', closing: 'close', week: 'week', plan: 'plan' };

/** content/art/<이름>.svg */
const Art = z.string().regex(/^[a-z0-9-]+$/, '그림 이름은 영문 소문자·숫자·하이픈만 됩니다');
const Side = z.object({ label: short(12), text: short(24) });
const SideWithArt = Side.extend({ art: Art.optional() });

const GeneratedSceneShape = z.object({
  type: z.enum(SCENE_TYPES).describe('bigText=큰 글자, number=숫자 강조, compare=둘 비교, list=목록'),
  narration: short(120).describe('이 장면에서 읽을 대사. 해요체 1~2문장'),
  headline: short(30).describe('화면에 크게 보일 짧은 문구'),
  value: short(12).optional().describe('number 장면의 숫자 (콘셉트에 있는 숫자만)'),
  items: z.array(short(24)).min(2).max(4).optional().describe('list 장면의 항목 2~4개'),
  left: Side.optional().describe('compare 장면의 왼쪽'),
  right: Side.optional().describe('compare 장면의 오른쪽'),
});

/** 직접 쓴 대본(content/scripts)은 그림(art)·표정(mood)·쉼(hold)과 동전 탑(coins)·시세판(board)·흐름(flow)·필기 정리(recap) 장면을 더 쓸 수 있다. Gemini 에게는 알려 주지 않는다. */
const PlannedSceneShape = GeneratedSceneShape.extend({
  type: z.enum([...SCENE_TYPES, 'coins', 'board', 'flow', 'recap']),
  mood: z.enum(MOODS).optional(),
  /** 말이 끝난 뒤 화면을 더 보여 줄 시간(초). 없으면 장면 유형별 기본값 */
  hold: z.number().min(0).max(3).optional(),
  art: Art.optional(),
  left: SideWithArt.optional(),
  right: SideWithArt.optional(),
  /** coins 장면: 탑마다 쌓을 동전 수 */
  towers: z.array(z.number().int().min(0).max(12)).min(2).max(12).optional(),
  /** coins 장면: 첫 탑과 마지막 탑 아래 글자 */
  ends: z.tuple([short(8), short(8)]).optional(),
  /** board 장면: 지수마다 이름·종가·등락률. 등락률은 + 나 - 로 시작한다 (0.00% 는 보합) */
  rows: z
    .array(z.object({ name: short(10), value: short(12), change: z.string().regex(/^([+-]\d+\.\d{2}|0\.00)%$/, '등락률은 +0.44% 처럼 부호와 소수 둘째 자리까지 씁니다') }))
    .min(1)
    .max(3)
    .optional(),
  /** coins 장면: 계산 기준 같은 작은 설명 */
  note: short(40).optional(),
});

function checkScene(scene: z.infer<typeof PlannedSceneShape>, ctx: z.RefinementCtx): void {
  const need = (field: 'value' | 'items' | 'left' | 'right' | 'towers' | 'rows') => {
    if (scene[field] === undefined) ctx.addIssue({ code: 'custom', message: `${scene.type} 장면에는 ${field} 가 필요합니다`, path: [field] });
  };
  if (scene.type === 'number') need('value');
  if (scene.type === 'list' || scene.type === 'flow' || scene.type === 'recap') need('items');
  if (scene.type === 'board') need('rows');
  if (scene.type === 'compare') {
    need('left');
    need('right');
  }
  if (scene.type === 'coins') {
    need('value');
    need('towers');
  }
  if (scene.art && !['bigText', 'number', 'flow', 'list'].includes(scene.type)) {
    ctx.addIssue({ code: 'custom', message: `${scene.type} 장면에는 art 를 쓸 수 없습니다 (bigText·number·flow·list 만, compare 는 left·right 안에)`, path: ['art'] });
  }
  if (scene.art && (scene.type === 'flow' || scene.type === 'list') && (scene.items?.length ?? 0) > 3) {
    ctx.addIssue({ code: 'custom', message: `${scene.type} 장면에 art 를 넣으면 items 는 3개까지입니다`, path: ['items'] });
  }
}

const GeneratedSceneSchema = GeneratedSceneShape.superRefine(checkScene);
export const SceneSchema = PlannedSceneShape.superRefine(checkScene);

export const ScriptBodySchema = z.object({
  coverTitle: z.array(short(9)).length(2).describe('표지 제목 두 줄. 한 줄에 공백 포함 7자 안팎'),
  mood: z.enum(MOODS).describe('표지 캐릭터 표정: smile=웃음, curious=궁금, compare=비교, worry=걱정'),
  hook: short(40).describe('표지 위로 나가는 첫 대사 한 문장'),
  scenes: z.array(SceneSchema).min(5).max(7),
  caption: short(1800).describe('인스타그램 캡션 본문 (해시태그 제외)'),
  hashtags: z
    .array(z.string().regex(/^#[^\s#]+$/, '해시태그는 # 으로 시작하고 공백이 없어야 합니다'))
    .min(3)
    .max(15),
  checks: z.array(short(200)).describe('올리기 전에 사람이 확인해야 할 사실. 없으면 빈 배열'),
});

/** Gemini 응답 스키마용. 그림 파일이 필요한 장면은 뺀다. */
export const GeneratedBodySchema = ScriptBodySchema.extend({ scenes: z.array(GeneratedSceneSchema).min(5).max(7), hashtags: ScriptBodySchema.shape.hashtags.max(5) });

/** 직접 쓴 대본에만 있는 선택 필드. Gemini 응답 스키마(GeneratedBodySchema)에는 넣지 않는다 (지어내지 않게). */
const HandFields = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 KST YYYY-MM-DD').optional(),
  /** 표지에 적을 날짜. 장이 열린 날보다 늦게 올릴 때만 쓴다. 없으면 date */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 KST YYYY-MM-DD').optional(),
  sources: z.array(z.url()).optional(),
  series: z.enum(SERIES).optional(),
  /** 대조 기록. 대본을 쓰지 않은 에이전트가 확인한 사실과 그 주소 (docs/check-guide.md). 있으면 승인 없이 올라갈 수 있다 */
  verified: z.array(z.object({ fact: short(200), url: z.url() })).optional(),
};

export const ScriptSchema = ScriptBodySchema.extend({
  id: z.string().regex(/^[a-z0-9-]+$/),
  concept: z.string().min(1),
  ...HandFields,
});

/** content/scripts/<id>.json. id 는 파일 이름, concept 은 없으면 표지 제목으로 채운다. */
export const HandScriptSchema = ScriptBodySchema.extend({ concept: z.string().min(1).optional(), ...HandFields });
export type HandScript = z.infer<typeof HandScriptSchema>;

export function parseHandScript(id: string, data: unknown): Script {
  const result = HandScriptSchema.safeParse(data);
  if (!result.success) throw new Error(`content/scripts/${id}.json 형식 오류:\n${z.prettifyError(result.error)}`);
  const body = result.data;
  return ScriptSchema.parse({ ...body, id, concept: body.concept ?? body.coverTitle.join(' ') });
}

export type Scene = z.infer<typeof SceneSchema>;
export type ScriptBody = z.infer<typeof ScriptBodySchema>;
export type Script = z.infer<typeof ScriptSchema>;

/** 형식이 틀리면 어디가 틀렸는지 담아 에러를 던진다. */
export function parseScript(data: unknown): Script {
  const result = ScriptSchema.safeParse(data);
  if (!result.success) throw new Error(`script.json 형식 오류:\n${z.prettifyError(result.error)}`);
  return result.data;
}

export function parseScriptBody(data: unknown): ScriptBody {
  const result = ScriptBodySchema.safeParse(data);
  if (!result.success) throw new Error(`대본 형식 오류:\n${z.prettifyError(result.error)}`);
  return result.data;
}

export const CAPTION_MAX = 2200;
export const HASHTAG_MAX = 30;

/** 목소리 모델의 라이선스가 기계로 만들었다는 표시를 요구한다. 대본 캡션에 이미 "AI로 만들" 이 있으면 더하지 않는다 */
export const AI_NOTE = '* 목소리는 AI로 만들었어요.';

/** caption.txt 의 내용 = 캡션 + AI 표시 + 빈 줄 + 해시태그 */
export function composeCaption(script: Pick<Script, 'caption' | 'hashtags'>): string {
  const caption = script.caption.trim();
  const text = `${/AI로 만들/.test(caption) ? caption : `${caption}\n\n${AI_NOTE}`}\n\n${script.hashtags.join(' ')}`;
  if (text.length > CAPTION_MAX) throw new Error(`캡션이 ${text.length}자입니다. ${CAPTION_MAX}자 이하여야 합니다.`);
  const tags = text.match(/#[^\s#]+/g) ?? [];
  if (tags.length > HASHTAG_MAX) throw new Error(`해시태그가 ${tags.length}개입니다. ${HASHTAG_MAX}개 이하여야 합니다.`);
  return text;
}
