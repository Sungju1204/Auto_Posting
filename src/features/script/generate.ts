// F1: 콘셉트 → 대본 JSON (Gemini 글 모델)
import { ApiError, GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { requireEnv, UserError } from '../../lib/core.ts';
import { parseScriptBody, ScriptBodySchema, type ScriptBody } from './schema.ts';

export const SYSTEM_PROMPT = `너는 대학생 눈높이의 금융 기초 인스타그램 릴스 대본 작가다.
채널 주제: 통장, 적금, 세금, 금리, 소비 습관.

[형식]
- hook: 첫 2초에 화면과 음성으로 나갈 훅 한 문장 (25자 안팎). 콘셉트에 운영자의 경험이나 의견이 있으면 그걸 훅으로 쓴다.
- scenes: 5~7개. 각 장면 type 은 bigText(큰 글자), number(숫자 강조), compare(둘 비교), list(목록 2~4개) 중 하나. 한 유형만 반복하지 말고 섞는다.
- narration: 장면에서 읽을 대사. 친구에게 설명하는 해요체, 1~2문장, 35자 안팎. 숫자는 읽는 그대로 한글로 쓴다 (예: 70퍼센트, 3만 원).
- headline: 화면에 크게 보일 문구. 15자 이내.
- value(number 장면만): 화면에 보일 숫자 (예: 70%). left/right(compare 장면만): label 6자 이내, text 10자 이내. items(list 장면만): 항목마다 12자 이내.
- 대사(hook 포함)를 모두 합쳐 220~320자. 영상 길이가 25~40초가 되도록 맞춘다.
- 마지막 장면은 댓글이나 저장을 권하는 한 마디로 끝낸다.
- caption: 해시태그를 뺀 인스타그램 캡션 본문, 3~5줄. hashtags: 5~10개, 한글 위주.

[사실]
- 콘셉트에 없는 수치, 금리, 세율, 한도, 제도 이름을 지어내지 않는다. 필요하면 "은행마다 달라요"처럼 일반적으로 말한다.
- 일반 상식이라도 시점에 따라 바뀌거나 틀리면 곤란한 사실(세율, 한도, 금리, 제도 조건 등)을 대본에 썼다면 checks 에 "무엇을 어디서 확인해야 하는지" 한 줄씩 적는다. 확인할 게 없으면 빈 배열.

[금지]
- 특정 종목·상품·회사 추천, 수익 보장("무조건", "확실히 번다" 등) 표현.
- 키움증권 공식 계정처럼 보이는 표현 (예: "키움증권이 알려드려요"). 운영자는 개인 대학생이다.`;

/** Gemini 응답 스키마. zod 스키마를 JSON Schema 로 바꿔 넘긴다. */
export function responseSchema(): unknown {
  return z.toJSONSchema(ScriptBodySchema, { target: 'draft-7', io: 'input' });
}

/** 429(한도 초과)인지 */
export function isQuotaError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 429;
}

export async function generateScript(concept: string): Promise<ScriptBody> {
  const ai = new GoogleGenAI({ apiKey: requireEnv('GEMINI_API_KEY') });
  const model = requireEnv('GEMINI_TEXT_MODEL');
  let text: string | undefined;
  try {
    const res = await ai.models.generateContent({
      model,
      contents: `콘셉트: ${concept}`,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseJsonSchema: responseSchema(),
        temperature: 0.8,
      },
    });
    text = res.text;
  } catch (err) {
    if (isQuotaError(err)) {
      throw new UserError('Gemini 무료 한도를 넘었습니다 (대본 단계). 아직 만든 것이 없습니다. 잠시 뒤 같은 명령을 다시 실행하세요.');
    }
    throw err;
  }
  if (!text) throw new Error('Gemini 가 빈 응답을 돌려줬습니다.');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Gemini 응답이 JSON 이 아닙니다:\n${text.slice(0, 500)}`);
  }
  return parseScriptBody(data);
}
