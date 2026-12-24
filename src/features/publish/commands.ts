// check · post · auto · schedule · produce · schedule-made · publish-due. 실제 게시는 post · auto · publish-due 셋뿐이다.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Command } from '../../cli.ts';
import { kstDate, QUEUE_FILE, readJson, requireReel, UserError } from '../../lib/core.ts';
import { parseHandScript, parseScript, plannedScriptFile, printChecks, type Script } from '../script/index.ts';
import { InstagramClient } from './instagram.ts';
import { prepareContainer, publishOnce, realSleep, type Deps } from './publish.ts';
import { assertOrder, entryLabel, entryLedger, isStale, lessonFor, postTime, publishDue, readQueue, recordPosted, secondsUntilPost, upsertEntry, writeQueue } from './queue.ts';
import { ensureUploaded, readState, writeState } from './upload.ts';

function deps(): Deps {
  return { ig: new InstagramClient(), sleep: realSleep, log: (line) => console.log(line) };
}

/** GitHub 의 예약 실행은 몇 시간씩 늦기도 한다. 이만큼 안이면 Actions 가 직접 기다렸다가 제시각에 올린다 (produce.yml 의 제한 시간보다 짧게) */
const MAX_WAIT_SECONDS = 90 * 60;

function oneId(args: string[], usage: string): string {
  const [id] = args;
  if (!id || args.length !== 1) throw new UserError(`사용법: ${usage}`);
  return id;
}

/** content/queue.json 만 커밋하고 push 한다. PC 가 꺼져 있어도 Actions 가 읽고, 다음 교시 번호가 맞게 이어진다. */
function commitQueue(message: string): void {
  const rel = path.relative(process.cwd(), QUEUE_FILE).split(path.sep).join('/');
  execFileSync('git', ['add', rel], { stdio: 'inherit' });
  execFileSync('git', ['commit', '-m', message, '--', rel], { stdio: 'inherit' });
  // 승인이 몇 시간 뒤일 수 있어 그사이 main 이 바뀌었을 수 있다. 받아서 다시 올린다.
  let lastError: unknown;
  for (let i = 0; i < 3; i += 1) {
    try {
      if (i > 0) execFileSync('git', ['pull', '--rebase'], { stdio: 'inherit' });
      execFileSync('git', ['push'], { stdio: 'inherit' });
      return;
    } catch (err) {
      lastError = err;
      console.log(`  push 실패 (${i + 1}/3). 최신 main 을 받아 다시 시도합니다.`);
    }
  }
  throw new UserError(`content/queue.json 은 커밋했지만 push 에 실패했습니다. git pull --rebase 후 git push 를 직접 실행하세요. (${lastError instanceof Error ? lastError.message : String(lastError)})`);
}

/** 확정한 교시 번호와 영상의 번호가 다르면 다시 렌더한다 (Remotion 은 이때만 불러온다). */
async function ensureLessonRendered(id: string, lesson: number): Promise<void> {
  const { ensureLesson } = await import('../video/make.ts');
  await ensureLesson(id, lesson);
}

const scriptIn = (dir: string): Script => parseScript(readJson(path.join(dir, 'script.json')));

/** 조례는 정오까지만 올린다. 늦게 승인해도 지난 소식이 나가지 않게 한다. */
export function assertFresh(script: Pick<Script, 'series'>, now = new Date()): void {
  if (isStale(script.series, now)) throw new UserError('조례는 정오까지만 올립니다. 이 영상은 게시하지 않습니다.');
}

/** 승인을 기다리는 동안 대본이 바뀌었으면 옛 영상을 예약하지 않는다. */
function assertSameScript(id: string, made: Script): void {
  const file = plannedScriptFile(id);
  if (existsSync(file) && JSON.stringify(parseHandScript(id, readJson(file))) !== JSON.stringify(made)) {
    throw new UserError(`${id} 의 대본이 이 영상을 만든 뒤에 바뀌었습니다. 가장 최근 실행을 승인하세요.`);
  }
}

/** id 를 date 에 예약한다: 순서 확인 → 번호 확정(다르면 다시 렌더) → 업로드 → 큐 기록·push. */
export async function scheduleReel(id: string, date: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
  throw new UserError(`날짜 형식이 틀렸습니다: ${date} (예: 2026-12-27)`);
  }
  const today = kstDate();
  if (date < today) throw new UserError(`지난 날짜입니다: ${date} (오늘 ${today})`);
  const dir = requireReel(id);
  if (readState(dir).posted) throw new UserError(`${id} 는 이미 게시됐습니다: ${readState(dir).posted?.permalink}`);
  const script = scriptIn(dir);
  const { series } = script;
  assertFresh(script);
  assertSameScript(id, script);
  const queue = readQueue(QUEUE_FILE);
  const lesson = series ? 0 : lessonFor(queue, id);
  const label = entryLabel({ lesson, series, date: script.day ?? date });
  // 날짜 순서부터 확인한다 (렌더·업로드 전에)
  try {
    upsertEntry(queue, { id, lesson, ...(series ? { series } : {}), date, videoUrl: '', caption: '' });
  } catch (err) {
    throw new UserError(err instanceof Error ? err.message : String(err));
  }
  await ensureLessonRendered(id, lesson);
  const { videoUrl, caption } = await ensureUploaded(id, dir);
  const entries = upsertEntry(readQueue(QUEUE_FILE), { id, lesson, ...(series ? { series } : {}), date, videoUrl, caption });
  const sameDay = entries.filter((e) => e.date === date && e.id !== id && e.series === series);
  if (sameDay.length) console.log(`⚠ ${date} 에 이미 예약된 항목이 있습니다: ${sameDay.map((e) => e.id).join(', ')}`);
  writeQueue(QUEUE_FILE, entries);
  if (date === today && !series) console.log(`⚠ 오늘 날짜입니다. ${postTime()} 이 지났다면 Actions 의 publish 를 수동 실행하세요.`);
  commitQueue(`chore: ${label} ${id} 를 ${date} 에 예약`);
  console.log(`\n✔ 예약: ${id} → ${date} ${postTime(series)} (${label})`);
}

async function postReel(id: string): Promise<void> {
  const dir = requireReel(id);
  const entries = readQueue(QUEUE_FILE);
  const entry = entries.find((e) => e.id === id);
  if (entry?.status === 'pending') throw new UserError(`${id} 는 ${entry.date} 에 예약돼 있습니다. 두 번 올라가지 않도록 지금 게시하지 않습니다.`);
  const already = readState(dir).posted ?? entryLedger(QUEUE_FILE, id).posted();
  if (already) {
    console.log(`\n이미 게시된 영상이라 다시 올리지 않았습니다: ${already.permalink}`);
    return;
  }

  const { series } = scriptIn(dir);
  const lesson = series ? 0 : lessonFor(entries, id);
  const date = kstDate();
  const extra = series ? { series } : {};
  try {
    assertOrder(recordPosted(entries, { id, lesson, ...extra, date, videoUrl: '', caption: '' }));
  } catch (err) {
    throw new UserError(`지금 올리면 교시 순서가 어긋납니다. ${err instanceof Error ? err.message : String(err)}`);
  }
  await ensureLessonRendered(id, lesson);
  const input = await ensureUploaded(id, dir);
  const result = await publishOnce(deps(), input, {
    posted: () => readState(dir).posted ?? entryLedger(QUEUE_FILE, id).posted(),
    record: (posted) => {
      writeState(dir, { ...readState(dir), posted });
      writeQueue(QUEUE_FILE, recordPosted(readQueue(QUEUE_FILE), { id, lesson, ...extra, date, ...input, ...posted }));
    },
  });
  if (result.alreadyPosted) {
    console.log(`\n이미 게시된 영상이라 다시 올리지 않았습니다: ${result.permalink}`);
  } else {
    console.log(`\n✔ ${entryLabel({ lesson, series, date })} 게시 완료: ${result.permalink}`);
  }
  commitQueue(`chore: ${entryLabel({ lesson, series, date })} ${id} 게시 기록`);
}

export const commands: Record<string, Command> = {
  check: {
    usage: 'npm run check -- <id>   (업로드·컨테이너 생성까지만, 게시하지 않음)',
    run: async (args) => {
      const id = oneId(args, 'npm run check -- <id>');
      const dir = requireReel(id);
      const input = await ensureUploaded(id, dir);
      const containerId = await prepareContainer(deps(), input.videoUrl, input.caption);
      writeState(dir, { ...readState(dir), checked: { containerId, at: new Date().toISOString() } });
      console.log(`\n✔ FINISHED: 컨테이너 ${containerId} (게시하지 않았습니다. 24시간 뒤 만료)`);
      console.log(`올리려면: npm run post -- ${id}`);
    },
  },

  post: {
    usage: 'npm run post -- <id>   (실제 게시)',
    run: async (args) => postReel(oneId(args, 'npm run post -- <id>')),
  },

  auto: {
    usage: 'npm run auto -- "콘셉트"   (만들기 + 게시)',
    run: async (args) => {
      const arg = args.join(' ').trim();
      if (!arg) throw new UserError('콘셉트를 넣어 주세요: npm run auto -- "콘셉트"');
      const { makeReel } = await import('../video/make.ts');
      const { id, dir } = await makeReel(arg);
      // 손으로 고친 checks 를 반영하려고 파일에서 다시 읽는다
      const script = scriptIn(dir);
      if (script.checks.length) {
        printChecks(script);
        throw new UserError(`확인할 사실이 남아 있어 올리지 않았습니다. 확인하고 checks 를 비운 뒤 npm run post -- ${id}`);
      }
      await postReel(id);
    },
  },

  schedule: {
    usage: 'npm run schedule -- <id> <YYYY-MM-DD>   (그날 21:07 KST 쯤 Actions 가 게시)',
    run: async (args) => {
      const [id, date] = args;
      if (!id || !date || args.length !== 2) throw new UserError('사용법: npm run schedule -- <id> <YYYY-MM-DD>');
      await scheduleReel(id, date);
    },
  },

  produce: {
    usage: 'npm run produce   (content/scripts 의 date 있는 대본을 영상으로 만들어 업로드, 예약은 안 함)',
    run: async (args) => {
      if (args.length) throw new UserError('produce 는 인자를 받지 않습니다.');
      const { produce } = await import('./produce.ts');
      await produce();
    },
  },

  'schedule-made': {
    usage: 'npm run schedule-made   (out/produce.json 의 영상을 날짜 순서대로 예약)',
    run: async (args) => {
      if (args.length) throw new UserError('schedule-made 는 인자를 받지 않습니다.');
      const { readProduced } = await import('./produce.ts');
      const made = readProduced();
      if (!made.length) {
        console.log('예약할 영상이 없습니다 (out/produce.json 이 비어 있음).');
        return;
      }
      for (const item of made) {
        console.log(`\n▶ ${item.id} → ${item.date}`);
        await scheduleReel(item.id, item.date);
      }
    },
  },

  'release-made': {
    usage: 'npm run release-made   (GitHub Actions 용: 방금 예약한 오늘 영상을 올릴 시각까지 기다렸다가 publish 를 실행)',
    run: async (args) => {
      if (args.length) throw new UserError('release-made 는 인자를 받지 않습니다.');
      const { readProduced } = await import('./produce.ts');
      const today = readProduced().filter((p) => p.date === kstDate());
      if (!today.length) console.log('오늘 올릴 영상이 없습니다. 그날 publish 가 올립니다.');
      // 코너마다 한 번씩, 이른 시각부터
      const kinds = [...new Set(today.map((p) => p.series))].sort((a, b) => secondsUntilPost(a) - secondsUntilPost(b));
      for (const series of kinds) {
        const wait = secondsUntilPost(series);
        if (wait > MAX_WAIT_SECONDS) {
          console.log(`· ${postTime(series)}: 아직 멀어 publish 의 예약에 맡깁니다`);
          continue;
        }
        if (wait > 0) console.log(`· ${postTime(series)}: ${Math.ceil(wait / 60)}분 기다립니다`);
        await realSleep(wait * 1000);
        execFileSync('gh', ['workflow', 'run', 'publish.yml', '--ref', 'main'], { stdio: 'inherit' });
      }
    },
  },

  'publish-due': {
    usage: 'npm run publish-due   (GitHub Actions 용: 오늘 예약 항목만 게시)',
    run: async (args) => {
      if (args.length) throw new UserError('publish-due 는 인자를 받지 않습니다.');
      const today = kstDate();
      const { posted, skipped } = await publishDue(deps(), QUEUE_FILE, today);
      console.log(`\n${today}: 게시 ${posted}건, 이미 게시돼 건너뜀 ${skipped}건`);
    },
  },
};
