#!/usr/bin/env node
// 지금 누가 무엇을 하는지, 무엇이 멈췄는지. 추측 없이 태스크 표와 push 된 커밋만으로 계산한다.
//   node scripts/status.mjs [방치로 볼 분, 기본 60]
import { git, tryGit, readTasks, readHandoffs, findStale } from './lib.mjs';

const staleMin = Number(process.argv[2] ?? 60);
if (!Number.isFinite(staleMin)) {
  console.error('사용법: node scripts/status.mjs [분]');
  process.exit(1);
}

if (tryGit('fetch', '-q', 'origin') === null) console.log('(원격을 못 불러와 마지막으로 받은 기록 기준)');
const ref = tryGit('rev-parse', '--verify', '-q', 'origin/main') ? 'origin/main' : 'HEAD';
const commits = git('log', ref, '--since=7 days ago', '--format=%an%x1f%ct%x1f%s')
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [author, ct, subject] = line.split('\x1f');
    return { author, time: Number(ct) * 1000, subject };
  });

const tasks = readTasks();
const count = (state) => tasks.filter((t) => t.state === state).length;
console.log(`완료 ${count('완료')} · 진행 ${count('진행')} · 막힘 ${count('막힘')} · 대기 ${count('대기')}`);

const label = (t) => `${t.id} ${t.title} (${t.owner || '담당 없음'})`;
const idle = new Map(findStale(tasks, commits, Date.now(), staleMin).map((t) => [t.id, t.idleMin]));
for (const t of tasks.filter((t) => t.state === '진행')) {
  if (!idle.has(t.id)) console.log(`진행  ${label(t)}`);
  else console.log(`방치? ${label(t)} — ${idle.get(t.id) === null ? '7일 안에 push 없음' : `${idle.get(t.id)}분째 push 없음`}`);
}
for (const t of tasks.filter((t) => t.state === '막힘')) console.log(`막힘  ${label(t)} — ${t.note || '이유 없음'}`);
for (const h of readHandoffs().slice(0, 3)) console.log(`인계  ${h.file} — ${h.title}`);
