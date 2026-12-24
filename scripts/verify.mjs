#!/usr/bin/env node
// main 을 지키는 관문. pre-push 훅과 CI 가 같은 이 파일을 돌린다.
//   node scripts/verify.mjs             기본 검사 + project.config.json 의 verify 명령
//   node scripts/verify.mjs --pre-push  문서만 바뀐 push 면 기본 검사만 (claim·handoff 가 빨라진다)
import { readFileSync } from 'node:fs';
import { execFileSync, execSync } from 'node:child_process';
import { git, tryGit, isEnvFile, readConfig, readTasks, SECRET_PATTERNS, TASKS } from './lib.mjs';

const ZERO = /^0+$/;
const isDoc = (file) => file.startsWith('docs/') || /^[^/]+\.md$/.test(file);

// 매치가 없으면 git grep 은 1 로 끝난다. 2 이상은 진짜 오류라 그대로 던진다.
function grep(pattern) {
  try {
    const out = execFileSync('git', ['grep', '-nIE', '-e', pattern], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return out.trim().split('\n').map((l) => l.split(':').slice(0, 2).join(':'));
  } catch (err) {
    if (err.status === 1) return [];
    throw err;
  }
}

function basicChecks() {
  const problems = [];
  for (const at of grep('^(<{7}|>{7}|[|]{7})( |$)')) problems.push(`충돌 표시가 남아 있다: ${at}`);
  // 값은 출력하지 않는다. 로그에 키가 남는다.
  for (const [label, pattern] of SECRET_PATTERNS) {
    for (const at of grep(pattern)) problems.push(`${label}로 보이는 값: ${at} — .env 로 옮기고, 이미 push 했으면 키를 폐기한다`);
  }
  for (const file of git('ls-files').split('\n').filter(isEnvFile)) problems.push(`.env 파일이 커밋돼 있다: ${file}`);
  const ids = readTasks().map((t) => t.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) {
    problems.push(`태스크 번호가 겹친다: ${id} — ${TASKS} 에서 나중에 넣은 줄의 번호를 바꾼다`);
  }
  return problems;
}

// pre-push 표준입력: "<local ref> <local sha> <remote ref> <remote sha>" 줄들
function docsOnlyPush() {
  const refs = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).map((l) => l.split(' '));
  return refs.every(([, local, remoteRef, remote]) => {
    if (ZERO.test(local)) return true;
    if (ZERO.test(remote)) return false;
    // 원격이 앞서 있으면 그 커밋이 로컬에 없다. 마지막으로 받은 지점과 비교한다.
    const known = tryGit('cat-file', '-e', remote) !== null;
    const base = known ? remote : tryGit('merge-base', local, remoteRef.replace('refs/heads/', 'refs/remotes/origin/'));
    if (!base) return false;
    const changed = tryGit('diff', '--name-only', '--no-renames', base, local);
    return changed !== null && changed.split('\n').filter(Boolean).every(isDoc);
  });
}

const problems = basicChecks();
if (problems.length) {
  console.error(`[verify] 실패\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}

if (process.argv.includes('--pre-push') && docsOnlyPush()) {
  console.log('[verify] 문서만 바뀜 — 기본 검사 통과');
  process.exit(0);
}

const { verify } = readConfig();
if (!verify.length) {
  console.log('[verify] 기본 검사 통과. 주의: project.config.json 의 verify 가 비어 있어 빌드·테스트는 돌지 않았다');
}
for (const command of verify) {
  console.log(`[verify] ${command}`);
  try {
    execSync(command, { stdio: ['ignore', 'inherit', 'inherit'] });
  } catch (err) {
    console.error(`[verify] 실패: ${command} (exit ${err.status})`);
    process.exit(1);
  }
}
if (verify.length) console.log('[verify] 통과');
