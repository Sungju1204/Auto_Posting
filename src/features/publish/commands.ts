// check · post · auto · schedule · publish-due. 실제 게시는 post · auto · publish-due 셋뿐이다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Command } from '../../cli.ts';
import { kstDate, QUEUE_FILE, readJson, requireReel, sha1, UserError, writeJson } from '../../lib/core.ts';
import { parseScript, printChecks } from '../script/index.ts';
import { uploadVideo } from './cloudinary.ts';
import { InstagramClient } from './instagram.ts';
import { prepareContainer, publishOnce, realSleep, type Deps, type Posted } from './publish.ts';
import { assertOrder, entryLedger, lessonFor, publishDue, readQueue, recordPosted, upsertEntry, writeQueue } from './queue.ts';

type State = { videoUrl?: string; videoSha1?: string; checked?: { containerId: string; at: string }; posted?: Posted };

const stateFile = (dir: string) => path.join(dir, 'publish.json');
const readState = (dir: string): State => (existsSync(stateFile(dir)) ? readJson<State>(stateFile(dir)) : {});
const writeState = (dir: string, state: State) => writeJson(stateFile(dir), state);

function deps(): Deps {
  return { ig: new InstagramClient(), sleep: realSleep, log: (line) => console.log(line) };
}

function oneId(args: string[], usage: string): string {
  const [id] = args;
  if (!id || args.length !== 1) throw new UserError(`사용법: ${usage}`);
  return id;
}

/** 같은 영상이면 이미 올린 주소를 다시 쓰고, 바뀌었으면 새로 올린다. */
async function ensureUploaded(id: string, dir: string): Promise<{ videoUrl: string; caption: string }> {
  const video = path.join(dir, 'video.mp4');
  const caption = readFileSync(path.join(dir, 'caption.txt'), 'utf8');
  const hash = sha1(readFileSync(video).toString('base64'));
  const state = readState(dir);
  if (state.videoUrl && state.videoSha1 === hash) {
    console.log(`· 업로드: 이미 올린 주소를 씁니다 ${state.videoUrl}`);
    return { videoUrl: state.videoUrl, caption };
  }
  console.log('· 업로드: Cloudinary 에 올리는 중...');
  const videoUrl = await uploadVideo(video, id);
  writeState(dir, { ...state, videoUrl, videoSha1: hash });
  console.log(`· 업로드: ${videoUrl}`);
  return { videoUrl, caption };
}

/** content/queue.json 만 커밋하고 push 한다. PC 가 꺼져 있어도 Actions 가 읽고, 다음 교시 번호가 맞게 이어진다. */
function commitQueue(message: string): void {
  const rel = path.relative(process.cwd(), QUEUE_FILE).split(path.sep).join('/');
  execFileSync('git', ['add', rel], { stdio: 'inherit' });
  execFileSync('git', ['commit', '-m', message, '--', rel], { stdio: 'inherit' });
  try {
    execFileSync('git', ['push'], { stdio: 'inherit' });
  } catch {
    throw new UserError('content/queue.json 은 커밋했지만 push 에 실패했습니다. git pull --rebase 후 git push 를 직접 실행하세요.');
  }
}

/** 확정한 교시 번호와 영상의 번호가 다르면 다시 렌더한다 (Remotion 은 이때만 불러온다). */
async function ensureLessonRendered(id: string, lesson: number): Promise<void> {
  const { ensureLesson } = await import('../video/make.ts');
  await ensureLesson(id, lesson);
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

  const lesson = lessonFor(entries, id);
  const date = kstDate();
  try {
    assertOrder(recordPosted(entries, { id, lesson, date, videoUrl: '', caption: '' }));
  } catch (err) {
    throw new UserError(`지금 올리면 교시 순서가 어긋납니다. ${err instanceof Error ? err.message : String(err)}`);
  }
  await ensureLessonRendered(id, lesson);
  const input = await ensureUploaded(id, dir);
  const result = await publishOnce(deps(), input, {
    posted: () => readState(dir).posted ?? entryLedger(QUEUE_FILE, id).posted(),
    record: (posted) => {
      writeState(dir, { ...readState(dir), posted });
      writeQueue(QUEUE_FILE, recordPosted(readQueue(QUEUE_FILE), { id, lesson, date, ...input, ...posted }));
    },
  });
  if (result.alreadyPosted) {
    console.log(`\n이미 게시된 영상이라 다시 올리지 않았습니다: ${result.permalink}`);
  } else {
    console.log(`\n✔ ${lesson}교시 게시 완료: ${result.permalink}`);
  }
  commitQueue(`chore: ${lesson}교시 ${id} 게시 기록`);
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
      const script = parseScript(readJson(path.join(dir, 'script.json')));
      if (script.checks.length) {
        printChecks(script);
        throw new UserError(`확인할 사실이 남아 있어 올리지 않았습니다. 확인하고 checks 를 비운 뒤 npm run post -- ${id}`);
      }
      await postReel(id);
    },
  },

  schedule: {
    usage: 'npm run schedule -- <id> <YYYY-MM-DD>   (그날 19:07 KST 쯤 Actions 가 게시)',
    run: async (args) => {
      const [id, date] = args;
      if (!id || !date || args.length !== 2) throw new UserError('사용법: npm run schedule -- <id> <YYYY-MM-DD>');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
        throw new UserError(`날짜 형식이 틀렸습니다: ${date} (예: 2026-12-27)`);
      }
      const today = kstDate();
      if (date < today) throw new UserError(`지난 날짜입니다: ${date} (오늘 ${today})`);
      const dir = requireReel(id);
      if (readState(dir).posted) throw new UserError(`${id} 는 이미 게시됐습니다: ${readState(dir).posted?.permalink}`);
      const queue = readQueue(QUEUE_FILE);
      const lesson = lessonFor(queue, id);
      // 날짜 순서부터 확인한다 (렌더·업로드 전에)
      try {
        upsertEntry(queue, { id, lesson, date, videoUrl: '', caption: '' });
      } catch (err) {
        throw new UserError(err instanceof Error ? err.message : String(err));
      }
      await ensureLessonRendered(id, lesson);
      const { videoUrl, caption } = await ensureUploaded(id, dir);
      const entries = upsertEntry(readQueue(QUEUE_FILE), { id, lesson, date, videoUrl, caption });
      const sameDay = entries.filter((e) => e.date === date && e.id !== id);
      if (sameDay.length) console.log(`⚠ ${date} 에 이미 예약된 항목이 있습니다: ${sameDay.map((e) => e.id).join(', ')}`);
      writeQueue(QUEUE_FILE, entries);
      if (date === today) console.log('⚠ 오늘 날짜입니다. 19:07 KST 가 지났다면 Actions 의 publish 를 수동 실행하세요.');
      commitQueue(`chore: ${lesson}교시 ${id} 를 ${date} 에 예약`);
      console.log(`\n✔ 예약: ${id} → ${date} 19:07 KST 쯤 (${lessonFor(readQueue(QUEUE_FILE), id)}교시)`);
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
