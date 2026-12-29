// F2: Remotion 으로 렌더하고, 인스타그램 규격(moov 맨 앞, edit list 없음)으로 다시 감싼다.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { ROOT, UserError } from '../../lib/core.ts';
import { ART_DIR } from './art.ts';
import { inspectMp4 } from './media.ts';
import { OVERFLOW } from './remotion/LayoutCheck.tsx';
import type { ReelProps } from './remotion/props.ts';

const ENTRY = path.join(ROOT, 'src', 'features', 'video', 'remotion', 'index.ts');
const BGM_DIR = path.join(ROOT, 'assets', 'bgm');

/** Remotion 에 들어 있는 ffmpeg·ffprobe 를 쓴다 (따로 설치하지 않아도 된다). */
export function remotionTool(tool: 'ffmpeg' | 'ffprobe', args: string[]): string {
  // 패키지 exports 에 없는 파일이라 경로로 직접 찾는다
  const cli = path.join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
  return execFileSync(process.execPath, [cli, tool, ...args], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

export function findBgm(): string | undefined {
  if (!existsSync(BGM_DIR)) return undefined;
  return readdirSync(BGM_DIR)
    .filter((f) => /\.(mp3|wav|m4a|aac|ogg)$/i.test(f))
    .sort()[0];
}

/** Remotion 이 읽을 public 폴더를 out/<id>/public 에 만든다: 글꼴 + 효과음 + 그림 + (있으면) 음성 + 배경음 */
function stagePublic(dir: string, audioDir?: string, bgm?: string): string {
  const stage = path.join(dir, 'public');
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  cpSync(path.join(ROOT, 'public', 'fonts'), path.join(stage, 'fonts'), { recursive: true });
  cpSync(path.join(ROOT, 'public', 'sfx'), path.join(stage, 'sfx'), { recursive: true });
  cpSync(ART_DIR, path.join(stage, 'art'), { recursive: true });
  if (audioDir) cpSync(audioDir, path.join(stage, 'audio'), { recursive: true });
  if (bgm) cpSync(path.join(BGM_DIR, bgm), path.join(stage, 'bgm', bgm));
  return stage;
}

/** 화면 검사(LayoutCheck)가 남긴 줄을 모은다. 하나라도 있으면 멈춘다: 잘린 화면이 그대로 올라가면 안 된다. */
function overflowWatch() {
  const found = new Set<string>();
  return {
    onBrowserLog: ({ text }: { text: string }) => {
      if (text.startsWith(OVERFLOW)) found.add(text.slice(OVERFLOW.length).trim());
    },
    assertNone: () => {
      if (found.size) throw new UserError(`글자가 잘리거나 덮이는 장면이 있습니다. 대본에서 그 글자를 줄이세요.\n${[...found].map((line) => `  - ${line}`).join('\n')}`);
    },
  };
}

/** 예약 작업의 환경에서는 Remotion 이 Chrome 을 내려받지 못한다. 이미 깔린 것이 있으면 그것을 쓰고, 없으면(null) Remotion 이 받는다. */
function installedBrowser(): string | null {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH;
  const file = root ? path.join(root, 'chromium_headless_shell') : '';
  return file && existsSync(file) ? file : null;
}

/** 모든 장면을 그림 한 장으로 뽑는다 → out/<id>/look.png. 넘친 글자가 있으면 그림을 남긴 뒤 멈춘다. */
export async function renderLook(dir: string, props: ReelProps): Promise<string> {
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: stagePublic(dir) });
  const browserExecutable = installedBrowser();
  const composition = await selectComposition({ serveUrl, id: 'Look', inputProps: props, browserExecutable });
  const output = path.join(dir, 'look.png');
  const watch = overflowWatch();
  await renderStill({ composition, serveUrl, inputProps: props, output, overwrite: true, browserExecutable, onBrowserLog: watch.onBrowserLog });
  console.log(`✔ 장면 그림: ${path.relative(process.cwd(), output)}`);
  watch.assertNone();
  return output;
}

export async function renderReel(dir: string, audioDir: string, props: ReelProps, bgmFile: string | undefined): Promise<string> {
  const publicDir = stagePublic(dir, audioDir, bgmFile);
  console.log('· 렌더: 묶는 중...');
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir });
  const composition = await selectComposition({ serveUrl, id: 'Reel', inputProps: props });
  const raw = path.join(dir, 'video.raw.mp4');
  let last = -1;
  const watch = overflowWatch();
  await renderMedia({
    composition,
    serveUrl,
    inputProps: props,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    // 표준 범위(tv) BT.709. 지정하지 않으면 yuvj420p(전체 범위)로 나온다
    colorSpace: 'bt709',
    audioCodec: 'aac',
    sampleRate: 48000,
    crf: 20,
    outputLocation: raw,
    overwrite: true,
    licenseKey: 'free-license',
    onBrowserLog: watch.onBrowserLog,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) {
        last = pct;
        process.stdout.write(`· 렌더: ${pct}%\r`);
      }
    },
  });
  process.stdout.write('\n');
  watch.assertNone();

  // 인스타그램 규격: moov atom 을 맨 앞으로, edit list 없이. 재인코딩 없이 다시 감싼다.
  const out = path.join(dir, 'video.mp4');
  const tmp = path.join(dir, 'video.tmp.mp4');
  remotionTool('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-c', 'copy', '-movflags', '+faststart', '-use_editlist', '0', tmp]);
  renameSync(tmp, out);
  rmSync(raw);
  const info = inspectMp4(readFileSync(out));
  if (!info.moovBeforeMdat) throw new Error(`video.mp4 의 moov 가 mdat 뒤에 있습니다: ${info.topLevel.join(',')}`);
  if (info.hasEditList) throw new Error('video.mp4 에 edit list(elst)가 남아 있습니다.');
  return out;
}
