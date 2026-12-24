// 목소리: Supertonic 3 공개 모델을 이 컴퓨터(또는 Actions)에서 직접 돌린다. 키도 하루 한도도 없다.
// 모델 라이선스(OpenRAIL-M)가 기계로 만들었다는 표시를 요구해서 캡션에 AI 표시가 붙는다 (script/schema.ts 의 AI_NOTE).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ROOT, UserError } from '../../lib/core.ts';
import { pcmToWav } from './media.ts';

const MODEL = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11';
const MODEL_URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${MODEL}.tar.bz2`;
const MODEL_SHA256 = '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427';
const CACHE = path.join(ROOT, '.cache', 'voice');

/** 목소리 번호(0~9), 속도, 다듬는 횟수. 바꾸면 앞으로 만드는 영상의 목소리가 모두 바뀐다 */
export const VOICE = { speaker: 5, speed: 1, steps: 12 } as const;
/** 음성 저장본 이름에 들어가는 값. 모델이나 목소리가 바뀌면 새로 만든다 */
export const VOICE_KEY = `${MODEL}|${VOICE.speaker}|${VOICE.speed}|${VOICE.steps}`;

/** 모델 폴더. 없으면 내려받아(129MB, 처음 한 번) 해시를 확인하고 푼다. */
async function modelDir(): Promise<string> {
  const dir = path.join(CACHE, MODEL);
  if (existsSync(dir)) return dir;
  console.log('· 음성: 목소리 모델을 내려받습니다 (129MB, 처음 한 번)');
  const work = path.join(CACHE, `download-${process.pid}`);
  mkdirSync(work, { recursive: true });
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok || !res.body) throw new UserError(`목소리 모델을 내려받지 못했습니다 (HTTP ${res.status}). 잠시 뒤 같은 명령을 다시 실행하세요.\n${MODEL_URL}`);
    const hash = createHash('sha256');
    const tap = new Transform({
      transform(chunk, _encoding, done) {
        hash.update(chunk);
        done(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), tap, createWriteStream(path.join(work, 'model.tar.bz2')));
    const got = hash.digest('hex');
    if (got !== MODEL_SHA256) throw new Error(`목소리 모델 파일이 예상과 다릅니다 (sha256 ${got}). 쓰지 않고 멈춥니다.`);
    // 상대 경로로 푼다. Windows 에서 "C:" 를 원격 주소로 읽는 tar 가 있다
    execFileSync('tar', ['-xjf', 'model.tar.bz2'], { cwd: work, stdio: 'inherit' });
    renameSync(path.join(work, MODEL), dir);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return dir;
}

type Sherpa = {
  OfflineTts: new (config: object) => { sampleRate: number; generate(request: object): { samples: Float32Array; sampleRate: number } };
  GenerationConfig: new (options: object) => object;
};

/** 한글로 풀어 쓴 문장을 WAV 로 읽어 주는 함수를 준비한다. */
export async function openVoice(): Promise<(text: string) => Buffer> {
  const dir = await modelDir();
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node') as Sherpa;
  const at = (file: string) => path.join(dir, file);
  const tts = new sherpa.OfflineTts({
    model: {
      supertonic: {
        durationPredictor: at('duration_predictor.int8.onnx'),
        textEncoder: at('text_encoder.int8.onnx'),
        vectorEstimator: at('vector_estimator.int8.onnx'),
        vocoder: at('vocoder.int8.onnx'),
        ttsJson: at('tts.json'),
        unicodeIndexer: at('unicode_indexer.bin'),
        voiceStyle: at('voice.bin'),
      },
      numThreads: 2,
      provider: 'cpu',
    },
    maxNumSentences: 1,
  });
  const generationConfig = new sherpa.GenerationConfig({ sid: VOICE.speaker, speed: VOICE.speed, numSteps: VOICE.steps, extra: { lang: 'ko' } });
  return (text) => {
    const { samples, sampleRate } = tts.generate({ text, generationConfig });
    if (!samples.length) throw new Error(`음성이 비어 있습니다: ${text}`);
    const pcm = Buffer.alloc(samples.length * 2);
    samples.forEach((v, i) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
    return pcmToWav(pcm, sampleRate, 1);
  };
}
