// F2 입구: 콘셉트(또는 id) → out/<id>/ 에 script.json, caption.txt, video.mp4
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { idFromConcept, ID_PATTERN, readJson, reelDir } from '../../lib/core.ts';
import { composeCaption, ensureScript, printChecks, type Script } from '../script/index.ts';
import { scenesOf, type ReelProps } from './remotion/props.ts';
import { findBgm, renderReel } from './render.ts';
import { planScenes } from './plan.ts';
import { VIDEO } from './tokens.ts';
import { speakAll } from './tts.ts';

export type MadeReel = { id: string; dir: string; script: Script; video: string };

/** 인자가 이미 만든 id 면 그 폴더를, 아니면 콘셉트로 보고 id 를 만든다. */
export function resolveTarget(arg: string): { id: string; concept: string } {
  const value = arg.trim();
  if (ID_PATTERN.test(value) && existsSync(path.join(reelDir(value), 'script.json'))) {
    return { id: value, concept: readJson<Script>(path.join(reelDir(value), 'script.json')).concept };
  }
  return { id: idFromConcept(value), concept: value };
}

export async function makeReel(arg: string): Promise<MadeReel> {
  const { id, concept } = resolveTarget(arg);
  const dir = reelDir(id);
  mkdirSync(dir, { recursive: true });
  console.log(`▶ ${id}  (${concept})`);

  const script = await ensureScript(id, concept, dir);
  printChecks(script);
  writeFileSync(path.join(dir, 'caption.txt'), composeCaption(script), 'utf8');

  const audioDir = path.join(dir, 'audio');
  const speeches = await speakAll(scenesOf(script).map((s) => s.narration), audioDir);
  const scenes = planScenes(script, speeches);
  const bgmFile = findBgm();
  const props: ReelProps = { scenes, bgm: bgmFile ? `bgm/${bgmFile}` : undefined };
  const seconds = scenes.reduce((n, s) => n + s.durationInFrames, 0) / VIDEO.fps;
  console.log(`· 길이: ${seconds.toFixed(1)}초, 장면 ${scenes.length}개, 배경음 ${bgmFile ?? '없음'}`);

  const video = await renderReel(dir, audioDir, props, bgmFile);
  console.log(`✔ 완료: ${path.relative(process.cwd(), dir)}${path.sep} (video.mp4, caption.txt, script.json)`);
  return { id, dir, script, video };
}
