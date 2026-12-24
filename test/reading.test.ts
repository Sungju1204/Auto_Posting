// 목소리에 넘길 문장: 숫자와 영어 약자를 한글로 풀고, 캡션에는 AI 표시가 붙는다.
import { describe, expect, it } from 'vitest';
import { AI_NOTE, composeCaption } from '../src/features/script/schema.ts';
import { toReading } from '../src/features/video/reading.ts';

describe('숫자 읽기', () => {
  it.each([
    ['이자 48,000원', '이자 사만팔천 원'],
    ['4만 8천 원이에요', '사만 팔천 원이에요'],
    ['1만 5천 원', '만 오천 원'],
    ['약 163만 원', '약 백육십삼만 원'],
    ['1억 원까지는', '일억 원까지는'],
    ['환율이 1,482원', '환율이 천사백팔십이 원'],
    ['연 2.5%로', '연 이 점 오 퍼센트로'],
    ['0.8퍼센트 오른', '영 점 팔 퍼센트 오른'],
    ['0.25%p 내렸어요', '영 점 이오 퍼센트포인트 내렸어요'],
    ['2027년 6월 10일, 10월', '이천이십칠 년 유월 십 일, 시월'],
    ['1년 동안, 3개월', '일 년 동안, 삼 개월'],
  ])('%s → %s', (text, reading) => expect(toReading(text)).toBe(reading));

  it.each([
    ['15시간 넘게', '열다섯 시간 넘게'],
    ['20명 중 7명', '스무 명 중 일곱 명'],
    ['2배', '두 배'],
    ['아침 9시, 19시', '아침 아홉 시, 십구 시'],
  ])('세는 말 앞은 고유어로: %s → %s', (text, reading) => expect(toReading(text)).toBe(reading));

  it.each([
    ['ETF예요. GDP와 CMA는', '이티에프예요. 지디피와 씨엠에이는'],
    ['S&P500이', '에스앤피 오백이'],
  ])('영어 약자: %s → %s', (text, reading) => expect(toReading(text)).toBe(reading));

  it('숫자가 없는 문장은 그대로 둔다', () => {
    const text = '금리가 똑같은데, 이자는 거의 두 배 차이 나요!';
    expect(toReading(text)).toBe(text);
  });
});

describe('캡션의 AI 표시', () => {
  it('없으면 더하고, 이미 있으면 두 번 넣지 않는다', () => {
    expect(composeCaption({ caption: '본문', hashtags: ['#금융'] })).toBe(`본문\n\n${AI_NOTE}\n\n#금융`);
    expect(composeCaption({ caption: '본문\n* 목소리와 그림은 AI로 만들었어요.', hashtags: ['#금융'] })).toBe('본문\n* 목소리와 그림은 AI로 만들었어요.\n\n#금융');
  });
});
