// F2: 장면별 음성. 같은 문장·같은 목소리면 저장해 둔 파일을 다시 쓴다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { requireEnv, ROOT, sha1, UserError } from '../../lib/core.ts';
import { isQuotaError, withRetry } from '../script/generate.ts';
import { pcmToWav, readWav } from './media.ts';

export const VOICE = 'Achird';
/** 무료 등급 TTS 는 분당 3회. 요청 사이를 이만큼 벌린다 */
export const TTS_GAP_MS = 21_000;
export const STYLE = '금융 수업을 듣고 온 대학 새내기가 친구에게 알려 주듯 밝고 또렷하게, 서두르지 않는 편안한 속도로. 쉼표와 마침표에서는 잠깐 쉬고, 숫자는 또박또박';

export type { Speech } from './plan.ts';
import type { Speech } from './plan.ts';

export function audioFileName(model: string, text: string): string {
  return `${sha1(`${model}|${VOICE}|${STYLE}|${text}`).slice(0, 12)}.wav`;
}

export const VOICE_DIR = path.join(ROOT, 'content', 'voice');
export const givenVoiceName = (text: string): string => `${sha1(text).slice(0, 12)}.wav`;

/**
 * content/voice/<id>/ 에 직접 넣은 음성이 있으면 그것을 쓴다 (TTS 를 요청하지 않는다). 폴더가 없으면 undefined.
 * 한 영상에 두 목소리가 섞이지 않게, 대사와 맞는 파일이 하나라도 없으면 멈춘다.
 */
export function givenVoices(id: string, texts: string[], audioDir: string, root = VOICE_DIR): Speech[] | undefined {
  const dir = path.join(root, id);
  if (!existsSync(dir)) return undefined;
  const missing = texts.filter((text) => !existsSync(path.join(dir, givenVoiceName(text))));
  if (missing.length) {
    throw new UserError(`content/voice/${id}/ 의 음성이 대본과 맞지 않습니다. 음성이 없는 대사:\n${missing.map((t) => `  - ${givenVoiceName(t)}  ${t}`).join('\n')}\n이 폴더를 지우면 Gemini 음성으로 만듭니다.`);
  }
  mkdirSync(audioDir, { recursive: true });
  console.log(`· 음성: 직접 넣은 content/voice/${id}/ 의 ${texts.length}개를 씁니다`);
  return texts.map((text) => {
    const file = `given-${givenVoiceName(text)}`; // TTS 저장본과 이름이 겹치지 않게
    copyFileSync(path.join(dir, givenVoiceName(text)), path.join(audioDir, file));
    return { file, seconds: readWav(readFileSync(path.join(audioDir, file))).seconds };
  });
}

async function synthesize(ai: GoogleGenAI, model: string, text: string): Promise<Buffer> {
  const interaction = await ai.interactions.create({
    model,
    input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice: VOICE, language: 'ko-KR' }] },
  });
  const audio = (interaction as { output_audio?: { data?: string; mime_type?: string; sample_rate?: number; channels?: number } }).output_audio;
  if (!audio?.data) throw new Error('Gemini TTS 응답에 음성이 없습니다.');
  const bytes = Buffer.from(audio.data, 'base64');
  if (bytes.toString('ascii', 0, 4) === 'RIFF') return bytes;
  return pcmToWav(bytes, audio.sample_rate ?? 24000, audio.channels ?? 1);
}

/** 문장마다 음성을 만들어 audioDir 에 저장하고 길이를 돌려준다. 한도를 넘으면 어디까지 했는지 알려 준다. */
export async function speakAll(texts: string[], audioDir: string): Promise<Speech[]> {
  mkdirSync(audioDir, { recursive: true });
  const model = requireEnv('GEMINI_TTS_MODEL');
  let ai: GoogleGenAI | undefined;
  const result: Speech[] = [];
  let requested = 0;
  let lastAt = 0;
  for (const [i, text] of texts.entries()) {
    const file = audioFileName(model, text);
    const full = path.join(audioDir, file);
    if (!existsSync(full)) {
      const gap = lastAt + TTS_GAP_MS - Date.now();
      if (lastAt && gap > 0) {
        console.log(`  음성 ${i + 1}/${texts.length}: 분당 한도 때문에 ${Math.ceil(gap / 1000)}초 기다립니다`);
        await new Promise((resolve) => setTimeout(resolve, gap));
      }
      lastAt = Date.now();
      ai ??= new GoogleGenAI({ apiKey: requireEnv('GEMINI_API_KEY'), httpOptions: { apiVersion: 'v1beta' } });
      try {
        const client = ai;
        writeFileSync(full, await withRetry(`음성 ${i + 1}/${texts.length}`, () => synthesize(client, model, text)));
      } catch (err) {
        if (isQuotaError(err)) {
          throw new UserError(
            `Gemini 무료 한도(하루 한도 등)를 넘었습니다 (음성 단계). 대본은 저장됐고, 음성은 ${i}/${texts.length}개까지 만들었습니다.\n같은 명령을 다시 실행하면 ${i + 1}번째 장면부터 이어서 만듭니다.`,
          );
        }
        throw err;
      }
      requested += 1;
    }
    result.push({ file, seconds: readWav(readFileSync(full)).seconds });
  }
  console.log(`· 음성: ${texts.length}개 장면 (새로 요청 ${requested}개, 저장본 ${texts.length - requested}개)`);
  return result;
}
