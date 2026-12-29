import { loadFont } from '@remotion/fonts';
import { cancelRender, Composition, continueRender, delayRender, staticFile } from 'remotion';
import { previewProps, totalFrames, type ReelProps } from './props.ts';
import { Look, lookMetadata } from './Look.tsx';
import { Reel } from './Reel.tsx';
import { FONT, VIDEO } from '../tokens.ts';

// 글꼴을 다 받을 때까지 렌더를 멈춘다. 못 받으면 렌더가 실패한다 (조용히 다른 글꼴로 나오지 않게).
const fontHandle = delayRender('Jua·Pretendard 글꼴 불러오기');
Promise.all(FONT.files.map(({ family, file, weight }) => loadFont({ family, url: staticFile(file), weight })))
  .then(() => continueRender(fontHandle))
  .catch((err: unknown) => cancelRender(err));

export const RemotionRoot = () => (
  <>
    <Composition
      id="Reel"
      component={Reel}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={1}
      defaultProps={previewProps}
      calculateMetadata={({ props }: { props: ReelProps }) => ({
        durationInFrames: totalFrames(props.scenes),
      })}
    />
    <Composition id="Look" component={Look} width={VIDEO.width} height={VIDEO.height} fps={VIDEO.fps} durationInFrames={1} defaultProps={previewProps} calculateMetadata={lookMetadata} />
  </>
);
