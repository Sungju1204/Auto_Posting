// 예약 큐 content/queue.json. schedule 이 넣고, Actions 의 publish-due 가 그날 항목만 게시한다.
import { existsSync } from 'node:fs';
import { readJson, writeJson } from '../../lib/core.ts';
import { publishOnce, type Deps, type Posted } from './publish.ts';

export type QueueEntry = {
  id: string;
  /** KST 날짜 YYYY-MM-DD */
  date: string;
  videoUrl: string;
  caption: string;
  status: 'pending' | 'posted';
  mediaId?: string;
  permalink?: string;
  postedAt?: string;
};

export function readQueue(file: string): QueueEntry[] {
  return existsSync(file) ? readJson<QueueEntry[]>(file) : [];
}

export function writeQueue(file: string, entries: QueueEntry[]): void {
  writeJson(file, [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)));
}

/** 같은 id 가 있으면 날짜·주소·캡션을 바꾸고, 없으면 더한다. 이미 게시된 항목은 바꾸지 않는다. */
export function upsertEntry(entries: QueueEntry[], entry: Omit<QueueEntry, 'status'>): QueueEntry[] {
  const found = entries.find((e) => e.id === entry.id);
  if (found?.status === 'posted') throw new Error(`${entry.id} 는 이미 게시됐습니다 (${found.permalink ?? found.mediaId}).`);
  const next = entries.filter((e) => e.id !== entry.id);
  next.push({ ...entry, status: 'pending' });
  return next;
}

export function entryLedger(file: string, id: string) {
  const current = () => readQueue(file).find((e) => e.id === id);
  return {
    posted(): Posted | undefined {
      const e = current();
      return e?.status === 'posted' && e.mediaId ? { mediaId: e.mediaId, permalink: e.permalink ?? '', postedAt: e.postedAt ?? '' } : undefined;
    },
    record(posted: Posted): void {
      const entries = readQueue(file);
      const e = entries.find((x) => x.id === id);
      if (!e) return;
      Object.assign(e, { status: 'posted', ...posted });
      writeQueue(file, entries);
    },
  };
}

/** 오늘(KST) 날짜의 미게시 항목만 올린다. 하나라도 실패하면 에러를 던진다 (Actions 를 실패로 표시). */
export async function publishDue(deps: Deps, file: string, today: string): Promise<{ posted: number; skipped: number }> {
  const entries = readQueue(file);
  for (const e of entries.filter((x) => x.status === 'pending' && x.date < today)) {
    deps.log(`⚠ 지난 예약이 게시되지 않았습니다: ${e.id} (${e.date}). 다시 예약하거나 npm run post 로 올리세요.`);
  }
  const due = entries.filter((e) => e.date === today);
  if (!due.length) deps.log(`· ${today} 에 예약된 항목이 없습니다.`);
  let posted = 0;
  let skipped = 0;
  const failures: string[] = [];
  for (const entry of due) {
    try {
      const result = await publishOnce(deps, entry, entryLedger(file, entry.id));
      if (result.alreadyPosted) {
        skipped += 1;
        deps.log(`· ${entry.id}: 이미 게시됨 ${result.permalink}`);
      } else {
        posted += 1;
        deps.log(`✔ ${entry.id}: 게시 ${result.permalink}`);
      }
    } catch (err) {
      failures.push(`${entry.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failures.length) throw new Error(`예약 게시 실패 ${failures.length}건\n${failures.join('\n')}`);
  return { posted, skipped };
}
