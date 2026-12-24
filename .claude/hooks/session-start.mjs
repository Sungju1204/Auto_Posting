#!/usr/bin/env node
// SessionStart: 세션을 열면 레포 상태를 알려 준다. 여기 출력은 Claude 의 컨텍스트로 들어간다.
import { git, tryGit, readConfig, readTasks, readHandoffs } from '../../scripts/lib.mjs';

process.chdir(process.env.CLAUDE_PROJECT_DIR ?? '.');
const out = ['## 레포 상태 (SessionStart 훅)'];

try {
  if (tryGit('rev-parse', '--git-dir') === null) {
    out.push('git 레포가 아니다. 협업 기능을 쓰려면 git 레포여야 한다.');
  } else {
    // git 훅은 clone 으로 따라오지 않는다. 레포마다 한 번 켜 줘야 한다.
    if (tryGit('config', '--local', 'core.hooksPath') !== '.githooks') {
      git('config', '--local', 'core.hooksPath', '.githooks');
      out.push('git 훅(커밋 형식·push 전 검사)을 켰다.');
    }
    if (tryGit('fetch', '-q', 'origin') === null) out.push('원격을 못 불러왔다. 아래는 마지막으로 받은 상태다.');
    const [branch, ...dirty] = git('status', '-sb').split('\n');
    out.push(`git: ${branch}`);
    if (dirty.length) out.push(`커밋 안 한 변경 ${dirty.length}개:`, ...dirty.slice(0, 10));

    const me = tryGit('config', 'user.name') ?? '';
    out.push(me ? `나: ${me}` : 'git user.name 이 없다. 담당자 표시에 쓰이니 사용자에게 설정을 요청한다.');

    if (!readConfig().name) out.push('\n아직 킥오프 전이다. 새 프로젝트면 `/kickoff <무엇을 만드는지>` 부터 한다.');

    const active = readTasks().filter((t) => ['진행', '막힘'].includes(t.state));
    out.push(`\n진행·막힘 태스크 ${active.length}개`);
    out.push(...active.map((t) => `- ${t.id} [${t.state}] ${t.title} — ${t.owner}${t.owner === me ? ' (나)' : ''} ${t.note ?? ''}`));

    const recent = readHandoffs().slice(0, 15);
    if (recent.length) out.push('\n최근 handoff', ...recent.slice(0, 5).map((h) => `- ${h.file}: ${h.title}`));
    const mine = recent.filter((h) => me && h.to.includes(me)).slice(0, 3);
    if (mine.length) out.push('\n나에게 온 부탁 (이미 처리했는지 확인할 것)', ...mine.map((h) => h.body));
  }
} catch (err) {
  // 세션은 막지 않되 이유는 보이게 한다.
  out.push(`상태를 다 읽지 못했다: ${err.message.split('\n')[0]}`);
}
console.log(out.join('\n'));
