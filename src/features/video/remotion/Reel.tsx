import type React from 'react';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Sequence, staticFile } from 'remotion';
import { BrandCover, type Theme } from './BrandCover.tsx';
import type { ReelProps, ReelScene } from './props.ts';
import { BigTextView, Classroom, CompareView, ListView, NumberView, Subtitle, TalkingMascot } from './scenes.tsx';
import { BGM_VOLUME, SCENE_TAIL_FRAMES, themeOf } from '../tokens.ts';

const BodyView: React.FC<{ t: Theme; scene: Exclude<ReelScene, { type: 'cover' }> }> = ({ t, scene }) => {
  switch (scene.type) {
    case 'bigText':
      return <BigTextView t={t} scene={scene} />;
    case 'number':
      return <NumberView t={t} scene={scene} />;
    case 'compare':
      return <CompareView t={t} scene={scene} />;
    case 'list':
      return <ListView t={t} scene={scene} />;
  }
};

const SceneView: React.FC<{ lesson: number; scene: ReelScene }> = ({ lesson, scene }) => {
  // 표지는 BrandCover 를 그대로 쓴다. 0프레임부터 번호·제목이 보이고 자막은 얹지 않는다.
  if (scene.type === 'cover') return <BrandCover lesson={lesson} title={scene.title} mood={scene.mood} />;
  const t = themeOf(lesson);
  const speechFrames = Math.max(1, scene.durationInFrames - SCENE_TAIL_FRAMES);
  return (
    <>
      <Classroom t={t} />
      <BodyView t={t} scene={scene} />
      <TalkingMascot t={t} mood={scene.type === 'compare' ? 'compare' : 'smile'} speechFrames={speechFrames} />
      <Subtitle text={scene.narration} speechFrames={speechFrames} />
    </>
  );
};

export const Reel: React.FC<ReelProps> = ({ lesson, scenes, bgm }) => {
  let from = 0;
  return (
    <AbsoluteFill>
      {scenes.map((scene, i) => {
        const start = from;
        from += scene.durationInFrames;
        return (
          <Sequence key={i} name={`${i}-${scene.type}`} from={start} durationInFrames={scene.durationInFrames}>
            <SceneView lesson={lesson} scene={scene} />
            {scene.audio ? <Audio src={staticFile(scene.audio)} /> : null}
          </Sequence>
        );
      })}
      {bgm ? <Audio src={staticFile(bgm)} volume={BGM_VOLUME} loop /> : null}
    </AbsoluteFill>
  );
};
