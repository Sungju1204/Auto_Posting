import type { Command } from '../../cli.ts';
import { UserError } from '../../lib/core.ts';

export const commands: Record<string, Command> = {
  make: {
    usage: 'npm run make -- "콘셉트"   (이미 만든 것을 다시 렌더: npm run make -- <id>)',
    run: async (args) => {
      const arg = args.join(' ').trim();
      if (!arg) throw new UserError('콘셉트를 넣어 주세요: npm run make -- "콘셉트"');
      // Remotion 은 무거워서 make 를 쓸 때만 불러온다 (Actions 의 게시 작업은 렌더하지 않는다)
      const { makeReel } = await import('./make.ts');
      const { id } = await makeReel(arg);
      console.log(`\n확인한 뒤 올리려면: npm run post -- ${id}`);
    },
  },
};
