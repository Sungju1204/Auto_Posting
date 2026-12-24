// 장면 유형 4개 + 훅. 모든 글자는 안전 영역(위 250px ~ 아래 400px 위) 안에 둔다.
import type React from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ReelScene } from './props.ts';
import { COLOR, FONT, SAFE, SIZE, VIDEO } from '../tokens.ts';

const enter = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

/** 글자 수에 따라 크기를 줄여 한 줄 폭을 넘지 않게 한다 (한글 1자 ≈ 글자 크기 1배 폭). */
export function fitSize(text: string, base: number, maxLines: number): number {
  const width = VIDEO.width - SAFE.side * 2;
  const perLine = Math.floor(width / base);
  if (text.length <= perLine * maxLines) return base;
  return Math.floor(width / Math.ceil(text.length / maxLines));
}

const textBase: React.CSSProperties = {
  fontFamily: FONT.family,
  color: COLOR.text,
  wordBreak: 'keep-all',
  overflowWrap: 'anywhere',
  textAlign: 'center',
  lineHeight: 1.25,
  margin: 0,
};

/** 화면 위쪽 콘텐츠 영역: y 250 ~ 1180. 아래 1200 ~ 1520 은 자막 자리다. */
const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: 'absolute',
      left: SAFE.side,
      right: SAFE.side,
      top: SAFE.top,
      height: 930,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      gap: SIZE.gap,
    }}
  >
    {children}
  </div>
);

const Headline: React.FC<{ text: string; base?: number; weight?: number }> = ({ text, base = SIZE.headline, weight = 800 }) => {
  const frame = useCurrentFrame();
  return (
    <h1
      style={{
        ...textBase,
        fontWeight: weight,
        fontSize: fitSize(text, base, 3),
        opacity: interpolate(frame, [0, 6], [0, 1], enter),
        translate: interpolate(frame, [0, 10], ['0px 30px', '0px 0px'], enter),
      }}
    >
      {text}
    </h1>
  );
};

export const HookView: React.FC<{ scene: ReelScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  return (
    <Stage>
      {/* 첫 프레임부터 보여야 하므로 투명도 애니메이션을 쓰지 않는다 */}
      <h1
        style={{
          ...textBase,
          fontWeight: 900,
          fontSize: fitSize(scene.headline, SIZE.hook, 3),
          scale: interpolate(frame, [0, 8], [0.92, 1], enter),
        }}
      >
        {scene.headline}
      </h1>
      <div style={{ width: 160, height: 14, borderRadius: 7, background: COLOR.accent }} />
    </Stage>
  );
};

export const BigTextView: React.FC<{ scene: ReelScene }> = ({ scene }) => (
  <Stage>
    <Headline text={scene.headline} base={SIZE.hook - 8} weight={900} />
  </Stage>
);

export const NumberView: React.FC<{ scene: ReelScene & { value?: string } }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const value = scene.value ?? '';
  return (
    <Stage>
      <Headline text={scene.headline} base={SIZE.headlineSmall} weight={700} />
      <div
        style={{
          ...textBase,
          fontWeight: 900,
          color: COLOR.accent,
          fontSize: Math.min(SIZE.value, fitSize(value, SIZE.value * 0.62, 1) / 0.62),
          lineHeight: 1.05,
          scale: interpolate(frame, [3, 14], [0.6, 1], enter),
          opacity: interpolate(frame, [3, 8], [0, 1], enter),
        }}
      >
        {value}
      </div>
    </Stage>
  );
};

const Card: React.FC<{ label: string; text: string; delay: number }> = ({ label, text, delay }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        background: COLOR.card,
        borderRadius: SIZE.radius,
        padding: '48px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 20,
        opacity: interpolate(frame, [delay, delay + 8], [0, 1], enter),
        translate: interpolate(frame, [delay, delay + 12], ['0px 40px', '0px 0px'], enter),
      }}
    >
      <div style={{ ...textBase, fontWeight: 700, color: COLOR.sub, fontSize: Math.min(SIZE.cardLabel, Math.floor(380 / Math.max(label.length, 1))) }}>
        {label}
      </div>
      <div style={{ ...textBase, fontWeight: 900, color: COLOR.accent, fontSize: Math.min(SIZE.cardText, Math.floor((400 * 2) / Math.max(text.length, 1))) }}>
        {text}
      </div>
    </div>
  );
};

export const CompareView: React.FC<{ scene: ReelScene & { left?: { label: string; text: string }; right?: { label: string; text: string } } }> = ({ scene }) => (
  <Stage>
    <Headline text={scene.headline} base={SIZE.headlineSmall} />
    <div style={{ display: 'flex', width: '100%', gap: 32, alignItems: 'stretch' }}>
      <Card label={scene.left?.label ?? ''} text={scene.left?.text ?? ''} delay={4} />
      <Card label={scene.right?.label ?? ''} text={scene.right?.text ?? ''} delay={10} />
    </div>
  </Stage>
);

export const ListView: React.FC<{ scene: ReelScene & { items?: string[] } }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = scene.items ?? [];
  return (
    <Stage>
      <Headline text={scene.headline} base={SIZE.headlineSmall} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28, width: '100%' }}>
        {items.map((item, i) => {
          const start = 6 + i * Math.round(fps * 0.4);
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 28,
                background: COLOR.card,
                borderRadius: SIZE.radius,
                padding: '28px 36px',
                opacity: interpolate(frame, [start, start + 8], [0, 1], enter),
                translate: interpolate(frame, [start, start + 12], ['-40px 0px', '0px 0px'], enter),
              }}
            >
              <div
                style={{
                  ...textBase,
                  flex: 'none',
                  width: 76,
                  height: 76,
                  borderRadius: 38,
                  background: COLOR.accent,
                  color: COLOR.bg,
                  fontWeight: 900,
                  fontSize: 44,
                  lineHeight: '76px',
                }}
              >
                {i + 1}
              </div>
              <div style={{ ...textBase, textAlign: 'left', fontWeight: 800, fontSize: Math.min(SIZE.item, Math.floor(700 / Math.max(item.length, 1))) }}>
                {item}
              </div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};

/** 대사를 16자 안팎의 조각으로 나눈다. 띄어쓰기 단위로 자른다. */
export function chunkNarration(text: string, max = 16): string[] {
  const words = text.trim().split(/\s+/);
  const chunks: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > max) {
      chunks.push(line);
      line = word;
    } else {
      line = next;
    }
    if (/[.?!]$/.test(word)) {
      chunks.push(line);
      line = '';
    }
  }
  if (line) chunks.push(line);
  return chunks;
}

/** 자막: 음성 길이 안에서 글자 수 비율로 조각을 넘긴다. 장면 길이가 곧 음성 길이라 따로 싱크를 맞추지 않는다. */
export const Subtitle: React.FC<{ text: string; speechFrames: number }> = ({ text, speechFrames }) => {
  const frame = useCurrentFrame();
  const chunks = chunkNarration(text);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let acc = 0;
  let current = chunks[chunks.length - 1] ?? '';
  for (const chunk of chunks) {
    acc += chunk.length;
    if (frame < (acc / total) * speechFrames) {
      current = chunk;
      break;
    }
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.side,
        right: SAFE.side,
        top: 1230,
        height: SAFE.contentBottom - 1230 - 20,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          ...textBase,
          fontWeight: 700,
          fontSize: SIZE.caption,
          background: COLOR.captionBg,
          borderRadius: 20,
          padding: '18px 32px',
          maxWidth: '100%',
        }}
      >
        {current}
      </div>
    </div>
  );
};
