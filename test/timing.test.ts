// 단어 자막 시각: 쉼을 문장부호에 맞추고, 그 사이는 읽는 글자 수로 나눈다.
import { describe, expect, it } from 'vitest';
import { loudness, mouthFrames, splitWords, spoken, syllables, wordTimings } from '../src/features/video/timing.ts';

const RATE = 24000;
/** [소리 초, 쉼 초, 소리 초, …] 로 만든 가짜 음성 */
function voice(...parts: number[]): Int16Array {
  const out: number[] = [];
  parts.forEach((sec, i) => {
    for (let k = 0; k < sec * RATE; k += 1) out.push(i % 2 ? 0 : Math.round(9000 * Math.sin((k * 2 * Math.PI * 180) / RATE)));
  });
  return Int16Array.from(out);
}

describe('강조 표시', () => {
  it('*별표* 는 읽지 않고 강조로만 쓴다', () => {
    expect(spoken('이자가 *4만 8천 원*이에요.')).toBe('이자가 4만 8천 원이에요.');
    expect(splitWords('이자가 *4만 8천 원*이에요. 끝!')).toEqual([
      { text: '이자가', strong: null },
      { text: '4만', strong: [0, 2] },
      { text: '8천', strong: [0, 2] },
      { text: '원이에요.', strong: [0, 1] }, // 형광펜은 별표 안쪽 글자에만 긋는다
      { text: '끝!', strong: null },
    ]);
  });
});

describe('읽는 글자 수', () => {
  it.each([
    ['예금은', 3],
    ['120만', 4], // 백이십만
    ['48,000원', 5], // 사만팔천원
    ['10만', 2], // 십만
    ['4%', 4], // 사퍼센트
    ['2026년', 6], // 이천이십육년
  ])('%s → %d', (word, count) => expect(syllables(word)).toBe(count));
});

describe('단어 시각', () => {
  it('쉼표 뒤 단어는 쉼이 끝나는 순간에 시작한다', () => {
    const level = loudness(voice(1.2, 0.4, 0.9), RATE);
    const words = wordTimings('예금은 목돈을 맡기고, 적금은 매달 넣어요.', level);
    expect(words.map((w) => w.text)).toEqual(['예금은', '목돈을', '맡기고,', '적금은', '매달', '넣어요.']);
    expect(words[2]!.end).toBeCloseTo(1.2, 1);
    expect(words[3]!.start).toBeCloseTo(1.6, 1);
    expect(words[1]!.start).toBeCloseTo(0.4, 1);
    for (let i = 1; i < words.length; i += 1) expect(words[i]!.start).toBeGreaterThanOrEqual(words[i - 1]!.end - 1e-6);
  });

  it('앞 문장이 느려도 뒤 문장의 쉼 자리가 밀리지 않는다', () => {
    // 앞 문장은 글자당 0.21초, 뒤 문장은 0.13초로 빠르다. 쉼표가 없는 "되면" 뒤에서도 쉰다.
    const words = wordTimings('회사가 돈을 나눠요. 연말이 되면 배당 이야기가 많아져요.', loudness(voice(1.7, 0.45, 0.75, 0.35, 1.35), RATE));
    expect(words.find((w) => w.text === '연말이')!.start).toBeCloseTo(2.15, 1);
    expect(words.find((w) => w.text === '배당')!.start).toBeCloseTo(3.25, 1);
  });

  it('받침 때문에 생긴 짧은 틈은 쉼으로 보지 않는다', () => {
    const words = wordTimings('예금은 목돈을 맡겨요.', loudness(voice(0.6, 0.12, 0.9), RATE));
    expect(words[1]!.start).toBeLessThan(0.62);
  });

  it('쉼이 없어도 글자 수대로 나뉜다', () => {
    const words = wordTimings('한 번에 맡기는 돈', loudness(voice(1.4), RATE));
    expect(words[2]!.start).toBeCloseTo(0.6, 1);
  });

  it('입은 소리가 날 때만 벌어진다', () => {
    const mouth = mouthFrames(loudness(voice(0.5, 0.5), RATE), 30);
    expect(mouth[5]).toBeGreaterThan(0.5);
    expect(mouth[25]).toBe(0);
  });
});
