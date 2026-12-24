import type React from 'react';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Sequence, staticFile } from 'remotion';
import type { ReelProps, ReelScene } from './props.ts';
import { BigTextView, CompareView, HookView, ListView, NumberView, Subtitle } from './scenes.tsx';
import { BGM_VOLUME, COLOR, SCENE_TAIL_FRAMES } from '../tokens.ts';

const SceneView: React.FC<{ scene: ReelScene }> = ({ scene }) => {
  switch (scene.type) {
    case 'hook':
      return <HookView scene={scene} />;
    case 'bigText':
      return <BigTextView scene={scene} />;
    case 'number':
      return <NumberView scene={scene} />;
    case 'compare':
      return <CompareView scene={scene} />;
    case 'list':
      return <ListView scene={scene} />;
  }
};

export const Reel: React.FC<ReelProps> = ({ scenes, bgm }) => {
  let from = 0;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${COLOR.bg} 0%, ${COLOR.bgAccent} 100%)` }}>
      {scenes.map((scene, i) => {
        const start = from;
        from += scene.durationInFrames;
        return (
          <Sequence key={i} name={`${i}-${scene.type}`} from={start} durationInFrames={scene.durationInFrames}>
            <SceneView scene={scene} />
            <Subtitle text={scene.narration} speechFrames={Math.max(1, scene.durationInFrames - SCENE_TAIL_FRAMES)} />
            {scene.audio ? <Audio src={staticFile(scene.audio)} /> : null}
          </Sequence>
        );
      })}
      {bgm ? <Audio src={staticFile(bgm)} volume={BGM_VOLUME} loop /> : null}
    </AbsoluteFill>
  );
};
