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
- value(number 장면만): 화면에 보일 숫자 (예: 70%). 콘셉트에 글자 그대로 나온 숫자만 쓴다. 콘셉트에 숫자가 없으면 number 장면을 쓰지 않는다. left/right(compare 장면만): label 6자 이내, text 10자 이내. items(list 장면만): 항목마다 12자 이내.
- 대사(hook 포함)를 모두 합쳐 220~320자. 영상 길이가 25~40초가 되도록 맞춘다.
- 마지막 장면은 댓글이나 저장을 권하는 한 마디로 끝낸다.
- caption: 해시태그를 뺀 인스타그램 캡션 본문, 3~5줄. hashtags: 5~10개, 한글 위주. 각 항목은 # 으로 시작하고 띄어쓰기가 없다 (예: "#대학생재테크").

[사실]
- 콘셉트에 없는 수치, 금리, 세율, 한도, 제도 이름을 지어내지 않는다. 필요하면 "은행마다 달라요"처럼 일반적으로 말한다. "100%"처럼 강조용 숫자도 만들지 않는다.
- 통계·확률·"대부분 ~해요" 같은 일반화도 콘셉트에 근거가 없으면 쓰지 않는다. 운영자의 경험과 의견으로 말한다 (예: "저는 ~였어요").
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

/** 서버가 붐비는 등 잠깐 뒤 다시 하면 되는 오류 (500·503·504) */
export function isTransientError(err: unknown): boolean {
  return err instanceof ApiError && [500, 503, 504].includes(err.status);
}

/** 일시 오류면 10초·30초·60초 기다렸다가 다시 시도한다. 그래도 안 되면 마지막 오류를 던진다. */
export async function withRetry<T>(label: string, fn: () => Promise<T>, waits = [10_000, 30_000, 60_000]): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      const wait = waits[attempt];
      if (!isTransientError(err) || wait === undefined) throw err;
      console.log(`  ${label}: Gemini 가 일시적으로 응답하지 못했습니다 (HTTP ${(err as ApiError).status}). ${wait / 1000}초 뒤 다시 시도합니다 (${attempt + 1}/${waits.length})`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** 화면 글자에 나온 숫자 가운데 콘셉트에 없는 것을 checks 에 올린다 (지어낸 수치가 그대로 올라가지 않게). */
export function flagUnseenNumbers(body: ScriptBody, concept: string): ScriptBody {
  const known = new Set(concept.match(/\d+(?:[.,]\d+)?/g) ?? []);
  const checks = [...body.checks];
  body.scenes.forEach((scene, i) => {
    const shown = [scene.headline, scene.value, ...(scene.items ?? []), scene.left?.text, scene.right?.text].filter(Boolean).join(' ');
    for (const n of new Set(shown.match(/\d+(?:[.,]\d+)?/g) ?? [])) {
      if (!known.has(n)) checks.push(`장면 ${i + 1} 화면의 숫자 "${n}" 이(가) 콘셉트에 없습니다. 맞는 숫자인지 확인하세요.`);
    }
  });
  return { ...body, checks };
}

async function requestScript(ai: GoogleGenAI, model: string, contents: string): Promise<string> {
  try {
    const res = await withRetry('대본', () =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseJsonSchema: responseSchema(),
          temperature: 0.8,
        },
      }),
    );
    if (!res.text) throw new Error('Gemini 가 빈 응답을 돌려줬습니다.');
    return res.text;
  } catch (err) {
    if (isQuotaError(err)) {
      throw new UserError('Gemini 무료 한도를 넘었습니다 (대본 단계). 아직 만든 것이 없습니다. 잠시 뒤 같은 명령을 다시 실행하세요.');
    }
    throw err;
  }
}

function parseResponse(text: string): ScriptBody {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Gemini 응답이 JSON 이 아닙니다.`);
  }
  return parseScriptBody(data);
}

/** 형식이 틀리면 무엇이 틀렸는지 알려 주고 한 번만 다시 받는다. 그래도 틀리면 에러. */
export async function generateScript(concept: string): Promise<ScriptBody> {
  const ai = new GoogleGenAI({ apiKey: requireEnv('GEMINI_API_KEY') });
  const model = requireEnv('GEMINI_TEXT_MODEL');
  const prompt = `콘셉트: ${concept}`;
  const first = await requestScript(ai, model, prompt);
  let body: ScriptBody;
  try {
    body = parseResponse(first);
  } catch (err) {
    const problem = err instanceof Error ? err.message : String(err);
    console.log(`  대본 형식이 틀려 한 번 다시 받습니다:\n${problem.split('\n').map((l) => `    ${l}`).join('\n')}`);
    const second = await requestScript(ai, model, `${prompt}\n\n이전 응답이 형식 검사에서 떨어졌다. 아래 오류를 고쳐 처음부터 다시 써라.\n${problem}`);
    try {
      body = parseResponse(second);
    } catch (err2) {
      throw new Error(`${err2 instanceof Error ? err2.message : String(err2)}\n\n받은 응답(앞부분):\n${second.slice(0, 1500)}`);
    }
  }
  return flagUnseenNumbers(body, concept);
}
