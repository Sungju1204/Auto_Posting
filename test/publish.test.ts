// 인스타그램을 목으로 바꿔 끼워 게시 흐름과 중복 방지를 확인한다. 실제 호출은 하지 않는다.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ContainerStatus, IgClient, RecentMedia } from '../src/features/publish/instagram.ts';
import { publishOnce, type Deps, type Posted } from '../src/features/publish/publish.ts';
import { publishDue, readQueue, upsertEntry, writeQueue } from '../src/features/publish/queue.ts';

class MockIg implements IgClient {
  published: string[] = [];
  media: RecentMedia[] = [];
  statuses: ContainerStatus[] = ['IN_PROGRESS', 'FINISHED'];
  private captions = new Map<string, string>();
  private n = 0;
  async createReel(_videoUrl: string, caption: string) {
    const id = `c${++this.n}`;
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

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'queue-'));
  file = path.join(dir, 'queue.json');
  ig = new MockIg();
  deps = { ig, sleep: async () => {}, log: (l) => logs.push(l) };
  writeQueue(
    file,
    upsertEntry(
      upsertEntry([], { id: 'reel-today', date: '2026-12-27', videoUrl: 'https://res.cloudinary.com/x/reel-today.mp4', caption: '오늘 캡션\n\n#금융' }),
      { id: 'reel-later', date: '2026-12-28', videoUrl: 'https://res.cloudinary.com/x/reel-later.mp4', caption: '내일 캡션' },
    ),
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('예약 게시 (publish-due)', () => {
  it('그날 항목만 게시하고 기록한다', async () => {
    expect(await publishDue(deps, file, '2026-12-27')).toEqual({ posted: 1, skipped: 0 });
    expect(ig.published).toHaveLength(1);
    const [today, later] = readQueue(file);
    expect(today).toMatchObject({ status: 'posted', mediaId: 'm1', permalink: 'https://www.instagram.com/reel/m1/' });
    expect(later?.status).toBe('pending');
  });

  it('같은 날 두 번 돌려도 한 번만 게시한다', async () => {
    await publishDue(deps, file, '2026-12-27');
    expect(await publishDue(deps, file, '2026-12-27')).toEqual({ posted: 0, skipped: 1 });
    expect(ig.published).toHaveLength(1);
  });

  it('게시 뒤 큐 기록이 사라져도(커밋 실패 등) 계정의 같은 캡션을 보고 다시 올리지 않는다', async () => {
    const original = readQueue(file);
    await publishDue(deps, file, '2026-12-27');
    writeQueue(file, original); // 기록이 push 되지 못한 상황
    expect(await publishDue(deps, file, '2026-12-27')).toEqual({ posted: 0, skipped: 1 });
    expect(ig.published).toHaveLength(1);
    expect(readQueue(file)[0]?.status).toBe('posted');
  });

  it('컨테이너가 ERROR 면 실패로 끝난다', async () => {
    ig.statuses = ['ERROR'];
    await expect(publishDue(deps, file, '2026-12-27')).rejects.toThrow(/ERROR/);
    expect(ig.published).toHaveLength(0);
  });

  it('5분 안에 FINISHED 가 안 되면 실패로 끝난다', async () => {
    ig.statuses = Array(10).fill('IN_PROGRESS');
    await expect(publishDue(deps, file, '2026-12-27')).rejects.toThrow(/5분/);
    expect(ig.published).toHaveLength(0);
  });

  it('이미 게시된 항목은 다시 예약할 수 없다', async () => {
    await publishDue(deps, file, '2026-12-27');
    expect(() => upsertEntry(readQueue(file), { id: 'reel-today', date: '2026-12-30', videoUrl: 'x', caption: 'y' })).toThrow(/이미 게시/);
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
