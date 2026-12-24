// Remotion 진입점. Studio(`npm run studio`)와 render.ts 의 bundle() 이 이 파일을 쓴다.
import { registerRoot } from 'remotion';
import { RemotionRoot } from './Root.tsx';

registerRoot(RemotionRoot);
