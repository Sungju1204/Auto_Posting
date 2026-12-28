// out/<id>/publish.json 상태와 Cloudinary 업로드. 같은 영상이면 다시 올리지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readJson, sha1, writeJson } from '../../lib/core.ts';
import { uploadVideo } from './cloudinary.ts';
import type { Posted, Upload } from './publish.ts';

export type State = { videoUrl?: string; videoSha1?: string; checked?: { containerId: string; at: string }; posted?: Posted };

const stateFile = (dir: string) => path.join(dir, 'publish.json');
export const readState = (dir: string): State => (existsSync(stateFile(dir)) ? readJson<State>(stateFile(dir)) : {});
export const writeState = (dir: string, state: State) => writeJson(stateFile(dir), state);

/** 같은 영상이면 이미 올린 주소를 다시 쓰고, 바뀌었으면 새로 올린다. */
export async function ensureUploaded(id: string, dir: string): Promise<Upload> {
  const video = path.join(dir, 'video.mp4');
  const caption = readFileSync(path.join(dir, 'caption.txt'), 'utf8');
  const { coverMs } = readJson<{ coverMs?: number }>(path.join(dir, 'render.json'));
  const rest = { caption, ...(coverMs === undefined ? {} : { coverMs }) };
  const hash = sha1(readFileSync(video).toString('base64'));
  const state = readState(dir);
  if (state.videoUrl && state.videoSha1 === hash) {
    console.log(`· 업로드: 이미 올린 주소를 씁니다 ${state.videoUrl}`);
    return { videoUrl: state.videoUrl, ...rest };
  }
  console.log('· 업로드: Cloudinary 에 올리는 중...');
  const videoUrl = await uploadVideo(video, id, hash);
  writeState(dir, { ...state, videoUrl, videoSha1: hash });
  console.log(`· 업로드: ${videoUrl}`);
  return { videoUrl, ...rest };
}
