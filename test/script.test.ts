import { describe, expect, it } from 'vitest';
import { flagUnseenNumbers, responseSchema } from '../src/features/script/generate.ts';
import { mockScript } from '../src/features/script/mock.ts';
import { ruleProblems } from '../src/features/script/rules.ts';
import { composeCaption, parseScript, parseScriptBody, type Script } from '../src/features/script/schema.ts';
import { idFromConcept } from '../src/lib/core.ts';

describe('script.json 계약', () => {
  it('목 대본이 계약을 통과한다', () => {
    expect(parseScript(mockScript)).toEqual(mockScript);
  });

  it('장면이 5개보다 적으면 에러', () => {
    expect(() => parseScriptBody({ ...mockScript, scenes: mockScript.scenes.slice(0, 3) })).toThrow(/형식 오류/);
  });

  it('number 장면에 value 가 없으면 에러', () => {
    const scenes = mockScript.scenes.map((s) => (s.type === 'number' ? { ...s, value: undefined } : s));
    expect(() => parseScriptBody({ ...mockScript, scenes })).toThrow(/value/);
  });

  it('checks 가 없으면 에러 (빈 배열이라도 있어야 한다)', () => {
    const { checks: _drop, ...rest } = mockScript;
    expect(() => parseScriptBody(rest)).toThrow(/checks/);
  });

  it('caption.txt = 캡션 + 해시태그, 2,200자·30개 제한', () => {
    expect(composeCaption(mockScript)).toMatch(/\n\n#통장쪼개기 /);
    expect(() => composeCaption({ caption: 'a'.repeat(2200), hashtags: ['#a'] })).toThrow(/2200/);
    expect(() => composeCaption({ caption: 'a', hashtags: Array.from({ length: 31 }, (_, i) => `#t${i}`) })).toThrow(/30/);
  });

  it('Gemini 에 넘길 JSON 스키마를 만든다', () => {
    const schema = responseSchema() as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(expect.arrayContaining(['hook', 'scenes', 'caption', 'hashtags', 'checks']));
  });

  it('id 는 영문·숫자·하이픈만, 같은 콘셉트는 같은 id', () => {
    const id = idFromConcept('적금 처음 드는 법');
    expect(id).toMatch(/^reel-[0-9a-f]{8}$/);
    expect(idFromConcept(' 적금 처음 드는 법 ')).toBe(id);
  });

  it('화면 숫자가 콘셉트에 없으면 checks 에 올린다', () => {
    const { id: _i, concept, ...body } = mockScript;
    expect(flagUnseenNumbers(body, concept).checks).toEqual([]);
    const scenes = body.scenes.map((s) => (s.type === 'number' ? { ...s, value: '100%' } : s));
    expect(flagUnseenNumbers({ ...body, scenes }, concept).checks).toEqual([expect.stringMatching(/"100"/)]);
  });
});

describe('추천에서 밀리지 않는 규칙', () => {
  const picture = { type: 'bigText' as const, narration: '그림', headline: '그림', art: 'chip' };
  const plain = { type: 'recap' as const, narration: '글자', headline: '글자', items: ['하나', '둘'] };
  const script = (scenes: Script['scenes'], tags = 5, extra: Partial<Script> = {}): Script => ({ ...mockScript, id: 'ep20', date: '2027-01-02', hashtags: Array.from({ length: tags }, (_, i) => `#t${i}`), scenes, ...extra });

  it('해시태그 5개, 그림 없는 장면 3개까지는 통과한다', () => {
    expect(ruleProblems(script([picture, picture, plain, plain, plain]))).toEqual([]);
  });
  it('넘으면 무엇이 걸렸는지 알려 준다', () => {
    expect(ruleProblems(script([picture, plain, plain, plain, plain], 6))).toEqual([expect.stringMatching(/해시태그가 6개/), expect.stringMatching(/글자뿐인 장면이 4개.*장면 2 recap/)]);
  });
  it('비교 카드 안의 그림과 동전 탑도 그림으로 센다', () => {
    const compare = { type: 'compare' as const, narration: '비교', headline: '비교', left: { label: '개인', text: '-1', art: 'person' }, right: { label: '기관', text: '+1', art: 'institution' } };
    const coins = { type: 'coins' as const, narration: '동전', headline: '동전', value: '1원', towers: [1, 2] };
    expect(ruleProblems(script([compare, coins, plain, plain, plain]))).toEqual([]);
  });
  it('규칙이 생기기 전에 쓴 대본과 날짜 없는 대본은 보지 않는다', () => {
    const old = Array.from({ length: 5 }, () => plain);
    expect(ruleProblems(script(old, 7, { date: '2027-01-01' }))).toEqual([]);
    expect(ruleProblems(script(old, 7, { date: undefined }))).toEqual([]);
    expect(ruleProblems(script(old, 7, { id: 'week-270102' }))).toEqual([]);
  });
  it('그림을 넣은 흐름·목록은 항목이 3개까지다', () => {
    const flow = (items: string[]) => ({ ...mockScript, scenes: [{ type: 'flow', narration: '흐름', headline: '흐름', art: 'chip', items }, ...mockScript.scenes.slice(1)] });
    expect(() => parseScript(flow(['하나', '둘', '셋']))).not.toThrow();
    expect(() => parseScript(flow(['하나', '둘', '셋', '넷']))).toThrow(/3개까지/);
  });
});

describe('Gemini 한도 판별', async () => {
  const { isQuotaError, isTransientError, perMinuteWait } = await import('../src/features/script/generate.ts');
  const err = (status: number, message: string) => Object.assign(new Error(message), { status });

  it('분당 한도는 안내된 초 + 2 만큼 기다린다', () => {
    const e = err(429, '429 Rate limit exceeded for model gemini-3.8-flash-tts (limit: 3 requests per minute on Free Tier). Please retry in 4s');
    expect(perMinuteWait(e)).toBe(6);
    expect(isQuotaError(e)).toBe(false);
  });
  it('하루 한도는 기다리지 않고 한도 초과로 본다', () => {
    const e = err(429, 'Quota exceeded: requests per day');
    expect(perMinuteWait(e)).toBeUndefined();
    expect(isQuotaError(e)).toBe(true);
  });
  it('TTS 연결 오류(한도 초과가 바뀐 것)는 기다렸다 다시 한다', () => {
    expect(isTransientError(Object.assign(new Error('Unexpected HTTP client error: TypeError: unusable'), { name: 'APIConnectionError' }))).toBe(true);
  });
  it('429 가 아니면 한도 초과가 아니다', () => {
    expect(isQuotaError(err(503, 'high demand'))).toBe(false);
  });
});
