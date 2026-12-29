// 장면마다 내용이 다 나온 순간을 한 장에 모은다. 올리기 전에 눈으로 보는 그림이다 (`npm run look`).
import type React from 'react';
import { AbsoluteFill, Freeze } from 'remotion';
import { settledFrames, totalFrames, type ReelProps } from './props.ts';
import { Reel } from './Reel.tsx';
import { FONT, INK, OUTRO_FRAMES, VIDEO } from '../tokens.ts';

const CELL = { scale: 0.4, cols: 4, gap: 16, name: 44 } as const;
const W = VIDEO.width * CELL.scale + CELL.gap;
const H = VIDEO.height * CELL.scale + CELL.name + CELL.gap;

/** Freeze 는 컴포지션 길이를 넘는 프레임을 보여 주지 못하므로 길이도 영상과 같게 둔다 */
export const lookMetadata = ({ props: { scenes } }: { props: ReelProps }) => {
  const cells = scenes.length + 1;
  return { durationInFrames: totalFrames(scenes), width: Math.round(W * Math.min(CELL.cols, cells) + CELL.gap), height: Math.round(H * Math.ceil(cells / CELL.cols) + CELL.gap) };
};

export const Look: React.FC<ReelProps> = (props) => {
  const cells = [...settledFrames(props.scenes), { at: totalFrames(props.scenes) - Math.round(OUTRO_FRAMES / 2), name: '프로필 표지' }];
  return (
    <AbsoluteFill style={{ backgroundColor: '#FFFFFF' }}>
      {cells.map(({ at, name }, i) => (
        <div key={name} style={{ position: 'absolute', left: CELL.gap + (i % CELL.cols) * W, top: CELL.gap + Math.floor(i / CELL.cols) * H }}>
          <div style={{ height: CELL.name, fontFamily: FONT.body, fontWeight: 700, fontSize: 28, color: INK }}>{name}</div>
          <div style={{ position: 'relative', width: VIDEO.width, height: VIDEO.height, transform: `scale(${CELL.scale})`, transformOrigin: '0 0', overflow: 'hidden' }}>
            <Freeze frame={at}>
              <Reel {...props} />
            </Freeze>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
