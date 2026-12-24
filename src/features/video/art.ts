// 장면 그림: content/art/<이름>.svg. 렌더할 때 public/art 로 복사된다.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, UserError } from '../../lib/core.ts';
import type { Script } from '../script/schema.ts';

export const ART_DIR = path.join(ROOT, 'content', 'art');

/** 대본이 쓰는 그림이 모두 있는지 렌더 전에 확인한다. */
export function assertArt(script: Script): void {
  const names = script.scenes.flatMap((s) => [s.art, s.left?.art, s.right?.art]).filter((n) => n !== undefined);
  const missing = [...new Set(names)].filter((n) => !existsSync(path.join(ART_DIR, `${n}.svg`)));
  if (missing.length) throw new UserError(`그림 파일이 없습니다: ${missing.map((n) => `content/art/${n}.svg`).join(', ')}`);
}
