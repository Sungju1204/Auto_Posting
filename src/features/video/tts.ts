// F2: 장면별 음성. 같은 문장·같은 목소리면 저장해 둔 파일을 다시 쓴다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, sha1, UserError } from '../../lib/core.ts';
import { readWav } from './media.ts';
import { toReading } from './reading.ts';
import { openVoice, VOICE_KEY } from './voice.ts';

export type { Speech } from './plan.ts';
import type { Speech } from './plan.ts';

export function audioFileName(text: string): string {
  return `${sha1(`${VOICE_KEY}|${toReading(text)}`).slice(0, 12)}.wav`;
}

export const VOICE_DIR = path.join(ROOT, 'content', 'voice');
export const givenVoiceName = (text: string): string => `${sha1(text).slice(0, 12)}.wav`;

/**
 * content/voice/<id>/ 에 직접 넣은 음성(예: 직접 녹음한 목소리)이 있으면 그것을 쓴다. 폴더가 없으면 undefined.
 * 한 영상에 두 목소리가 섞이지 않게, 대사와 맞는 파일이 하나라도 없으면 멈춘다.
 */
export function givenVoices(id: string, texts: string[], audioDir: string, root = VOICE_DIR): Speech[] | undefined {
  const dir = path.join(root, id);
  if (!existsSync(dir)) return undefined;
  const missing = texts.filter((text) => !existsSync(path.join(dir, givenVoiceName(text))));
  if (missing.length) {
    throw new UserError(`content/voice/${id}/ 의 음성이 대본과 맞지 않습니다. 음성이 없는 대사:\n${missing.map((t) => `  - ${givenVoiceName(t)}  ${t}`).join('\n')}\n이 폴더를 지우면 프로그램의 목소리로 만듭니다.`);
  }
  mkdirSync(audioDir, { recursive: true });
  console.log(`· 음성: 직접 넣은 content/voice/${id}/ 의 ${texts.length}개를 씁니다`);
  return texts.map((text) => {
    const file = `given-${givenVoiceName(text)}`; // 만든 음성과 이름이 겹치지 않게
    copyFileSync(path.join(dir, givenVoiceName(text)), path.join(audioDir, file));
    return { file, seconds: readWav(readFileSync(path.join(audioDir, file))).seconds };
  });
}

/** 문장마다 음성을 만들어 audioDir 에 저장하고 길이를 돌려준다. 이미 만든 문장은 건너뛴다. */
export async function speakAll(texts: string[], audioDir: string): Promise<Speech[]> {
  mkdirSync(audioDir, { recursive: true });
  let say: ((text: string) => Buffer) | undefined;
  let made = 0;
  const result: Speech[] = [];
  for (const text of texts) {
    const file = audioFileName(text);
    const full = path.join(audioDir, file);
    if (!existsSync(full)) {
      say ??= await openVoice();
      writeFileSync(full, say(toReading(text)));
      made += 1;
    }
    result.push({ file, seconds: readWav(readFileSync(full)).seconds });
  }
  console.log(`· 음성: ${texts.length}개 장면 (새로 만듦 ${made}개, 저장본 ${texts.length - made}개)`);
  return result;
}
