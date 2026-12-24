// Remotion 컴포지션이 받는 입력. 렌더(render.ts)와 Studio 미리보기가 같은 모양을 쓴다.
import { mockScript } from '../../script/mock.ts';
import type { Scene, Script } from '../../script/schema.ts';
import { VIDEO } from '../tokens.ts';

/** 첫 장면: 금융새내기 표지. 표지 위로 훅 대사가 나간다. */
export type CoverScene = { type: 'cover'; narration: string; title: string[]; mood: Script['mood'] };
export type ReelScene = (Scene | CoverScene) & {
  durationInFrames: number;
  /** public 폴더 기준 음성 파일 경로. 없으면 무음 */
  audio?: string;
};

export type ReelProps = {
  /** 교시 번호 (게시 순서, 1부터). 표지 번호와 색 테마를 정한다 */
  lesson: number;
  scenes: ReelScene[];
  /** public 폴더 기준 배경음 경로 */
  bgm?: string;
};

export function scenesOf(script: Script): Array<Scene | CoverScene> {
  return [{ type: 'cover', narration: script.hook, title: script.coverTitle, mood: script.mood }, ...script.scenes];
}

/** Studio 미리보기용: 목 대본, 1교시, 장면마다 4초, 무음 */
export const previewProps: ReelProps = {
  lesson: 1,
  scenes: scenesOf(mockScript).map((s) => ({ ...s, durationInFrames: 4 * VIDEO.fps })),
};
