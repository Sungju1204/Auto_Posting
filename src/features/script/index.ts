// F1 바깥에서 쓰는 입구. 다른 기능 폴더는 이 파일과 schema.ts 만 가져다 쓴다.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readJson, writeJson } from '../../lib/core.ts';
import { generateScript } from './generate.ts';
import { parseScript, type Script } from './schema.ts';

export { composeCaption, parseHandScript, parseScript, type Script } from './schema.ts';

/** out/<id>/script.json 이 있으면 그대로 쓰고(손으로 고친 내용 유지), 없으면 새로 만든다. */
export async function ensureScript(id: string, concept: string, dir: string): Promise<Script> {
  const file = path.join(dir, 'script.json');
  if (existsSync(file)) {
    console.log(`· 대본: 저장된 ${path.relative(process.cwd(), file)} 를 씁니다`);
    return parseScript(readJson(file));
  }
  console.log('· 대본: Gemini 로 만드는 중...');
  const body = await generateScript(concept);
  const script = parseScript({ id, concept, ...body });
  writeJson(file, script);
  return script;
}

export function printChecks(script: Script): void {
  if (!script.checks.length) {
    console.log('· 확인할 사실: 없음');
    return;
  }
  console.log(`\n⚠ 올리기 전에 확인할 사실 ${script.checks.length}개 (out/${script.id}/script.json 의 checks)`);
  for (const check of script.checks) console.log(`  - ${check}`);
  console.log('  확인이 끝나면 script.json 의 checks 를 [] 로 비우세요.\n');
}
