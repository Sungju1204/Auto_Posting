// 훅과 스크립트가 같이 쓰는 함수. 외부 패키지 없이 Node 만 있으면 돈다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const TASKS = 'docs/tasks.md';
export const HANDOFF_DIR = 'docs/handoff';

export const SECRET_PATTERNS = [
  ['Anthropic 키', 'sk-ant-[A-Za-z0-9_-]{20,}'],
  ['OpenAI 키', 'sk-(proj|svcacct)-[A-Za-z0-9_-]{20,}|\\bsk-[A-Za-z0-9]{32,}'],
  ['AWS 액세스 키', 'AKIA[0-9A-Z]{16}'],
  ['GitHub 토큰', 'gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}'],
  ['Google API 키', 'AIza[0-9A-Za-z_-]{35}'],
  ['Slack 토큰', 'xox[baprs]-[A-Za-z0-9-]{10,}'],
  ['개인 키', '-----BEGIN [A-Z ]*PRIVATE KEY-----'],
  ['Instagram 토큰', 'IGAA[A-Za-z0-9_-]{20,}'],
  ['Meta 토큰 (Unified Login)', 'EAA[A-Za-z0-9]{50,}'],
  ['Cloudinary URL', 'cloudinary://[0-9]+:[A-Za-z0-9_-]+@'],
  ['Gemini 키', 'AQ\\.[A-Za-z0-9_-]{30,}'],
];

// .env, .env.local 은 비밀값 자리. .env.example 은 커밋되므로 아니다.
export function isEnvFile(file) {
  const base = file.split(/[\\/]/).pop();
  return /^\.env(\..+)?$/.test(base) && base !== '.env.example';
}

export function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 15_000,
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

// 실패해도 되는 조회용. 실패하면 null.
export function tryGit(...args) {
  try {
    return git(...args);
  } catch {
    return null;
  }
}

export function readConfig() {
  return { name: '', setup: [], verify: [], ...JSON.parse(readFileSync('project.config.json', 'utf8')) };
}

export function parseTasks(markdown) {
  return markdown
    .split('\n')
    .filter((line) => /^\|\s*T\d+\s*\|/.test(line))
    .map((line) => {
      const [id, area, title, done, owner, state, note] = line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
      return { id, area, title, done, owner, state, note };
    });
}

export function readTasks() {
  return existsSync(TASKS) ? parseTasks(readFileSync(TASKS, 'utf8')) : [];
}

// 최신이 앞. 파일 이름이 시각으로 시작하므로 이름순 = 시간순이다.
export function readHandoffs() {
  if (!existsSync(HANDOFF_DIR)) return [];
  return readdirSync(HANDOFF_DIR)
    .filter((f) => /^\d{8}-\d{4}-.+\.md$/.test(f))
    .sort()
    .reverse()
    .map((file) => {
      const body = readFileSync(`${HANDOFF_DIR}/${file}`, 'utf8').trim();
      const title = body.match(/^# (.+)$/m)?.[1] ?? file;
      const to = body.match(/^- \*\*To\*\*:\s*(.*)$/m)?.[1] ?? '';
      return { file, title, to, body };
    });
}

// 진행 중인데 staleMin 넘게 push 가 없는 태스크. commits: [{ author, time(ms), subject }]
export function findStale(tasks, commits, now, staleMin) {
  return tasks
    .filter((t) => t.state === '진행')
    .map((t) => {
      const mine = commits.filter((c) => c.author === t.owner || new RegExp(`\\b${t.id}\\b`).test(c.subject));
      const last = mine.length ? Math.max(...mine.map((c) => c.time)) : null;
      return { ...t, idleMin: last === null ? null : Math.floor((now - last) / 60_000) };
    })
    .filter((t) => t.idleMin === null || t.idleMin >= staleMin);
}
