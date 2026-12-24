// 명령 진입점. src/features/*/commands.ts 를 읽어 자동으로 등록한다.
// 새 명령은 기능 폴더의 commands.ts 에 더하고, package.json scripts 에 한 줄 추가한다.
// 옵션은 플래그 대신 명령으로 나눈다: PowerShell 에서 npm 이 --플래그 를 가로챌 수 있다.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { redact, UserError } from './lib/core.ts';

export type Command = { usage: string; run: (args: string[]) => Promise<void> };

async function loadCommands(): Promise<Record<string, Command>> {
  const featuresDir = path.join(import.meta.dirname, 'features');
  const all: Record<string, Command> = {};
  for (const feature of readdirSync(featuresDir)) {
    const file = path.join(featuresDir, feature, 'commands.ts');
    if (!existsSync(file)) continue;
    const mod = (await import(pathToFileURL(file).href)) as { commands: Record<string, Command> };
    for (const [name, command] of Object.entries(mod.commands)) {
      if (all[name]) throw new Error(`명령 이름이 겹칩니다: ${name} (${feature})`);
      all[name] = command;
    }
  }
  return all;
}

async function main(): Promise<void> {
  const [name, ...args] = process.argv.slice(2);
  const commands = await loadCommands();
  const command = name ? commands[name] : undefined;
  if (!command) {
    const list = Object.values(commands).map((c) => `  ${c.usage}`).join('\n');
    throw new UserError(`알 수 없는 명령: ${name ?? '(없음)'}\n사용법:\n${list}`);
  }
  // 플래그처럼 보이는 인자는 받지 않는다. 의도와 다르게 실행되는 것을 막는다.
  const flag = args.find((a) => a.startsWith('--'));
  if (flag) throw new UserError(`플래그(${flag})는 쓰지 않습니다. 명령으로 나눠 실행하세요.\n  ${command.usage}`);
  await command.run(args);
}

main().catch((err: unknown) => {
  if (err instanceof UserError) {
    console.error(`\n✖ ${redact(err.message)}`);
  } else {
    const text = err instanceof Error ? (err.stack ?? err.message) : String(err);
    console.error(`\n✖ 예상하지 못한 오류\n${redact(text)}`);
  }
  process.exit(1);
});
