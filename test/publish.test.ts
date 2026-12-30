// 인스타그램을 목으로 바꿔 끼워 게시 흐름과 중복 방지를 확인한다. 실제 호출은 하지 않는다.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ContainerStatus, IgClient, RecentMedia } from '../src/features/publish/instagram.ts';
import { publishOnce, type Deps, type Posted } from '../src/features/publish/publish.ts';
import { assertOrder, entryLabel, lessonFor, publishDue, readQueue, recordPosted, secondsUntilPost, upsertEntry, writeQueue } from '../src/features/publish/queue.ts';
import { assertFresh } from '../src/features/publish/commands.ts';

class MockIg implements IgClient {
  published: string[] = [];
  media: RecentMedia[] = [];
  statuses: ContainerStatus[] = ['IN_PROGRESS', 'FINISHED'];
  private captions = new Map<string, string>();
  private n = 0;
  covers: (number | undefined)[] = [];
  async createReel(_videoUrl: string, caption: string, coverMs?: number) {
    const id = `c${++this.n}`;
    this.covers.push(coverMs);
    this.captions.set(id, caption);
    return id;
  }
  async status() {
    return { code: this.statuses.shift() ?? 'FINISHED' };
  }
  async publish(containerId: string) {
    const id = `m${this.published.length + 1}`;
    this.published.push(containerId);
    this.media.unshift({ id, caption: this.captions.get(containerId), permalink: `https://www.instagram.com/reel/${id}/` });
    return id;
  }
  async permalink(mediaId: string) {
    return `https://www.instagram.com/reel/${mediaId}/`;
  }
  async recentMedia() {
    return this.media;
  }
}

let dir: string;
let file: string;
let ig: MockIg;
let deps: Deps;
const logs: string[] = [];
/** 수업까지 모두 올릴 수 있는 시각 */
const NIGHT = new Date('2026-12-27T21:30:00+09:00');

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'queue-'));
  file = path.join(dir, 'queue.json');
  ig = new MockIg();
  deps = { ig, sleep: async () => {}, log: (l) => logs.push(l) };
  writeQueue(
    file,
    upsertEntry(
      upsertEntry([], { id: 'reel-today', lesson: 1, date: '2026-12-27', videoUrl: 'https://res.cloudinary.com/x/reel-today.mp4', caption: '오늘 캡션\n\n#금융' }),
      { id: 'reel-later', lesson: 2, date: '2026-12-28', videoUrl: 'https://res.cloudinary.com/x/reel-later.mp4', caption: '내일 캡션' },
    ),
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('예약 게시 (publish-due)', () => {
  it('그날 항목만 게시하고 기록한다', async () => {
    expect(await publishDue(deps, file, '2026-12-27', NIGHT)).toEqual({ posted: 1, skipped: 0 });
    expect(ig.published).toHaveLength(1);
    const [today, later] = readQueue(file);
    expect(today).toMatchObject({ status: 'posted', mediaId: 'm1', permalink: 'https://www.instagram.com/reel/m1/' });
    expect(later?.status).toBe('pending');
  });

  it('프로필 표지로 쓸 장면을 함께 넘긴다. 없으면 첫 프레임이다', async () => {
    await publishDue(deps, file, '2026-12-27', NIGHT);
    writeQueue(file, upsertEntry(readQueue(file), { id: 'reel-cover', lesson: 3, date: '2026-12-29', videoUrl: 'https://res.cloudinary.com/x/reel-cover.mp4', caption: '표지', coverMs: 46700 }));
    await publishDue(deps, file, '2026-12-29', new Date('2026-12-29T21:30:00+09:00'));
    expect(ig.covers).toEqual([undefined, 46700]);
  });

  it('표지 지정이 실패해도 표지 없이 한 번 더 만들어 한 번만 올린다', async () => {
    writeQueue(file, upsertEntry([], { id: 'reel-cover', lesson: 1, date: '2026-12-27', videoUrl: 'https://res.cloudinary.com/x/reel-cover.mp4', caption: '표지', coverMs: 46700 }));
    ig.statuses = ['ERROR', 'FINISHED'];
    logs.length = 0;
    expect(await publishDue(deps, file, '2026-12-27', NIGHT)).toEqual({ posted: 1, skipped: 0 });
    expect(ig.covers).toEqual([46700, undefined]);
    expect(ig.published).toEqual(['c2']);
    expect(logs.join('\n')).toContain('⚠ 표지를 지정한 컨테이너가 실패했습니다');
  });

  it('표지 없이도 실패하면 게시하지 않고 이유를 던진다', async () => {
    writeQueue(file, upsertEntry([], { id: 'reel-cover', lesson: 1, date: '2026-12-27', videoUrl: 'https://res.cloudinary.com/x/reel-cover.mp4', caption: '표지', coverMs: 46700 }));
    ig.statuses = ['ERROR', 'ERROR'];
    await expect(publishDue(deps, file, '2026-12-27', NIGHT)).rejects.toThrow('ERROR');
    expect(ig.published).toEqual([]);
  });

  it('같은 날 두 번 돌려도 한 번만 게시한다', async () => {
    await publishDue(deps, file, '2026-12-27', NIGHT);
    expect(await publishDue(deps, file, '2026-12-27', NIGHT)).toEqual({ posted: 0, skipped: 1 });
    expect(ig.published).toHaveLength(1);
  });

  it('게시 뒤 큐 기록이 사라져도(커밋 실패 등) 계정의 같은 캡션을 보고 다시 올리지 않는다', async () => {
    const original = readQueue(file);
    await publishDue(deps, file, '2026-12-27', NIGHT);
    writeQueue(file, original); // 기록이 push 되지 못한 상황
    expect(await publishDue(deps, file, '2026-12-27', NIGHT)).toEqual({ posted: 0, skipped: 1 });
    expect(ig.published).toHaveLength(1);
    expect(readQueue(file)[0]?.status).toBe('posted');
  });

  it('컨테이너가 ERROR 면 실패로 끝난다', async () => {
    ig.statuses = ['ERROR'];
    await expect(publishDue(deps, file, '2026-12-27', NIGHT)).rejects.toThrow(/ERROR/);
    expect(ig.published).toHaveLength(0);
  });

  it('5분 안에 FINISHED 가 안 되면 실패로 끝난다', async () => {
    ig.statuses = Array(10).fill('IN_PROGRESS');
    await expect(publishDue(deps, file, '2026-12-27', NIGHT)).rejects.toThrow(/5분/);
    expect(ig.published).toHaveLength(0);
  });

  it('이미 게시된 항목은 다시 예약할 수 없다', async () => {
    await publishDue(deps, file, '2026-12-27', NIGHT);
    expect(() => upsertEntry(readQueue(file), { id: 'reel-today', lesson: 1, date: '2026-12-30', videoUrl: 'x', caption: 'y' })).toThrow(/이미 게시/);
  });
});

describe('바로 게시 (post)', () => {
  it('기록이 있으면 게시하지 않는다', async () => {
    let saved: Posted | undefined;
    const ledger = { posted: () => saved, record: (p: Posted) => (saved = { ...p }) };
    const input = { videoUrl: 'https://res.cloudinary.com/x/a.mp4', caption: '캡션 A' };
    const first = await publishOnce(deps, input, ledger);
    const second = await publishOnce(deps, input, ledger);
    expect(first.alreadyPosted).toBe(false);
    expect(second).toMatchObject({ alreadyPosted: true, permalink: first.permalink });
    expect(ig.published).toHaveLength(1);
  });
});

describe('교시 번호 (게시 순서)', () => {
  const entry = (id: string, lesson: number, date: string) => ({ id, lesson, date, videoUrl: 'u', caption: id });

  it('연속으로 게시·예약하면 1, 2, 3 이 붙는다', () => {
    let q = recordPosted([], entry('a', lessonFor([], 'a'), '2026-12-25'));
    q = upsertEntry(q, entry('b', lessonFor(q, 'b'), '2026-12-26'));
    q = upsertEntry(q, entry('c', lessonFor(q, 'c'), '2026-12-27'));
    expect(q.map((e) => [e.id, e.lesson])).toEqual([['a', 1], ['b', 2], ['c', 3]]);
    expect(lessonFor(q, 'b')).toBe(2); // 이미 있는 id 는 자기 번호
  });

  it('이미 있는 예약보다 이른 날짜는 거절한다', () => {
    const q = upsertEntry([], entry('a', 1, '2026-12-28'));
    expect(() => upsertEntry(q, entry('b', lessonFor(q, 'b'), '2026-12-27'))).toThrow(/2교시.*1교시.*날짜 순서/);
  });

  it('예약된 앞 교시보다 먼저 바로 게시하면 거절한다 (post 가 쓰는 검사)', () => {
    const q = upsertEntry([], entry('a', 1, '2026-12-28'));
    expect(() => assertOrder(recordPosted(q, entry('b', lessonFor(q, 'b'), '2026-12-25')))).toThrow(/2교시/);
    expect(() => assertOrder(recordPosted(q, entry('b', 2, '2026-12-28')))).not.toThrow();
  });
});

describe('조례·종례', () => {
  const lesson = (id: string, n: number, date: string) => ({ id, lesson: n, date, videoUrl: 'u', caption: id });
  const market = (id: string, series: 'morning' | 'closing', date: string) => ({ id, lesson: 0, series, date, videoUrl: 'u', caption: id });

  it('교시 번호와 날짜 순서에 끼어들지 않는다', () => {
    let q = upsertEntry([], lesson('ep05', 5, '2026-12-28'));
    q = upsertEntry(q, market('close-1228', 'closing', '2026-12-28'));
    q = upsertEntry(q, market('open-1229', 'morning', '2026-12-29'));
    expect(lessonFor(q, 'ep06')).toBe(6);
    expect(() => upsertEntry(q, lesson('ep06', 6, '2026-12-28'))).not.toThrow();
    expect(q.map(entryLabel)).toEqual(['5교시', '12/28 종례', '12/29 조례']);
  });

  const kst = (time: string) => new Date(`2026-12-27T${time}:00+09:00`);
  const queued = (id: string, lesson: number, series?: 'morning' | 'closing') => ({ id, lesson, ...(series ? { series } : {}), date: '2026-12-27', videoUrl: `https://v/${id}.mp4`, caption: id, status: 'pending' as const });
  const statuses = () => Object.fromEntries(readQueue(file).map((e) => [e.id, e.status]));

  it('올릴 시각이 된 것만 올린다: 종례는 18:07, 수업은 20:07 부터', async () => {
    writeQueue(file, [queued('ep09', 9), queued('close-1227', 0, 'closing')]);
    expect(await publishDue(deps, file, '2026-12-27', kst('18:06'))).toEqual({ posted: 0, skipped: 0 });
    expect(await publishDue(deps, file, '2026-12-27', kst('18:07'))).toEqual({ posted: 1, skipped: 0 });
    expect(statuses()).toEqual({ 'close-1227': 'posted', ep09: 'pending' });
    expect(await publishDue(deps, file, '2026-12-27', kst('20:07'))).toEqual({ posted: 1, skipped: 1 });
  });

  it('주말 총정리는 12:07, 시간표는 18:07 부터 올린다', async () => {
    writeQueue(file, [queued('ep09', 9), { ...queued('week-261227', 0), series: 'week' }, { ...queued('plan-261227', 0), series: 'plan' }]);
    expect(await publishDue(deps, file, '2026-12-27', kst('12:06'))).toEqual({ posted: 0, skipped: 0 });
    expect(await publishDue(deps, file, '2026-12-27', kst('12:07'))).toEqual({ posted: 1, skipped: 0 });
    expect(statuses()).toEqual({ ep09: 'pending', 'week-261227': 'posted', 'plan-261227': 'pending' });
    expect(await publishDue(deps, file, '2026-12-27', kst('18:07'))).toEqual({ posted: 1, skipped: 1 });
  });

  it('조례는 준비되는 대로 올리고, 정오부터는 다시 돌아도 올리지 않는다', async () => {
    writeQueue(file, [queued('open-1227', 0, 'morning'), queued('ep09', 9)]);
    expect(await publishDue(deps, file, '2026-12-27', kst('12:00'))).toEqual({ posted: 0, skipped: 0 });
    expect(await publishDue(deps, file, '2026-12-27', kst('07:20'))).toEqual({ posted: 1, skipped: 0 });
    expect(statuses()).toEqual({ 'open-1227': 'posted', ep09: 'pending' });
  });

  it('밀린 것을 한꺼번에 올리면 종례가 수업보다 먼저다', async () => {
    writeQueue(file, [queued('a-lesson', 9), queued('close-1227', 0, 'closing')]);
    const order: string[] = [];
    await publishDue({ ...deps, log: (line) => order.push(...['a-lesson', 'close-1227'].filter((id) => line.startsWith(`✔ ${id}`))) }, file, '2026-12-27', kst('23:07'));
    expect(order).toEqual(['close-1227', 'a-lesson']);
  });

  it('올릴 시각까지 남은 시간을 센다', () => {
    expect(secondsUntilPost('closing', kst('17:50'))).toBe(17 * 60);
    expect(secondsUntilPost('closing', new Date('2026-12-27T17:50:30+09:00'))).toBe(17 * 60 - 30);
    expect(secondsUntilPost(undefined, kst('21:30'))).toBe(0);
    expect(secondsUntilPost('morning', kst('07:20'))).toBe(0);
  });

  it('조례는 정오가 지나면 올리지 않는다', () => {
    expect(() => assertFresh('open-261229', { series: 'morning' }, new Date('2026-12-29T02:59:00Z'))).not.toThrow(); // 11:59 KST
    expect(() => assertFresh('open-261229', { series: 'morning' }, new Date('2026-12-29T03:00:00Z'))).toThrow(/정오/);
    expect(() => assertFresh('open-261229', { series: 'closing' }, new Date('2026-12-29T13:00:00Z'))).not.toThrow();
    expect(() => assertFresh('open-261229', {}, new Date('2026-12-29T13:00:00Z'))).not.toThrow();
    // 사용자가 콕 집어 부탁한 편만 예외다
    expect(() => assertFresh('open-261230', { series: 'morning' }, new Date('2026-12-30T05:00:00Z'))).not.toThrow();
    expect(() => assertFresh('open-261231', { series: 'morning' }, new Date('2026-12-31T05:00:00Z'))).toThrow(/정오/);
  });
});

describe('인스타그램 권한 검사', async () => {
  const { missingPermissions } = await import('../src/features/publish/instagram.ts');
  it('instagram_basic·instagram_content_publish 가 granted 면 통과', () => {
    expect(missingPermissions([
      { permission: 'instagram_basic', status: 'granted' },
      { permission: 'instagram_content_publish', status: 'granted' },
      { permission: 'ads_management', status: 'granted' },
    ])).toEqual([]);
  });
  it('빠지거나 declined 인 권한 이름을 돌려준다', () => {
    expect(missingPermissions([
      { permission: 'instagram_basic', status: 'granted' },
      { permission: 'instagram_content_publish', status: 'declined' },
    ])).toEqual(['instagram_content_publish']);
  });
});
