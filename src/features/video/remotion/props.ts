// Remotion 컴포지션이 받는 입력. 렌더(render.ts)와 Studio 미리보기가 같은 모양을 쓴다.
import { mockScript } from '../../script/mock.ts';
import type { Scene, Script } from '../../script/schema.ts';
import { VIDEO } from '../tokens.ts';

/** 훅은 영상 첫 장면이 된다. */
export type HookScene = { type: 'hook'; narration: string; headline: string };
export type ReelScene = (Scene | HookScene) & {
  durationInFrames: number;
  /** public 폴더 기준 음성 파일 경로. 없으면 무음 */
  audio?: string;
};

export type ReelProps = {
  scenes: ReelScene[];
  /** public 폴더 기준 배경음 경로 */
  bgm?: string;
};

export function scenesOf(script: Script): Array<Scene | HookScene> {
  return [{ type: 'hook', narration: script.hook, headline: script.hook }, ...script.scenes];
}

/** Studio 미리보기용: 목 대본, 장면마다 4초, 무음 */
export const previewProps: ReelProps = {
  scenes: scenesOf(mockScript).map((s) => ({ ...s, durationInFrames: 4 * VIDEO.fps })),
};
