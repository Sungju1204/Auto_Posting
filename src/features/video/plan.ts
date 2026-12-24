// 음성 길이 → 장면 길이. 렌더러 없이 테스트할 수 있게 따로 둔다.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readJson, reelDir, UserError } from '../../lib/core.ts';
import type { Script } from '../script/schema.ts';
import { scenesOf, type ReelProps } from './remotion/props.ts';
import { DURATION, SCENE_TAIL_FRAMES, VIDEO } from './tokens.ts';

export type Speech = { file: string; seconds: number };

/** 음성 길이로 장면 길이를 정한다. 25초보다 짧으면 마지막 장면을 늘리고, 40초를 넘으면 멈춘다. */
export function planScenes(script: Script, speeches: Speech[]): ReelProps['scenes'] {
  const scenes = scenesOf(script).map((scene, i) => {
    const speech = speeches[i];
    if (!speech) throw new Error(`장면 ${i} 의 음성이 없습니다`);
    return { ...scene, audio: `audio/${speech.file}`, durationInFrames: Math.ceil(speech.seconds * VIDEO.fps) + SCENE_TAIL_FRAMES };
  });
  const total = scenes.reduce((n, s) => n + s.durationInFrames, 0);
  const min = DURATION.min * VIDEO.fps;
  const max = DURATION.max * VIDEO.fps;
  if (total > max) {
    throw new UserError(
      `영상이 ${(total / VIDEO.fps).toFixed(1)}초로 ${DURATION.max}초를 넘습니다. out/${script.id}/script.json 의 narration 을 줄인 뒤\n  npm run make -- ${script.id}\n로 다시 만드세요 (바뀐 장면만 음성을 새로 만듭니다).`,
    );
  }
  const last = scenes[scenes.length - 1];
  if (total < min && last) last.durationInFrames += min - total;
  return scenes;
}

/** out/<id>/render.json: 이 영상에 박힌 교시 번호 */
export function renderedLesson(dir: string): number | undefined {
  const file = path.join(dir, 'render.json');
  return existsSync(file) ? readJson<{ lesson: number }>(file).lesson : undefined;
}

/** 박힌 번호가 다르면 render 를 부른다. 다시 렌더했으면 true */
export async function ensureLessonWith(id: string, lesson: number, render: (id: string, lesson: number) => Promise<unknown>): Promise<boolean> {
  const current = renderedLesson(reelDir(id));
  if (current === lesson) return false;
  console.log(`· 교시 번호: 영상은 ${current ?? '?'}교시, 게시 순서는 ${lesson}교시라 다시 렌더합니다.`);
  await render(id, lesson);
  return true;
}
