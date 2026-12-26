// Actions produce: content/scripts/<id>.json (date 있는 것) → 영상 → Cloudinary → out/produce.json. 예약·게시는 하지 않는다.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { kstDate, OUT_DIR, QUEUE_FILE, readJson, reelDir, ROOT, UserError, writeJson } from '../../lib/core.ts';
import { composeCaption, parseHandScript, unverified, type Script, type Series } from '../script/index.ts';
import { scenesOf } from '../video/remotion/props.ts';
import { assertOrder, entryLabel, postTime, readQueue, type QueueEntry } from './queue.ts';
import { ensureUploaded } from './upload.ts';

export const SCRIPTS_DIR = path.join(ROOT, 'content', 'scripts');
export const PRODUCED_FILE = path.join(OUT_DIR, 'produce.json');
export const PRODUCED_SUMMARY = path.join(OUT_DIR, 'produce.md');

/** approval: 사람의 승인이 필요한 이유. 없으면 승인 없이 예약한다 */
export type Produced = { id: string; lesson: number; series?: Series; date: string; videoUrl: string; approval?: string };
export type Planned = { script: Script; date: string; lesson: number };
export type Selection = { make: Planned[]; past: Script[]; queued: Script[]; undated: Script[] };

/** 이날 올리는 영상부터 대조를 통과하면 승인 없이 올린다 */
export const AUTO_FROM = '2026-12-26';

/** 사람의 승인이 필요한 이유. 없으면 바로 예약한다 */
export function approvalReason(script: Script): string | undefined {
  if (!script.date || script.date < AUTO_FROM) return `${AUTO_FROM} 전에 올리는 영상은 직접 승인합니다`;
  return unverified(script).join(' · ') || undefined;
}

/**
 * 만들 대본을 고른다: date 가 오늘(KST) 이후이고 큐에 없는 것만, 날짜 순서대로.
 * 예약됐지만 아직 게시 전인 대본을 이번에 고쳤으면(ids) 같은 번호로 다시 만든다. 승인하기 전까지는 예약된 옛 영상이 그대로 남는다.
 * 번호는 큐의 가장 큰 번호 다음부터 수업에만 차례로 붙인다 (조례·종례는 0).
 * ids 를 주면 그 대본만 본다. 다른 영상의 승인 대기를 건드리지 않게 한다.
 */
export function selectScripts(scripts: Script[], queue: QueueEntry[], today: string, ids: string[] = []): Selection {
  const entry = new Map(queue.map((e) => [e.id, e]));
  const again = (id: string) => ids.includes(id) && entry.get(id)?.status === 'pending';
  const sel: Selection = { make: [], past: [], queued: [], undated: [] };
  const due: (Script & { date: string })[] = [];
  for (const s of scripts.filter((x) => !ids.length || ids.includes(x.id))) {
    if (!s.date) sel.undated.push(s);
    else if (entry.has(s.id) && !again(s.id)) sel.queued.push(s);
    else if (s.date < today) sel.past.push(s);
    else due.push(s as Script & { date: string });
  }
  due.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const base = Math.max(0, ...queue.map((e) => e.lesson ?? 0));
  let number = base;
  sel.make = due.map((script) => ({ script, date: script.date, lesson: script.series ? 0 : (entry.get(script.id)?.lesson ?? (number += 1)) }));
  // 이미 예약된 것보다 이른 날짜면 번호와 날짜 순서가 어긋난다. 만들기 전에 멈춘다.
  try {
    assertOrder([...queue.filter((e) => !again(e.id)), ...sel.make.map(({ script, date, lesson }) => ({ id: script.id, lesson, ...(script.series ? { series: script.series } : {}), date, videoUrl: '', caption: '', status: 'pending' as const }))]);
  } catch (err) {
    throw new UserError(`대본 날짜가 이미 예약된 항목과 순서가 어긋납니다. ${err instanceof Error ? err.message : String(err)}`);
  }
  return sel;
}

export function loadScripts(dir = SCRIPTS_DIR): Script[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => parseHandScript(f.replace(/\.json$/, ''), readJson(path.join(dir, f))));
}

export function readProduced(file = PRODUCED_FILE): Produced[] {
  const list = existsSync(file) ? readJson<Produced[]>(file) : [];
  return [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** 승인하는 사람이 Actions 실행 화면에서 볼 요약 (공개 로그: 키는 넣지 않는다) */
export function summaryMarkdown(made: (Produced & { script: Script })[], sel: Selection): string {
  // 한 편이라도 승인이 필요하면 모두 기다린다 (produce.yml 의 auto)
  const auto = made.length > 0 && made.every((m) => !m.approval);
  const lines = [auto ? '# 만든 영상 (대조를 통과해 승인 없이 올라갑니다)' : '# 만든 영상 (승인하면 예약됩니다)', ''];
  if (!made.length) lines.push('만들 대본이 없습니다. 승인할 것이 없습니다.', '');
  for (const m of made) {
    lines.push(`## ${entryLabel({ ...m, date: m.script.day ?? m.date })} · ${m.date} · \`${m.id}\``, '', ...(m.approval ? [`승인이 필요한 이유: ${m.approval}`, ''] : []), `올라가는 때: ${postTime(m.series)}`, '', `- 미리보기: ${m.videoUrl}`, `- 표지: ${m.script.coverTitle.join(' / ')}`);
    lines.push('', '**대사**', '');
    for (const [i, scene] of scenesOf(m.script).entries()) lines.push(`${i + 1}. ${scene.narration}`);
    // 게시되는 캡션 전문을 그대로 보여 준다. 캡션 안의 ``` 가 블록을 깨지 않게 더 긴 울타리를 쓴다
    const caption = composeCaption(m.script);
    const fence = '`'.repeat(Math.max(3, ...[...caption.matchAll(/`+/g)].map((x) => x[0].length + 1)));
    lines.push('', '**캡션 (그대로 게시됨)**', '', `${fence}text`, caption, fence);
    lines.push('', '**자료**', '', ...(m.script.sources?.length ? m.script.sources.map((u) => `- ${u}`) : ['- (없음)']));
    if (m.script.verified?.length) lines.push('', '**대조 기록**', '', ...m.script.verified.map((v) => `- ${v.fact} (${v.url})`));
    if (m.script.checks.length) lines.push('', '**⚠ 확인할 사실**', '', ...m.script.checks.map((c) => `- ${c}`));
    lines.push('');
  }
  if (sel.past.length) lines.push(`⚠ 날짜가 지나 만들지 않은 대본: ${sel.past.map((s) => `${s.id}(${s.date})`).join(', ')}`, '');
  return lines.join('\n');
}

export async function produce(today = kstDate()): Promise<Produced[]> {
  const scripts = loadScripts();
  const ids = (process.env.PRODUCE_IDS ?? '').split(/\s+/).filter(Boolean);
  if (ids.length) console.log(`· 이번에 올라온 대본: ${ids.join(', ')}`);
  const sel = selectScripts(scripts, readQueue(QUEUE_FILE), today, ids);
  for (const s of sel.past) console.log(`⚠ ${s.id}: 날짜(${s.date})가 지나 만들지 않습니다 (오늘 ${today})`);
  for (const s of sel.queued) console.log(`· ${s.id}: 이미 큐에 있어 건너뜁니다`);
  for (const s of sel.undated) console.log(`· ${s.id}: date 가 없어 건너뜁니다`);

  const made: (Produced & { script: Script })[] = [];
  if (sel.make.length) {
    const { makeReel } = await import('../video/make.ts');
    for (const { script, date, lesson } of sel.make) {
      const dir = reelDir(script.id);
      // content 쪽이 정본이다. 매번 덮어써서 고친 대본이 반영되게 한다.
      writeJson(path.join(dir, 'script.json'), script);
      await makeReel(script.id, lesson);
      const { videoUrl } = await ensureUploaded(script.id, dir);
      const approval = approvalReason(script);
      made.push({ id: script.id, lesson, ...(script.series ? { series: script.series } : {}), date, videoUrl, ...(approval ? { approval } : {}), script });
    }
  }
  const produced = made.map(({ script: _script, ...rest }) => rest);
  writeJson(PRODUCED_FILE, produced);
  writeFileSync(PRODUCED_SUMMARY, summaryMarkdown(made, sel), 'utf8');
  for (const m of made) console.log(m.approval ? `· ${m.id}: 승인을 기다립니다 (${m.approval})` : `· ${m.id}: 대조를 통과했습니다`);
  console.log(made.length ? `\n✔ ${made.length}편을 만들었습니다.` : '\n만들 대본이 없습니다.');
  return produced;
}
