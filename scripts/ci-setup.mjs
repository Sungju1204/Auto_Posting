#!/usr/bin/env node
// CI 에서 project.config.json 의 setup 명령(의존성 설치 등)을 돌린다.
import { execSync } from 'node:child_process';
import { readConfig } from './lib.mjs';

for (const command of readConfig().setup) {
  console.log(`[setup] ${command}`);
  execSync(command, { stdio: 'inherit' });
}
