#!/usr/bin/env node
// PreToolUse(Write|Edit): API 키가 .env 밖 파일에 써지는 것을 막는다.
import { readFileSync } from 'node:fs';
import { SECRET_PATTERNS, isEnvFile } from '../../scripts/lib.mjs';

const tool = JSON.parse(readFileSync(0, 'utf8')).tool_input ?? {};
const file = tool.file_path ?? '';
if (isEnvFile(file)) process.exit(0);

const text = [tool.content, tool.new_string, ...(tool.edits ?? []).map((e) => e.new_string)].filter(Boolean).join('\n');
for (const [label, pattern] of SECRET_PATTERNS) {
  if (new RegExp(pattern).test(text)) {
    console.error(`차단: ${label}로 보이는 값을 ${file} 에 쓰려 했다. 값은 .env 에 두고 .env.example 에는 이름만 적는다.`);
    process.exit(2);
  }
}
