// 배경과 캐릭터는 처음부터 끝까지 이어지고, 장면이 바뀔 때는 화면 내용만 바뀐다.
import type React from 'react';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { BrandCover, coverOutfit, coverText, Mascot, SERIES_THEMES, THEMES, type Outfit, type Theme } from './BrandCover.tsx';
import { Captions, numberFrame } from './captions.tsx';
import { Opening } from './Opening.tsx';
import { LayoutCheck } from './LayoutCheck.tsx';
import { settledFrames, totalFrames, type ReelProps, type ReelScene } from './props.ts';
import { BigTextView, BoardView, Classroom, CoinsView, CompareView, FlowView, ListView, liveAt, NumberView, RecapView, Sfx } from './scenes.tsx';
import { BGM_OUT_FRAMES, BGM_VOLUME, BUBBLE, COVER_BUBBLE, COVER_OUT_FRAMES, DESK_Y, MASCOT, OUTRO_FRAMES, SCENE_OUT_FRAMES, themeOf, VIDEO } from '../tokens.ts';

type Cover = Extract<ReelScene, { type: 'cover' }>;
type BodyScene = Exclude<ReelScene, { type: 'cover' }>;
type Placed = { scene: ReelScene; start: number };

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const BodyView: React.FC<{ t: Theme; scene: BodyScene }> = ({ t, scene }) => {
  switch (scene.type) {
    case 'bigText':
      return <BigTextView t={t} scene={scene} />;
    case 'number':
      return <NumberView t={t} scene={scene} />;
    case 'compare':
      return <CompareView t={t} scene={scene} />;
    case 'list':
      return <ListView t={t} scene={scene} />;
    case 'coins':
      return <CoinsView t={t} scene={scene} />;
    case 'board':
      return <BoardView t={t} scene={scene} />;
    case 'flow':
      return <FlowView t={t} scene={scene} />;
    case 'recap':
      return <RecapView t={t} scene={scene} />;
  }
};

/** 장면이 끝날 때 내용이 왼쪽으로 살짝 빠진다. 마지막 장면은 그대로 남는다. */
const SceneFrame: React.FC<{ duration: number; last: boolean; children: React.ReactNode }> = ({ duration, last, children }) => {
  const frame = useCurrentFrame();
  const out = last ? 0 : interpolate(frame, [duration - SCENE_OUT_FRAMES, duration], [0, 1], clamp);
  return <AbsoluteFill style={{ opacity: 1 - out, translate: `${-50 * out}px 0px` }}>{children}</AbsoluteFill>;
};

const talkAt = (scene: ReelScene, frame: number) => scene.mouth[Math.floor(frame - scene.lead)] ?? 0;
const speakingAt = (scene: ReelScene, frame: number) => frame >= scene.lead && frame < (scene.words[scene.words.length - 1]?.to ?? scene.durationInFrames);

/** 책상 위 캐릭터. 영상 전체 프레임을 써서 장면이 바뀌어도 움직임이 끊기지 않는다. */
const Presenter: React.FC<{ t: Theme; placed: Placed[]; outfit?: Outfit }> = ({ t, placed, outfit }) => {
  const frame = useCurrentFrame();
  const active = placed.filter((p) => frame >= p.start).at(-1) ?? placed[0]!;
  const scene = active.scene;
  const local = frame - active.start;
  const talk = talkAt(scene, local);
  const mood = ('mood' in scene ? scene.mood : undefined) ?? (scene.type === 'compare' ? 'compare' : 'smile');
  const s = MASCOT.scale;
  // 핵심 숫자가 나오는 순간 폴짝 뛴다
  const hopAt = scene.type === 'number' || scene.type === 'coins' ? numberFrame(scene.words, -99) : -99;
  const hop = local >= hopAt && local < hopAt + 14 ? Math.sin(((local - hopAt) / 14) * Math.PI) * 44 : 0;
  return (
    <svg width={VIDEO.width} height={VIDEO.height} viewBox={`0 0 ${VIDEO.width} ${VIDEO.height}`} style={{ position: 'absolute' }}>
      <g transform={`translate(${MASCOT.x} ${DESK_Y - 404 * s - talk * 7 - hop}) scale(${s})`}>
        <Mascot mood={mood} leaves={t.leaves} outfit={outfit} {...liveAt(frame, talk, speakingAt(scene, local))} />
      </g>
    </svg>
  );
};

/** 여는 화면. 캐릭터가 훅을 말하고 끝나면 왼쪽으로 넘어간다. 코너 이름은 표지와 같은 자리(이름표·책)에 적는다. 수업은 늘 칠판색이다. */
const OpeningView: React.FC<Pick<ReelProps, 'lesson' | 'label' | 'series'> & { scene: Cover }> = ({ lesson, label, series, scene }) => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [scene.durationInFrames, scene.durationInFrames + COVER_OUT_FRAMES], [0, -VIDEO.width - 40], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const live = liveAt(frame, talkAt(scene, frame), speakingAt(scene, frame));
  return (
    <AbsoluteFill style={{ translate: `${x}px 0px`, boxShadow: x ? '0 0 60px rgba(0,0,0,0.35)' : undefined }}>
      <Opening t={series ? SERIES_THEMES[series] : THEMES[0]!} title={scene.title} mood={scene.mood} live={live} outfit={coverOutfit(series)} {...coverText(lesson, label, series)} frames={scene.durationInFrames} />
      <Captions words={scene.words} side="right" box={COVER_BUBBLE} size={COVER_BUBBLE.size} limit={COVER_BUBBLE.limit} rows={COVER_BUBBLE.rows} />
    </AbsoluteFill>
  );
};

export const Reel: React.FC<ReelProps> = ({ lesson, label, series, scenes, bgm }) => {
  const t = series ? SERIES_THEMES[series] : themeOf(lesson);
  let at = 0;
  const placed: Placed[] = scenes.map((scene) => {
    const start = at;
    at += scene.durationInFrames;
    return { scene, start };
  });
  const cover = placed.find((p) => p.scene.type === 'cover');
  const body = placed.filter((p) => p.scene.type !== 'cover');
  const outfit = series === 'closing' ? 'bag' : undefined;
  const end = totalFrames(scenes);
  return (
    <AbsoluteFill>
      <Classroom t={t} />
      {body.map(({ scene, start }, i) => (
        <Sequence key={i} name={scene.type} from={start} durationInFrames={scene.durationInFrames}>
          <SceneFrame duration={scene.durationInFrames} last={i === body.length - 1}>
            <BodyView t={t} scene={scene as BodyScene} />
          </SceneFrame>
          <Captions words={scene.words} side="left" box={BUBBLE} size={BUBBLE.size} limit={BUBBLE.limit} />
        </Sequence>
      ))}
      {body.length ? <Presenter t={t} placed={body} outfit={outfit} /> : null}
      {cover ? (
        <Sequence name="cover" durationInFrames={cover.scene.durationInFrames + COVER_OUT_FRAMES}>
          <OpeningView lesson={lesson} label={label} series={series} scene={cover.scene as Cover} />
          <Sfx name="swish" at={cover.scene.durationInFrames} />
        </Sequence>
      ) : null}
      {cover ? (
        <Sequence name="표지" from={at} durationInFrames={OUTRO_FRAMES}>
          <BrandCover lesson={lesson} label={label} series={series} title={(cover.scene as Cover).title} mood={(cover.scene as Cover).mood} />
        </Sequence>
      ) : null}
      {placed.map(({ scene, start }, i) =>
        scene.audio ? (
          <Sequence key={i} name={`음성 ${i}`} from={start + scene.lead} durationInFrames={scene.durationInFrames - scene.lead} layout="none">
            <Audio src={staticFile(scene.audio)} trimBefore={scene.audioTrim} volume={scene.audioGain ?? 1} />
          </Sequence>
        ) : null,
      )}
      {bgm ? <Audio src={staticFile(bgm)} volume={(f) => interpolate(f, [end - BGM_OUT_FRAMES, end], [BGM_VOLUME, 0], clamp)} loop loopVolumeCurveBehavior="extend" /> : null}
      <LayoutCheck marks={settledFrames(scenes)} />
    </AbsoluteFill>
  );
};
