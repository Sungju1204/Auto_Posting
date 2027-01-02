// F2 입구: 콘셉트(또는 id) → out/<id>/ 에 script.json, caption.txt, video.mp4
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { idFromConcept, ID_PATTERN, kstDate, QUEUE_FILE, readJson, reelDir, UserError, writeJson } from '../../lib/core.ts';
import { entryLabel, lessonFor, readQueue } from '../publish/queue.ts';
import { composeCaption, ensureScript, parseHandScript, plannedScriptFile, printChecks, ruleProblems, type Script } from '../script/index.ts';
import { assertArt } from './art.ts';
import { coverMs, scenesOf, silentScenes, totalFrames, type ReelProps } from './remotion/props.ts';
import { findBgm, renderLook, renderReel } from './render.ts';
import { analyzeSpeech, ensureLessonWith, planScenes } from './plan.ts';
import { spoken } from './timing.ts';
import { VIDEO } from './tokens.ts';
import { givenVoices, speakAll } from './tts.ts';

export type MadeReel = { id: string; dir: string; script: Script; video: string; lesson: number };

/** 인자가 이미 만든 id 면 그 폴더를, 아니면 콘셉트로 보고 id 를 만든다. */
export function resolveTarget(arg: string): { id: string; concept: string } {
  const value = arg.trim();
  if (ID_PATTERN.test(value)) {
    const planned = plannedScriptFile(value);
    if (existsSync(planned)) return { id: value, concept: parseHandScript(value, readJson(planned)).concept };
    const saved = path.join(reelDir(value), 'script.json');
    if (existsSync(saved)) return { id: value, concept: readJson<Script>(saved).concept };
    // ep02 를 콘셉트로 보고 Gemini 에게 엉뚱한 대본을 맡기지 않는다
    if (/^(ep\d+|(open|close|week|plan)-\d{4,6})$/.test(value)) throw new UserError(`content/scripts/${value}.json 이 없습니다. git pull 을 먼저 하세요.`);
  }
  return { id: idFromConcept(value), concept: value };
}

/** 영상에 박을 교시 번호와 이름표. 번호를 주지 않으면 미리 보기 번호를 쓴다 */
function numbering(script: Script, lesson?: number): { lesson: number; label: string } {
  const number = script.series ? 0 : (lesson ?? lessonFor(readQueue(QUEUE_FILE), script.id));
  return { lesson: number, label: entryLabel({ lesson: number, series: script.series, date: script.day ?? script.date ?? kstDate() }) };
}

/** 그림이 빠졌거나 규칙에 어긋난 대본은 화면을 만들기 전에 돌려보낸다 */
function assertReady(script: Script): void {
  assertArt(script);
  const problems = ruleProblems(script);
  if (problems.length) throw new UserError(`대본이 규칙에 맞지 않습니다 (docs/video-guide.md).\n${problems.map((p) => `  - ${p}`).join('\n')}`);
}

/** 올리기 전에 눈으로 보는 그림: 음성과 영상 없이 모든 장면을 한 장에 → out/<id>/look.png */
export async function lookAt(arg: string): Promise<string> {
  const { id, concept } = resolveTarget(arg);
  const dir = reelDir(id);
  mkdirSync(dir, { recursive: true });
  const script = await ensureScript(id, concept, dir);
  assertReady(script);
  return renderLook(dir, { ...numbering(script), series: script.series, scenes: silentScenes(script) });
}

/**
 * lesson 을 주지 않으면 미리 보기 번호(큐에 있으면 그 번호, 없으면 다음 번호)로 만든다.
 * 실제 번호는 post·schedule 이 확정하고, 다르면 ensureLesson 이 다시 렌더한다.
 */
export async function makeReel(arg: string, lesson?: number): Promise<MadeReel> {
  const { id, concept } = resolveTarget(arg);
  const dir = reelDir(id);
  mkdirSync(dir, { recursive: true });
  const script = await ensureScript(id, concept, dir);
  const { lesson: number, label } = numbering(script, lesson);
  console.log(`▶ ${id}  ${label}  (${concept})`);
  printChecks(script);
  assertReady(script);
  writeFileSync(path.join(dir, 'caption.txt'), composeCaption(script), 'utf8');

  const audioDir = path.join(dir, 'audio');
  const lines = scenesOf(script).map((s) => s.narration);
  const texts = lines.map(spoken);
  const voices = givenVoices(id, texts, audioDir) ?? (await speakAll(texts, audioDir));
  const speeches = voices.map((s, i) => analyzeSpeech(s, lines[i]!, audioDir));
  const scenes = planScenes(script, speeches);
  const bgmFile = findBgm();
  const props: ReelProps = { lesson: number, label, series: script.series, scenes, bgm: bgmFile ? `bgm/${bgmFile}` : undefined };
  const seconds = totalFrames(scenes) / VIDEO.fps;
  console.log(`· 길이: ${seconds.toFixed(1)}초, 장면 ${scenes.length}개, 배경음 ${bgmFile ?? '없음'}`);

  const video = await renderReel(dir, audioDir, props, bgmFile);
  writeJson(path.join(dir, 'render.json'), { lesson: number, coverMs: coverMs(scenes) });
  console.log(`✔ 완료: ${path.relative(process.cwd(), dir)}${path.sep} (video.mp4, caption.txt, script.json)`);
  return { id, dir, script, video, lesson: number };
}

/** 영상에 박힌 교시 번호가 확정 번호와 다르면 다시 렌더한다 (음성은 저장본을 쓴다). */
export function ensureLesson(id: string, lesson: number): Promise<boolean> {
  return ensureLessonWith(id, lesson, makeReel);
}
