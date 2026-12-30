// 예약 큐 content/queue.json. schedule 이 넣고, Actions 의 publish-due 가 그날 항목만 게시한다.
import { existsSync } from 'node:fs';
import { readJson, writeJson } from '../../lib/core.ts';
import { SERIES, SERIES_NAME, type Series } from '../script/schema.ts';
import { publishOnce, type Deps, type Posted } from './publish.ts';

export type QueueEntry = {
  id: string;
  /** 교시 번호 (게시 순서, 1부터). 영상 표지에 박혀 있다. 조례·종례는 0 */
  lesson: number;
  /** 조례·종례면 있다. 없으면 수업(N교시) */
  series?: Series;
  /** KST 날짜 YYYY-MM-DD */
  date: string;
  videoUrl: string;
  caption: string;
  /** 프로필 표지로 쓸 장면(밀리초). 영상 맨 끝의 표지다. 없으면 첫 프레임 */
  coverMs?: number;
  status: 'pending' | 'posted';
  mediaId?: string;
  permalink?: string;
  postedAt?: string;
};

/** 게시 시각 (KST). 이 시각부터 그날 안에 올린다. 조례는 준비되는 대로 올리고, 정오부터는 지난 소식이라 올리지 않는다 */
export const POST_AT = { closing: '18:07', week: '12:07', plan: '18:07', lesson: '20:07' } as const;

export const postTime = (series?: Series): string => (series === 'morning' ? '준비되는 대로 바로' : `${POST_AT[series ?? 'lesson']} KST 쯤`);

const kstTime = (now: Date): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);

/** 정오가 지나도 올리는 조례. 사용자가 그 편을 콕 집어 부탁했을 때만 더한다 (2026-12-30: 승인이 13:33 이라 멈춘 영상) */
const LATE_OK: ReadonlySet<string> = new Set(['open-261230']);

export const isStale = (id: string, series: Series | undefined, now = new Date()): boolean =>
  series === 'morning' && !LATE_OK.has(id) && kstTime(now) >= '12:00';

/** 올릴 시각까지 남은 초. 이미 지났거나 조례면 0 */
export function secondsUntilPost(series: Series | undefined, now = new Date()): number {
  if (series === 'morning') return 0;
  const seconds = (time: string) => Number(time.slice(0, 2)) * 3600 + Number(time.slice(3, 5)) * 60;
  return Math.max(0, seconds(POST_AT[series ?? 'lesson']) - seconds(kstTime(now)) - now.getUTCSeconds());
}

export function readQueue(file: string): QueueEntry[] {
  return existsSync(file) ? readJson<QueueEntry[]>(file) : [];
}

export function writeQueue(file: string, entries: QueueEntry[]): void {
  writeJson(file, [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)));
}

/** 사람에게 보일 이름: 3교시, 12/28 종례 */
export function entryLabel(entry: { lesson: number; series?: Series | undefined; date: string }): string {
  return entry.series ? `${Number(entry.date.slice(5, 7))}/${Number(entry.date.slice(8, 10))} ${SERIES_NAME[entry.series]}` : `${entry.lesson}교시`;
}

/** 다음 교시 번호 = 큐에서 가장 큰 번호 + 1. 이 id 가 이미 있으면 그 번호. */
export function lessonFor(entries: QueueEntry[], id: string): number {
  const found = entries.find((e) => e.id === id);
  if (found) return found.lesson;
  return Math.max(0, ...entries.map((e) => e.lesson ?? 0)) + 1;
}

/** 교시 번호 순서와 날짜 순서가 같아야 한다 (번호가 큰데 먼저 올라가면 안 된다). */
export function assertOrder(entries: QueueEntry[]): void {
  const sorted = entries.filter((e) => !e.series).sort((a, b) => a.lesson - b.lesson);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    if (cur.date < prev.date) {
      throw new Error(
        `${cur.lesson}교시(${cur.id}, ${cur.date})가 ${prev.lesson}교시(${prev.id}, ${prev.date})보다 먼저 올라가게 됩니다. 예약은 날짜 순서대로 하세요.`,
      );
    }
  }
}

/** 같은 id 가 있으면 날짜·주소·캡션을 바꾸고, 없으면 더한다. 이미 게시된 항목은 바꾸지 않는다. */
export function upsertEntry(entries: QueueEntry[], entry: Omit<QueueEntry, 'status'>): QueueEntry[] {
  const found = entries.find((e) => e.id === entry.id);
  if (found?.status === 'posted') throw new Error(`${entry.id} 는 이미 게시됐습니다 (${found.permalink ?? found.mediaId}).`);
  const next = entries.filter((e) => e.id !== entry.id);
  next.push({ ...entry, status: 'pending' });
  assertOrder(next);
  return next;
}

/** 로컬에서 바로 게시한 영상을 큐에 posted 로 기록한다 (교시 번호의 정본이 큐 하나가 되도록). */
export function recordPosted(entries: QueueEntry[], entry: Omit<QueueEntry, 'status'>): QueueEntry[] {
  const next = entries.filter((e) => e.id !== entry.id);
  next.push({ ...entry, status: 'posted' });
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

/**
 * 오늘(KST) 날짜의 미게시 항목 가운데 올릴 시각이 된 것만 올린다. 언제 몇 번을 돌려도 결과가 같다.
 * 하나라도 실패하면 에러를 던진다 (Actions 를 실패로 표시).
 */
export async function publishDue(deps: Deps, file: string, today: string, now = new Date()): Promise<{ posted: number; skipped: number }> {
  const entries = readQueue(file);
  for (const e of entries.filter((x) => x.status === 'pending' && x.date < today)) {
    deps.log(`⚠ 지난 예약이 게시되지 않았습니다: ${e.id} (${e.date}). 다시 예약하거나 npm run post 로 올리세요.`);
  }
  const notNow = (e: QueueEntry): string | undefined => {
    if (e.status === 'posted') return undefined;
    if (isStale(e.id, e.series, now)) return '정오가 지나 올리지 않습니다 (조례)';
    return secondsUntilPost(e.series, now) > 0 ? `${postTime(e.series)} 올립니다` : undefined;
  };
  // 하루 순서대로: 조례 → 종례 → 수업
  const turn = (e: QueueEntry) => (e.series ? SERIES.indexOf(e.series) : SERIES.length);
  const mine = entries.filter((e) => e.date === today).sort((a, b) => turn(a) - turn(b));
  for (const e of mine) if (notNow(e)) deps.log(`· ${e.id}: ${notNow(e)}`);
  const due = mine.filter((e) => !notNow(e));
  if (!due.length) deps.log(`· ${today}: 지금 올릴 항목이 없습니다.`);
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
