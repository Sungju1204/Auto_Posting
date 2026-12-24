// F1 대본의 모양. docs/contract.md 의 "script.json" 이 정본이다.
import { z } from 'zod';

export const SCENE_TYPES = ['bigText', 'number', 'compare', 'list'] as const;
/** 표지 캐릭터 표정. BrandCover.tsx 의 Mood 와 같다. */
export const MOODS = ['smile', 'curious', 'compare', 'worry'] as const;

const short = (max: number) => z.string().trim().min(1).max(max);

const Side = z.object({ label: short(12), text: short(24) });

export const SceneSchema = z
  .object({
    type: z.enum(SCENE_TYPES).describe('bigText=큰 글자, number=숫자 강조, compare=둘 비교, list=목록'),
    narration: short(120).describe('이 장면에서 읽을 대사. 해요체 1~2문장'),
    headline: short(30).describe('화면에 크게 보일 짧은 문구'),
    value: short(12).optional().describe('number 장면의 숫자 (콘셉트에 있는 숫자만)'),
    items: z.array(short(24)).min(2).max(4).optional().describe('list 장면의 항목 2~4개'),
    left: Side.optional().describe('compare 장면의 왼쪽'),
    right: Side.optional().describe('compare 장면의 오른쪽'),
  })
  .superRefine((scene, ctx) => {
    const need = (field: 'value' | 'items' | 'left' | 'right') => {
      if (scene[field] === undefined) ctx.addIssue({ code: 'custom', message: `${scene.type} 장면에는 ${field} 가 필요합니다`, path: [field] });
    };
    if (scene.type === 'number') need('value');
    if (scene.type === 'list') need('items');
    if (scene.type === 'compare') {
      need('left');
      need('right');
    }
  });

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

/** 직접 쓴 대본에만 있는 선택 필드. Gemini 응답 스키마(ScriptBodySchema)에는 넣지 않는다 (지어내지 않게). */
const HandFields = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 KST YYYY-MM-DD').optional(),
  sources: z.array(z.url()).optional(),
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

/** caption.txt 의 내용 = 캡션 + 빈 줄 + 해시태그 */
export function composeCaption(script: Pick<Script, 'caption' | 'hashtags'>): string {
  const text = `${script.caption.trim()}\n\n${script.hashtags.join(' ')}`;
  if (text.length > CAPTION_MAX) throw new Error(`캡션이 ${text.length}자입니다. ${CAPTION_MAX}자 이하여야 합니다.`);
  const tags = text.match(/#[^\s#]+/g) ?? [];
  if (tags.length > HASHTAG_MAX) throw new Error(`해시태그가 ${tags.length}개입니다. ${HASHTAG_MAX}개 이하여야 합니다.`);
  return text;
}
