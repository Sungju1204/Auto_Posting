// F1: 콘셉트 → 대본 JSON (Gemini 글 모델)
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { requireEnv, UserError } from '../../lib/core.ts';
import { GeneratedBodySchema, parseScriptBody, type ScriptBody } from './schema.ts';

export const SYSTEM_PROMPT = `너는 인스타그램 릴스 채널 "금융새내기"의 대본 작가다.
채널 주제: 돈 공부가 처음인 누구나 볼 수 있는 금융 기초 (통장, 적금, 세금, 금리, 집, 보험, 소비 습관). 영상은 "N교시" 수업처럼 시작한다.
보는 사람: 나이와 직업을 정하지 않는다. 예시는 월급, 카드값, 월세, 장보기처럼 많은 사람이 겪는 것으로 든다. 학자금대출처럼 대학생만 겪는 예시는 콘셉트에 있을 때만 쓴다.
화자: 금융 수업을 듣고 온 새내기가 친구에게 방금 배운 걸 알려 주는 말투. 해요체, 가볍고 친근하게 ("오늘 배운 건데요", "저도 이번에 알았는데요").

[형식]
- coverTitle: 표지에 크게 들어갈 제목 두 줄. 한 줄에 공백 포함 7자 안팎(최대 9자). 질문이나 궁금증을 부르는 말 (예: ["금리가", "뭔데?"], ["통장 3개로", "쪼개 봤어요"]).
- mood: 표지 캐릭터 표정. 궁금증을 던지면 curious, 둘을 비교하면 compare, 조심할 점이면 worry, 그 밖에는 smile.
- hook: 제목이 크게 뜨는 동안 나갈 첫 대사 한 문장 (20자 안팎). 제목을 되풀이하지 않고, 제목에 없는 놀라운 사실 하나(콘셉트에 나온 숫자나 반전)를 말한다. 콘셉트에 운영자의 경험이나 의견이 있으면 그걸 훅으로 쓴다.
- scenes: 5~7개. 각 장면 type 은 bigText(큰 글자), number(숫자 강조), compare(둘 비교), list(목록 2~4개) 중 하나. 한 유형만 반복하지 말고 섞는다.
- narration: 장면에서 읽을 대사이자 자막. 수업 듣고 온 새내기가 친구에게 알려 주는 해요체, 1~2문장, 25~48자. 숫자는 읽는 그대로 한글로 쓴다 (예: 70퍼센트, 3만 원).
- 장면 하나에는 메시지 하나만 담는다. 새 숫자는 한 장면에 하나만, 문장 끝에 둔다. 쉬어 갈 곳에는 쉼표나 마침표를 찍는다. 문장은 "그런데", "그래서", "그러니까"로 잇는다.
- 강조: hook 과 narration 에서 가장 중요한 말 한 곳을 *별표*로 감싼다 (예: "이자는 거의 *두 배* 차이 나요!"). 별표는 자막에 형광펜으로 그어지고 읽지는 않는다. 조사는 별표 밖에 둔다.
- 화면 글자의 첫 단어는 대사에 나온 단어를 그대로 쓴다. 그 말을 하는 순간에 화면에 나온다.
- headline: 화면에 크게 보일 문구. 15자 이내.
- value(number 장면만): 화면에 보일 숫자 (예: 70%). 콘셉트에 글자 그대로 나온 숫자만 쓴다. 콘셉트에 숫자가 없으면 number 장면을 쓰지 않는다. left/right(compare 장면만): label 6자 이내, text 10자 이내. items(list 장면만): 항목마다 12자 이내.
- 대사(hook 포함)를 모두 합쳐 240~300자. 영상 길이가 40~50초가 되도록 맞춘다.
- 마지막 장면은 배운 것을 언제 다시 꺼내 볼지 알려 주는 한 마디로 끝낸다. 공유·댓글·태그·팔로우를 부탁하지 않는다 (인스타그램이 추천에서 뺀다).
- 교시 번호("1교시" 등)는 대본 어디에도 쓰지 않는다. 번호는 게시할 때 표지에 자동으로 붙는다. "오늘 수업"처럼 말한다.
- caption: 해시태그를 뺀 인스타그램 캡션 본문, 3~5줄. hashtags: 3~5개, 한글 위주, #금융새내기 를 꼭 넣는다. 각 항목은 # 으로 시작하고 띄어쓰기가 없다 (예: "#재테크초보").

[사실]
- 콘셉트에 없는 수치, 금리, 세율, 한도, 제도 이름을 지어내지 않는다. 필요하면 "은행마다 달라요"처럼 일반적으로 말한다. "100%"처럼 강조용 숫자도 만들지 않는다.
- 통계·확률·"대부분 ~해요" 같은 일반화도 콘셉트에 근거가 없으면 쓰지 않는다. 운영자의 경험과 의견으로 말한다 (예: "저는 ~였어요").
- 일반 상식이라도 시점에 따라 바뀌거나 틀리면 곤란한 사실(세율, 한도, 금리, 제도 조건 등)을 대본에 썼다면 checks 에 "무엇을 어디서 확인해야 하는지" 한 줄씩 적는다. 확인할 게 없으면 빈 배열.

[금지]
- 특정 종목·상품·회사 추천, 수익 보장("무조건", "확실히 번다" 등) 표현.
- 키움증권 공식 계정처럼 보이는 표현 (예: "키움증권이 알려드려요"). 운영자는 개인이고 채널은 금융새내기다.`;

/** Gemini 응답 스키마. zod 스키마를 JSON Schema 로 바꿔 넘긴다. */
export function responseSchema(): unknown {
  return z.toJSONSchema(GeneratedBodySchema, { target: 'draft-7', io: 'input' });
}

/** SDK 는 API 에 따라 ApiError·RateLimitError 등 다른 클래스를 던진다. 상태 코드만 읽는다. */
export function httpStatus(err: unknown): number | undefined {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** 분당 한도(RPM)에 걸렸으면 기다릴 초. 하루 한도 등 기다려도 안 풀리면 undefined */
export function perMinuteWait(err: unknown): number | undefined {
  if (httpStatus(err) !== 429) return undefined;
  const text = messageOf(err);
  if (/per day|daily|RPD/i.test(text)) return undefined;
  const hinted = /retry in (\d+(?:\.\d+)?)\s*s/i.exec(text);
  return hinted ? Math.min(70, Math.ceil(Number(hinted[1])) + 2) : /per minute|RPM/i.test(text) ? 30 : undefined;
}

/** 429 가운데 기다려도 안 풀리는 한도 초과(하루 한도 등)인지 */
export function isQuotaError(err: unknown): boolean {
  return httpStatus(err) === 429 && perMinuteWait(err) === undefined;
}

/**
 * 잠깐 뒤 다시 하면 되는 오류: 500·503·504, 그리고 연결 오류.
 * TTS(Interactions API)는 분당 한도를 넘기면 응답을 "TypeError: unusable" 연결 오류로 바꿔 던지기도 한다 (2026-12-24 확인).
 */
export function isTransientError(err: unknown): boolean {
  if ([500, 503, 504].includes(httpStatus(err) ?? 0)) return true;
  return err instanceof Error && err.name === 'APIConnectionError';
}

/**
 * 일시 오류면 10초·30초·60초 기다렸다가 다시 시도한다. 분당 한도면 안내된 시간만큼 기다린다 (최대 5번).
 * 그래도 안 되거나 하루 한도면 마지막 오류를 던진다.
 */
export async function withRetry<T>(label: string, fn: () => Promise<T>, waits = [10_000, 30_000, 60_000]): Promise<T> {
  let transient = 0;
  let limited = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      const rpm = perMinuteWait(err);
      let wait: number | undefined;
      if (rpm !== undefined && limited < 5) {
        limited += 1;
        wait = rpm * 1000;
        console.log(`  ${label}: 분당 요청 한도에 걸려 ${rpm}초 기다립니다 (${limited}/5)`);
      } else if (isTransientError(err) && transient < waits.length) {
        wait = waits[transient]!;
        transient += 1;
        console.log(`  ${label}: Gemini 가 일시적으로 응답하지 못했습니다 (HTTP ${httpStatus(err)}). ${wait / 1000}초 뒤 다시 시도합니다 (${transient}/${waits.length})`);
      }
      if (wait === undefined) throw err;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** 화면 글자에 나온 숫자 가운데 콘셉트에 없는 것을 checks 에 올린다 (지어낸 수치가 그대로 올라가지 않게). */
export function flagUnseenNumbers(body: ScriptBody, concept: string): ScriptBody {
  const known = new Set(concept.match(/\d+(?:[.,]\d+)?/g) ?? []);
  const checks = [...body.checks];
  body.scenes.forEach((scene, i) => {
    const shown = [...(i === 0 ? body.coverTitle : []), scene.headline, scene.value, ...(scene.items ?? []), scene.left?.text, scene.right?.text].filter(Boolean).join(' ');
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
