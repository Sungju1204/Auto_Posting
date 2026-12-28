// 음성 → 장면 길이·단어 자막·입 모양. 렌더러 없이 테스트할 수 있게 따로 둔다.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readJson, reelDir, UserError } from '../../lib/core.ts';
import type { Script } from '../script/schema.ts';
import { wavSamples } from './media.ts';
import { scenesOf, type ReelProps } from './remotion/props.ts';
import { loudness, mouthFrames, voicedSpans, wordTimings, type Word } from './timing.ts';
import { COVER_TAIL_FRAMES, DURATION, HOLD_SECONDS, LEAD_FRAMES, OUTRO_FRAMES, SCENE_TAIL_FRAMES, VIDEO, VOICE_LEVEL } from './tokens.ts';

/** voice 는 실제로 소리가 나는 구간(초). 없으면 파일 전체를 말하는 시간으로 본다. gain 은 목소리 크기를 맞추는 배율 */
export type Speech = { file: string; seconds: number; words?: Word[]; mouth?: number[]; voice?: { start: number; end: number }; gain?: number };

/** 음성 파일을 읽어 소리 나는 구간과 단어 시각, 입 모양을 더한다. */
export function analyzeSpeech(speech: Speech, narration: string, audioDir: string): Speech {
  const { samples, sampleRate } = wavSamples(readFileSync(path.join(audioDir, speech.file)));
  const level = loudness(samples, sampleRate);
  const spans = voicedSpans(level);
  if (!spans.length) throw new Error(`음성 파일에 소리가 없습니다: ${speech.file}. 이 파일을 지우고 다시 만드세요.`);
  return {
    ...speech,
    words: wordTimings(narration, level),
    mouth: mouthFrames(level, VIDEO.fps),
    voice: { start: spans[0]!.start, end: spans[spans.length - 1]!.end },
    gain: voiceGain(samples),
  };
}

/** 목소리 크기를 VOICE_LEVEL 로 맞추는 배율. 배경음·효과음과의 균형이 음성 파일마다 달라지지 않게 한다. 소리가 깨지지 않는 데까지만 키운다. */
export function voiceGain(samples: Int16Array): number {
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (const s of samples) {
    const v = Math.abs(s) / 32768;
    peak = Math.max(peak, v);
    if (v > 0.01) {
      sum += v * v;
      count += 1;
    }
  }
  if (!count) return 1;
  return Math.min(VOICE_LEVEL.rms / Math.sqrt(sum / count), VOICE_LEVEL.peak / peak);
}

/** 음성 길이로 장면 길이를 정한다. 음성 앞뒤 무음은 빼고 센다. 너무 짧으면 마지막 장면을 늘리고, 너무 길면 멈춘다. */
export function planScenes(script: Script, speeches: Speech[]): ReelProps['scenes'] {
  const { fps } = VIDEO;
  const scenes = scenesOf(script).map((scene, i) => {
    const speech = speeches[i];
    if (!speech) throw new Error(`장면 ${i} 의 음성이 없습니다`);
    const lead = scene.type === 'cover' ? LEAD_FRAMES.cover : i === 1 ? LEAD_FRAMES.first : LEAD_FRAMES.scene;
    const hold = ('hold' in scene ? scene.hold : undefined) ?? HOLD_SECONDS[scene.type] ?? 0;
    const voice = speech.voice ?? { start: 0, end: speech.seconds };
    const audioTrim = Math.max(0, Math.floor((voice.start - 0.05) * fps)); // 첫소리가 잘리지 않게 조금 남긴다
    const at = (sec: number) => lead + Math.round(sec * fps) - audioTrim;
    return {
      ...scene,
      audio: `audio/${speech.file}`,
      audioTrim,
      audioGain: speech.gain ?? 1,
      lead,
      words: (speech.words ?? []).map((w) => ({ text: w.text, strong: w.strong, from: at(w.start), to: at(w.end) })),
      mouth: (speech.mouth ?? []).slice(audioTrim),
      durationInFrames: lead + Math.ceil(voice.end * fps) - audioTrim + (scene.type === 'cover' ? COVER_TAIL_FRAMES : SCENE_TAIL_FRAMES) + Math.round(hold * fps),
    };
  });
  const total = scenes.reduce((n, s) => n + s.durationInFrames, 0);
  const min = DURATION.min * fps;
  const max = DURATION.max * fps - OUTRO_FRAMES;
  if (total > max) {
    throw new UserError(
      `영상이 ${(total / fps).toFixed(1)}초로 ${DURATION.max}초를 넘습니다. 대본(content/scripts 또는 out/${script.id}/script.json)의 narration 을 줄인 뒤\n  npm run make -- ${script.id}\n로 다시 만드세요 (바뀐 장면만 음성을 새로 만듭니다).`,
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
