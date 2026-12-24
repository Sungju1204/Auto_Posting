#!/usr/bin/env node
// PreToolUse(Bash): 여럿이 쓰는 main 과 커밋 안 한 작업을 망가뜨리는 명령을 막는다.
// exit 2 + stderr → Claude 가 이유를 읽고 다른 길을 찾는다. 실수 방지용이지 보안 장치는 아니다.
import { readFileSync } from 'node:fs';

const command = JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '';
// 커밋 메시지 안의 글자는 명령이 아니므로 비우고 본다.
const bare = command.replace(/(\s-\w*m\s+|\s--message[= ])("(?:\\.|[^"\\])*"|'[^']*')/g, '$1""');

const GIT = String.raw`\bgit\s+(?:-[cC]\s+\S+\s+)*`;
const REST = String.raw`[^|;&\n]*`;
const RULES = [
  [`${GIT}(commit|push|merge|rebase|pull)\\b${REST}\\s--no-verify\\b`, '훅을 건너뛰지 않는다. 검사 실패는 고친 뒤 push 한다'],
  [`${GIT}commit\\b${REST}\\s-[a-z]*n[a-z]*(\\s|$)`, 'commit -n 은 --no-verify 와 같다'],
  [`core\\.hooksPath(?!\\s+\\.githooks\\b)[=\\s]+\\S`, '훅 경로를 바꾸면 검사가 꺼진다'],
  [`${GIT}push\\b${REST}\\s(--force|-f\\b|--force-with-lease|--mirror)`, '강제 push 금지. 남의 커밋이 사라진다. 되돌릴 땐 git revert'],
  [`${GIT}push\\b${REST}\\s\\+\\S`, '강제 push(+refspec) 금지'],
  [`${GIT}push\\b${REST}(\\s(--delete|-d)\\s${REST}\\bmain\\b|\\s:(refs/heads/)?main\\b)`, '원격 main 삭제 금지'],
  [`${GIT}reset\\b${REST}\\s--hard\\b`, 'reset --hard 금지. 커밋 안 한 작업이 날아간다. git stash 를 쓴다'],
  [`${GIT}clean\\b${REST}\\s(-[a-zA-Z]*f|--force)`, 'git clean -f 금지. 추적 안 하는 새 파일이 지워진다'],
  [`${GIT}(checkout|restore)\\s+(${REST}\\s)?\\.\\/?(\\s|$)`, '작업 트리 전체 되돌리기 금지. 파일을 하나씩 지정한다'],
  [`${GIT}add\\s+(${REST}\\s)?(-A|--all|-u|\\.\\/?|\\*)(\\s|$)`, 'git add -A / git add . 금지. 파일을 이름으로 하나씩 add 한다'],
  [`${GIT}commit\\b${REST}\\s-[a-z]*a[a-z]*(\\s|$)`, 'git commit -a 금지. 파일을 이름으로 하나씩 add 한다'],
  [`${GIT}add\\b${REST}\\.env(?!\\.example)(\\.\\w+)?(\\s|$)`, '.env 는 커밋하지 않는다'],
  [`\\brm\\s+(-\\S+\\s+)*-\\w*[rR]\\w*\\s+(-\\S+\\s+)*(\\/|~\\/?|\\$HOME\\/?|\\.\\/?|\\*|\\.git\\/?)(\\s|$)`, '루트·홈·레포 통째 삭제 금지'],
];

for (const [pattern, reason] of RULES) {
  if (new RegExp(pattern, 'm').test(bare)) {
    console.error(`차단: ${reason}\n명령: ${command}`);
    process.exit(2);
  }
}
