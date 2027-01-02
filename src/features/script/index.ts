// F1 바깥에서 쓰는 입구. 다른 기능 폴더는 이 파일과 schema.ts 만 가져다 쓴다.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { assertId, readJson, ROOT, writeJson } from '../../lib/core.ts';
import { generateScript } from './generate.ts';
import { parseHandScript, parseScript, type Script } from './schema.ts';

export { composeCaption, parseHandScript, parseScript, SERIES_NAME, type Script, type Series } from './schema.ts';
export { ruleProblems } from './rules.ts';
export { unverified } from './verified.ts';

/** 직접 쓴 대본. 레포에 커밋된 이 파일이 정본이라 out 의 저장본보다 먼저 쓴다. */
export function plannedScriptFile(id: string): string {
  return path.join(ROOT, 'content', 'scripts', `${assertId(id)}.json`);
}

/** 직접 쓴 대본 → out/<id>/script.json 저장본 → Gemini 순서로 찾는다. */
export async function ensureScript(id: string, concept: string, dir: string): Promise<Script> {
  const file = path.join(dir, 'script.json');
  const planned = plannedScriptFile(id);
  if (existsSync(planned)) {
    const script = parseHandScript(id, readJson(planned));
    console.log(`· 대본: 직접 쓴 content/scripts/${id}.json 을 씁니다`);
    writeJson(file, script);
    return script;
  }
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
