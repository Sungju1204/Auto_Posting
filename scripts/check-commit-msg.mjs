#!/usr/bin/env node
// commit-msg 훅: 커밋 첫 줄이 "<type>: 설명" 또는 "<type>(T3): 설명" 인지 본다.
import { readFileSync } from 'node:fs';

const TYPES = ['feat', 'fix', 'contract', 'docs', 'chore', 'refactor', 'test', 'style'];
const subject = readFileSync(process.argv[2], 'utf8').split('\n').find((l) => l.trim() && !l.startsWith('#')) ?? '';
const ok = new RegExp(`^(${TYPES.join('|')})(\\([^)]+\\))?!?: \\S`).test(subject) || /^(Merge|Revert|fixup!|squash!) ?/.test(subject);
if (!ok) {
  console.error(`[commit-msg] 형식이 다르다: "${subject}"\n  <type>: 설명  또는  <type>(T3): 설명\n  type: ${TYPES.join(' · ')}`);
  process.exit(1);
}
