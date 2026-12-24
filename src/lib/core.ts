// 공용 도구: 환경변수, 경로, id, 에러. 기능 폴더가 모두 쓴다.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import 'dotenv/config';

export const ROOT = process.cwd();
export const OUT_DIR = path.join(ROOT, 'out');
export const QUEUE_FILE = path.join(ROOT, 'content', 'queue.json');

/** 사용자가 고칠 수 있는 실패. 메시지만 보여 주고 0 이 아닌 코드로 끝난다. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new UserError(`.env 에 ${name} 이(가) 없습니다. .env.example 을 보고 채워 주세요.`);
  return value;
}

/** 로그에 남기 전에 비밀값을 가린다. 공개 레포의 Actions 로그도 공개다. */
export function redact(text: string): string {
  let out = text;
  for (const name of ['IG_ACCESS_TOKEN', 'GEMINI_API_KEY', 'CLOUDINARY_URL']) {
    const value = process.env[name]?.trim();
    if (value && value.length >= 8) out = out.split(value).join(`<${name}>`);
  }
  return out
    .replace(/IGAA[A-Za-z0-9_-]{10,}/g, '<IG_TOKEN>')
    .replace(/EAA[A-Za-z0-9]{30,}/g, '<IG_TOKEN>')
    .replace(/AQ\.[A-Za-z0-9_-]{10,}/g, '<GEMINI_KEY>')
    .replace(/access_token=[^&\s"]+/g, 'access_token=<hidden>')
    .replace(/cloudinary:\/\/[^@\s]+@/g, 'cloudinary://<hidden>@');
}

/** 콘셉트 → 영문·숫자·하이픈만 쓰는 id. 같은 콘셉트는 같은 id 라서 다시 실행하면 이어서 만든다. */
export function idFromConcept(concept: string): string {
  const hash = createHash('sha1').update(concept.trim().normalize('NFC')).digest('hex').slice(0, 8);
  return `reel-${hash}`;
}

export const ID_PATTERN = /^[a-z0-9-]+$/;

export function assertId(id: string): string {
  if (!ID_PATTERN.test(id)) throw new UserError(`id 는 영문 소문자·숫자·하이픈만 됩니다: "${id}"`);
  return id;
}

export function reelDir(id: string): string {
  return path.join(OUT_DIR, assertId(id));
}

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

export function writeJson(file: string, data: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function requireReel(id: string): string {
  const dir = reelDir(id);
  if (!existsSync(path.join(dir, 'video.mp4'))) {
    throw new UserError(`out/${id}/video.mp4 가 없습니다. 먼저 npm run make -- "콘셉트" 로 만드세요.`);
  }
  return dir;
}

export function sha1(text: string): string {
  return createHash('sha1').update(text).digest('hex');
}

/** 한국 시각 기준 YYYY-MM-DD */
export function kstDate(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}
