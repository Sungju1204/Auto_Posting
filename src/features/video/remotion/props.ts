// Remotion 컴포지션이 받는 입력. 렌더(render.ts)와 Studio 미리보기가 같은 모양을 쓴다.
import { mockScript } from '../../script/mock.ts';
import type { Scene, Script, Series } from '../../script/schema.ts';
import { splitWords, syllables, type Word } from '../timing.ts';
import { LEAD_FRAMES, OUTRO_FRAMES, SCENE_OUT_FRAMES, SCENE_TAIL_FRAMES, VIDEO } from '../tokens.ts';

/** 첫 장면: 여는 화면. 표지 제목이 크게 박히고 훅 대사가 나간다. 같은 제목의 표지는 영상 맨 끝에 나온다. */
export type CoverScene = { type: 'cover'; narration: string; title: string[]; mood: Script['mood'] };

/** 단어 자막 하나. 프레임은 장면 처음이 0 */
export type CaptionWord = { text: string; from: number; to: number; strong: Word['strong'] };

export type ReelScene = (Scene | CoverScene) & {
  durationInFrames: number;
  /** 말을 시작하는 프레임 (장면 처음이 0) */
  lead: number;
  words: CaptionWord[];
  /** 말을 시작한 뒤 프레임마다 입을 벌리는 정도 (0~1) */
  mouth: number[];
  /** public 폴더 기준 음성 파일 경로. 없으면 무음 */
  audio?: string;
  /** 음성 파일에서 잘라 낼 앞쪽 무음 (프레임) */
  audioTrim?: number;
  /** 음성 크기 배율 */
  audioGain?: number;
};

export type ReelProps = {
  /** 교시 번호 (게시 순서, 1부터). 색 테마를 정한다. 조례·종례는 0 */
  lesson: number;
  /** 표지 왼쪽 위 이름표. 없으면 N교시 */
  label?: string;
  /** 조례·종례면 그 색과 옷차림을 쓴다 */
  series?: Series | undefined;
  scenes: ReelScene[];
  /** public 폴더 기준 배경음 경로 */
  bgm?: string;
};

/** 영상 전체 프레임: 장면 + 맨 끝의 표지 */
export const totalFrames = (scenes: ReelScene[]): number => scenes.reduce((n, s) => n + s.durationInFrames, OUTRO_FRAMES);

/** 인스타그램 표지로 쓸 장면(밀리초): 맨 끝 표지의 한가운데 */
export const coverMs = (scenes: ReelScene[]): number => Math.round(((totalFrames(scenes) - OUTRO_FRAMES / 2) / VIDEO.fps) * 1000);

/** 장면마다 내용이 다 나온 프레임. 화면 검사와 look 이 이 순간을 본다 */
export function settledFrames(scenes: ReelScene[]): Array<{ at: number; name: string }> {
  let start = 0;
  return scenes.map((scene, i) => {
    start += scene.durationInFrames;
    return { at: start - (scene.type === 'cover' ? 1 : SCENE_OUT_FRAMES + 1), name: scene.type === 'cover' ? '여는 화면' : `장면 ${i} ${scene.type}` };
  });
}

export function scenesOf(script: Script): Array<Scene | CoverScene> {
  return [{ type: 'cover', narration: script.hook, title: script.coverTitle, mood: script.mood }, ...script.scenes];
}

/** 음성이 없을 때(Studio) 글자 수 비율로 단어 시각을 매긴다. */
function evenWords(narration: string, lead: number, frames: number): CaptionWord[] {
  const words = splitWords(narration);
  const total = words.reduce((n, w) => n + syllables(w.text), 0);
  let at = lead;
  return words.map((w) => {
    const from = at;
    at += (syllables(w.text) / total) * frames;
    return { ...w, from: Math.round(from), to: Math.round(at) };
  });
}

/** 음성 없이 장면마다 5초. Studio 미리보기와 look 이 쓴다 */
export const silentScenes = (script: Script): ReelScene[] =>
  scenesOf(script).map((s) => {
    const durationInFrames = 5 * VIDEO.fps;
    const lead = LEAD_FRAMES.scene;
    return { ...s, durationInFrames, lead, mouth: [], words: evenWords(s.narration, lead, durationInFrames - lead - SCENE_TAIL_FRAMES) };
  });

/** Studio 미리보기용: 목 대본, 1교시 */
export const previewProps: ReelProps = { lesson: 1, scenes: silentScenes(mockScript) };
