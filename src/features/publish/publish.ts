// F3 핵심: 컨테이너 생성 → FINISHED 확인 → 게시. 같은 영상이 두 번 올라가지 않게 막는다.
import type { IgClient } from './instagram.ts';
import { UserError } from '../../lib/core.ts';

export type Deps = {
  ig: IgClient;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
};

export const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 문서 권장: 1분 간격, 최대 5분 */
export const POLL = { intervalMs: 60_000, tries: 5 } as const;

export type Posted = { mediaId: string; permalink: string; postedAt: string };

/** 올릴 것. coverMs 는 프로필 표지로 쓸 장면(밀리초) */
export type Upload = { videoUrl: string; caption: string; coverMs?: number };

/** 컨테이너를 만들고 FINISHED 가 될 때까지 기다린다. 게시는 하지 않는다. 표지 지정 때문에 영상이 못 올라가는 일은 없게 한다. */
export async function prepareContainer(deps: Deps, input: Upload): Promise<string> {
  if (input.coverMs === undefined) return buildContainer(deps, input);
  try {
    return await buildContainer(deps, input);
  } catch (err) {
    deps.log(`⚠ 표지를 지정한 컨테이너가 실패했습니다: ${err instanceof Error ? err.message : String(err)}`);
    deps.log('  표지 지정을 빼고 한 번 더 만듭니다. 프로필에는 첫 장면이 보입니다.');
    return buildContainer(deps, { videoUrl: input.videoUrl, caption: input.caption });
  }
}

async function buildContainer(deps: Deps, input: Upload): Promise<string> {
  const containerId = await deps.ig.createReel(input.videoUrl, input.caption, input.coverMs);
  deps.log(`· 컨테이너 ${containerId} 생성, 처리 대기 (1분 간격, 최대 ${POLL.tries}분)`);
  for (let i = 1; i <= POLL.tries; i += 1) {
    await deps.sleep(POLL.intervalMs);
    const { code, detail } = await deps.ig.status(containerId);
    deps.log(`  ${i}분: ${code}`);
    if (code === 'FINISHED') return containerId;
    if (code === 'ERROR' || code === 'EXPIRED' || code === 'PUBLISHED') {
      throw new UserError(`컨테이너 상태가 ${code} 입니다${detail ? `: ${detail}` : ''}`);
    }
  }
  throw new UserError(`컨테이너가 ${POLL.tries}분 안에 FINISHED 가 되지 않았습니다. 잠시 뒤 다시 실행하세요.`);
}

const norm = (text: string) => text.replace(/\s+/g, ' ').trim();

/** 계정에 같은 캡션의 게시물이 이미 있으면 그것을 돌려준다 (기록이 날아가도 두 번 올리지 않게). */
export async function findExisting(deps: Deps, caption: string): Promise<Posted | undefined> {
  const target = norm(caption);
  const hit = (await deps.ig.recentMedia()).find((m) => m.caption !== undefined && norm(m.caption) === target);
  return hit ? { mediaId: hit.id, permalink: hit.permalink ?? '', postedAt: '' } : undefined;
}

export type Ledger = {
  /** 이미 게시한 기록 */
  posted(): Posted | undefined;
  /** 게시 직후 바로 기록한다 */
  record(posted: Posted): void;
};

/**
 * 한 번만 게시한다. 순서: 기록 확인 → 계정의 최근 게시물 확인 → 컨테이너 → 게시 → 즉시 기록.
 * 이미 올라가 있으면 게시하지 않고 alreadyPosted 로 돌려준다.
 */
export async function publishOnce(
  deps: Deps,
  input: Upload,
  ledger: Ledger,
): Promise<Posted & { alreadyPosted: boolean }> {
  const before = ledger.posted();
  if (before) return { ...before, alreadyPosted: true };
  const existing = await findExisting(deps, input.caption);
  if (existing) {
    deps.log('· 계정에 같은 캡션의 게시물이 이미 있어 게시하지 않고 기록만 합니다.');
    const posted = { ...existing, postedAt: new Date().toISOString() };
    ledger.record(posted);
    return { ...posted, alreadyPosted: true };
  }
  const containerId = await prepareContainer(deps, input);
  const mediaId = await deps.ig.publish(containerId);
  // 주소 조회가 실패해도 게시 기록은 먼저 남긴다
  const posted: Posted = { mediaId, permalink: '', postedAt: new Date().toISOString() };
  ledger.record(posted);
  posted.permalink = await deps.ig.permalink(mediaId);
  ledger.record(posted);
  return { ...posted, alreadyPosted: false };
}
