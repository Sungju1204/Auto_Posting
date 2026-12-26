// 승인 없이 올리는 조건: 대본의 숫자가 대조 기록에 모두 있어야 한다.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { approvalReason, AUTO_FROM, summaryMarkdown } from '../src/features/publish/produce.ts';
import { parseHandScript } from '../src/features/script/schema.ts';
import { unverified } from '../src/features/script/verified.ts';

const body = JSON.parse(readFileSync(path.join(process.cwd(), 'content', 'scripts', 'close-1224.json'), 'utf8')) as Record<string, unknown>;
const FACTS = [
  { fact: '코스피 5,246.43 (+0.44%)', url: 'https://www.hankyung.com/a' },
  { fact: '코스피 5,246.43 (+0.44%)', url: 'https://www.ddaily.co.kr/b' },
  { fact: '코스닥 737.23 (-0.45%)', url: 'https://www.hankyung.com/a' },
  { fact: '코스닥 737.23 (-0.45%)', url: 'https://www.ddaily.co.kr/b' },
  { fact: '기관 1.5조 원 넘게 순매수 (1조 5,440억 원)', url: 'https://www.hankyung.com/a' },
  { fact: '기관 1.5조 원 넘게 순매수 (1조 5,442억 원)', url: 'https://www.ddaily.co.kr/b' },
  { fact: '개인과 외국인 1.6조 원 가까이 순매도 (1조 1,820억 + 4,070억 원)', url: 'https://www.hankyung.com/a' },
  { fact: '개인과 외국인 1.6조 원 가까이 순매도 (1조 1,824억 + 4,067억 원)', url: 'https://www.ddaily.co.kr/b' },
  { fact: '원·달러 환율 3.5원 내린 1,335.4원', url: 'https://www.hankyung.com/a' },
];
const script = (verified: typeof FACTS | undefined, date: string = AUTO_FROM) => parseHandScript('close-261229', { ...body, date, day: undefined, ...(verified ? { verified } : {}) });

describe('대조 기록', () => {
  it('대본의 숫자가 모두 있으면 통과한다', () => {
    expect(unverified(script(FACTS))).toEqual([]);
  });

  it('기록이 없으면 통과하지 못한다', () => {
    expect(unverified(script(undefined))).toHaveLength(1);
  });

  it('빠진 숫자를 알려 준다', () => {
    expect(unverified(script(FACTS.filter((f) => !f.fact.includes('환율'))))).toEqual(['대조 기록에 없는 숫자: 1,335.4 / 3.5']);
  });

  it('같은 숫자라도 퍼센트와 돈은 따로 본다', () => {
    const s = { ...script(FACTS), caption: '물가 예상은 1.5% 였어요' };
    expect(unverified(s)).toEqual(['대조 기록에 없는 숫자: 1.5%']);
    expect(unverified({ ...s, verified: [...FACTS, { fact: '물가 예상 1.5퍼센트', url: 'https://www.ddaily.co.kr/b' }] })).toEqual([]);
  });

  it('지수를 한 매체에서만 봤거나 부호가 다르면 통과하지 못한다', () => {
    expect(unverified(script(FACTS.filter((_, i) => i !== 1))).join()).toMatch(/코스피 5,246\.43 .*두 곳/);
    expect(unverified(script(FACTS.map((f) => ({ ...f, fact: f.fact.replace('+0.44%', '-0.44%') })))).join()).toMatch(/코스피/);
    // www 와 m 은 같은 매체다
    expect(unverified(script(FACTS.map((f) => ({ ...f, url: f.url.replace('www.ddaily.co.kr', 'm.hankyung.com') })))).join()).toMatch(/두 곳/);
  });
});

describe('승인이 필요한 영상', () => {
  it('증시 코너의 사고판 금액도 한 매체에서만 봤으면 통과하지 못한다', () => {
    const one = FACTS.filter((f) => !(f.fact.startsWith('기관') && f.url.includes('ddaily')));
    expect(unverified(script(one))).toEqual(['기관 +1.5조 는 서로 다른 매체 두 곳이 필요합니다']);
  });

  it('시작 날짜 전에는 대조를 통과해도 승인을 기다린다', () => {
    expect(approvalReason(script(FACTS, '2026-12-28'))).toMatch(/직접 승인/);
    expect(approvalReason(script(FACTS))).toBeUndefined();
    expect(approvalReason(script(undefined))).toMatch(/대조 기록/);
  });

  it('실행 요약에 승인이 필요한지와 대조 기록을 적는다', () => {
    const made = (s: ReturnType<typeof script>) => {
      const approval = approvalReason(s);
      return summaryMarkdown([{ id: s.id, lesson: 0, series: s.series, date: s.date!, videoUrl: 'u', ...(approval ? { approval } : {}), script: s }], { make: [], past: [], queued: [], undated: [] });
    };
    expect(made(script(FACTS))).toMatch(/승인 없이 올라갑니다[\s\S]*대조 기록[\s\S]*hankyung/);
    expect(made(script(undefined))).toMatch(/승인하면 예약됩니다[\s\S]*승인이 필요한 이유/);
  });
});
