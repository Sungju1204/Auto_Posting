// Actions produce: 어떤 대본을 어떤 번호로 만들지, 만들 게 없으면 승인 요청이 없는지
import { describe, expect, it } from 'vitest';
import { parseHandScript } from '../src/features/script/schema.ts';
import { mockScript } from '../src/features/script/mock.ts';
import { selectScripts, summaryMarkdown } from '../src/features/publish/produce.ts';
import type { QueueEntry } from '../src/features/publish/queue.ts';

const { id: _id, concept: _concept, ...body } = mockScript;
const hand = (id: string, date?: string) => parseHandScript(id, { ...body, ...(date ? { date } : {}), sources: ['https://example.com/a'] });
const queued = (id: string, lesson: number, date: string, status: QueueEntry['status'] = 'posted'): QueueEntry => ({ id, lesson, date, videoUrl: 'u', caption: 'c', status });

describe('직접 쓴 대본', () => {
  it('파일 이름이 id, concept 은 표지 제목, date·sources 가 남는다', () => {
    const s = hand('ep02', '2026-12-25');
    expect(s.id).toBe('ep02');
    expect(s.concept).toBe('통장 3개로 쪼개 봤어요');
    expect(s.date).toBe('2026-12-25');
    expect(s.sources).toEqual(['https://example.com/a']);
  });
  it('날짜 형식이 틀리면 에러', () => {
    expect(() => parseHandScript('ep09', { ...body, date: '12/25' })).toThrow(/형식 오류/);
  });
});

describe('selectScripts', () => {
  const queue = [queued('reel-fe04fbc2', 1, '2026-12-24')];

  it('지난 날짜·큐에 있는 대본·날짜 없는 대본은 빠지고, 날짜 순서대로 다음 번호가 붙는다', () => {
    const scripts = [hand('ep04', '2026-12-27'), hand('ep01', '2026-12-20'), hand('reel-fe04fbc2', '2026-12-26'), hand('ep02', '2026-12-25'), hand('draft')];
    const sel = selectScripts(scripts, queue, '2026-12-24');
    expect(sel.make.map((m) => [m.script.id, m.date, m.lesson])).toEqual([
      ['ep02', '2026-12-25', 2],
      ['ep04', '2026-12-27', 3],
    ]);
    expect(sel.past.map((s) => s.id)).toEqual(['ep01']);
    expect(sel.queued.map((s) => s.id)).toEqual(['reel-fe04fbc2']);
    expect(sel.undated.map((s) => s.id)).toEqual(['draft']);
  });

  it('조례·종례는 번호를 쓰지 않고, 이번에 올라온 대본만 만들 수 있다', () => {
    const close = parseHandScript('close-1228', { ...body, date: '2026-12-28', series: 'closing' });
    const scripts = [hand('ep05', '2026-12-28'), close, hand('ep06', '2026-12-29')];
    const all = selectScripts(scripts, queue, '2026-12-24').make.map((m) => [m.script.id, m.lesson]);
    expect(all).toEqual([['close-1228', 0], ['ep05', 2], ['ep06', 3]]);
    expect(selectScripts(scripts, queue, '2026-12-24', ['close-1228']).make.map((m) => m.script.id)).toEqual(['close-1228']);
  });

  it('오늘 날짜는 만든다', () => {
    expect(selectScripts([hand('ep02', '2026-12-24')], queue, '2026-12-24').make).toHaveLength(1);
  });

  it('만들 대본이 없으면 빈 목록 (승인할 것이 없다)', () => {
    const sel = selectScripts([hand('ep01', '2026-12-20')], queue, '2026-12-24');
    expect(sel.make).toEqual([]);
    expect(summaryMarkdown([], sel)).toContain('승인할 것이 없습니다');
  });

  it('예약됐어도 게시 전이면, 이번에 고친 대본은 같은 번호로 다시 만든다', () => {
    const q = [...queue, queued('ep03', 2, '2026-12-26', 'pending'), queued('ep04', 3, '2026-12-27', 'pending')];
    const scripts = [hand('ep03', '2026-12-26'), hand('reel-fe04fbc2', '2026-12-26')];
    expect(selectScripts(scripts, q, '2026-12-25', ['ep03']).make.map((m) => [m.script.id, m.date, m.lesson])).toEqual([['ep03', '2026-12-26', 2]]);
    // 고치지 않은 것과 이미 게시된 것은 건드리지 않는다
    expect(selectScripts(scripts, q, '2026-12-25').make).toEqual([]);
    expect(selectScripts(scripts, q, '2026-12-25', ['reel-fe04fbc2']).make).toEqual([]);
  });

  it('이미 예약된 날짜보다 이른 대본은 만들기 전에 멈춘다', () => {
    const q = [...queue, queued('ep03', 2, '2026-12-28', 'pending')];
    expect(() => selectScripts([hand('ep02', '2026-12-25')], q, '2026-12-24')).toThrow(/순서/);
  });
});

describe('승인 요약', () => {
  it('게시될 캡션 전문이 들어간다', async () => {
    const { composeCaption } = await import('../src/features/script/schema.ts');
    const s = hand('ep02', '2026-12-25');
    const sel = selectScripts([s], [], '2026-12-24');
    const md = summaryMarkdown([{ id: 'ep02', lesson: 1, date: '2026-12-25', videoUrl: 'https://x/ep02.mp4', script: s }], sel);
    expect(md).toContain(composeCaption(s));
    expect(md).toContain('https://example.com/a');
  });
});
