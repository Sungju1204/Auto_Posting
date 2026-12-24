// 본문 장면 4유형. 표지와 같은 교시 테마 색·책상·새싹 동전 캐릭터를 쓴다.
// 화면 글자는 위 250px ~ 1200px 안에, 자막은 캐릭터 옆 말풍선(1250 ~ 1480)에 둔다. 1500 아래는 책상이라 글자가 없다.
import type React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Mascot, type Mood, type Theme } from './BrandCover.tsx';
import { BUBBLE, DESK_Y, FONT, INK, MASCOT, SAFE, SIZE, VIDEO } from '../tokens.ts';

const enter = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;
const STAGE = { top: SAFE.top, bottom: 1200 } as const;
const WIDTH = VIDEO.width - SAFE.side * 2;

/** Jua 글자 폭 어림 (글자 크기 1 기준). 한글 0.85, 영문 대문자·% 0.72, 공백 0.3, 그 밖 0.6 */
export function juaWidth(text: string): number {
  return [...text].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 0.85 : /[A-Z%]/.test(ch) ? 0.72 : ch === ' ' ? 0.3 : 0.6), 0);
}

/** maxLines 줄 안에 들어가도록 글자 크기를 줄인다. */
export function fitSize(text: string, base: number, maxLines: number, width = WIDTH): number {
  const need = juaWidth(text) / maxLines;
  return Math.floor(Math.min(base, width / Math.max(need, 1) / 1.08));
}

const title = (t: Theme, size: number): React.CSSProperties => ({
  fontFamily: FONT.title,
  color: t.title,
  fontSize: size,
  lineHeight: 1.15,
  textAlign: 'center',
  wordBreak: 'keep-all',
  margin: 0,
});

/** 배경: 테마 색, 공책 줄(있으면), 책상 */
export const Classroom: React.FC<{ t: Theme }> = ({ t }) => (
  <AbsoluteFill style={{ backgroundColor: t.bg }}>
    <svg width={VIDEO.width} height={VIDEO.height} viewBox={`0 0 ${VIDEO.width} ${VIDEO.height}`} style={{ position: 'absolute' }}>
      {t.grid &&
        Array.from({ length: 18 }, (_, i) => 60 + i * 80).map((p) => (
          <path key={p} d={`M${p} 0V${DESK_Y}M0 ${p}H1080`} stroke={t.grid} strokeWidth={3} />
        ))}
      <rect y={DESK_Y} width={1080} height={VIDEO.height - DESK_Y} fill="#8A5210" />
      <rect y={DESK_Y} width={1080} height={30} fill="#C27C1A" />
    </svg>
  </AbsoluteFill>
);

/** 책상 위 캐릭터. 말하는 동안(speechFrames) 잎이 흔들리고 눈이 살짝 움직인다. */
export const TalkingMascot: React.FC<{ t: Theme; mood: Mood; speechFrames: number }> = ({ t, mood, speechFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const speaking = frame < speechFrames;
  const sec = frame / fps;
  const sway = speaking ? 8 * Math.sin(sec * Math.PI * 2 * 1.1) : 0;
  const look: [number, number] = speaking ? [2 * Math.sin(sec * Math.PI * 2 * 0.5), 4 * Math.sin(sec * Math.PI * 2 * 2.2)] : [0, 0];
  // 2.5초마다 한 번 깜빡인다 (3프레임)
  const cycle = frame % Math.round(fps * 2.5);
  const blink = cycle >= 40 && cycle < 43 ? 1 : 0;
  const s = MASCOT.scale;
  return (
    <svg width={VIDEO.width} height={VIDEO.height} viewBox={`0 0 ${VIDEO.width} ${VIDEO.height}`} style={{ position: 'absolute' }}>
      <g transform={`translate(${MASCOT.x} ${DESK_Y - 404 * s}) scale(${s})`}>
        <Mascot mood={mood} leaves={t.leaves} sway={sway} look={look} blink={blink} />
      </g>
    </svg>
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

/** 자막 말풍선: 음성 길이 안에서 글자 수 비율로 조각을 넘긴다. 장면 길이가 곧 음성 길이라 따로 싱크를 맞추지 않는다. */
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
        left: BUBBLE.left,
        right: BUBBLE.right,
        top: BUBBLE.top,
        height: BUBBLE.bottom - BUBBLE.top,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          background: BUBBLE.bg,
          borderRadius: 32,
          padding: '30px 36px',
          fontFamily: FONT.body,
          fontWeight: 700,
          fontSize: SIZE.caption,
          lineHeight: 1.3,
          color: INK,
          textAlign: 'center',
          wordBreak: 'keep-all',
          boxShadow: '0 6px 0 rgba(0,0,0,0.12)',
        }}
      >
        {/* 캐릭터 쪽 꼬리 */}
        <div
          style={{
            position: 'absolute',
            left: -22,
            top: '50%',
            marginTop: -16,
            width: 0,
            height: 0,
            borderTop: '16px solid transparent',
            borderBottom: '16px solid transparent',
            borderRight: `24px solid ${BUBBLE.bg}`,
          }}
        />
        {current}
      </div>
    </div>
  );
};

/** 화면 글자 영역 */
const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: 'absolute',
      left: SAFE.side,
      right: SAFE.side,
      top: STAGE.top,
      height: STAGE.bottom - STAGE.top,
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

const Headline: React.FC<{ t: Theme; text: string; base: number; lines?: number }> = ({ t, text, base, lines = 3 }) => {
  const frame = useCurrentFrame();
  return (
    <h1
      style={{
        ...title(t, fitSize(text, base, lines)),
        opacity: interpolate(frame, [0, 6], [0, 1], enter),
        translate: interpolate(frame, [0, 10], ['0px 30px', '0px 0px'], enter),
      }}
    >
      {text}
    </h1>
  );
};

type Body<S> = { t: Theme; scene: { headline: string } & S };

export const BigTextView: React.FC<Body<object>> = ({ t, scene }) => (
  <Stage>
    <Headline t={t} text={scene.headline} base={SIZE.hook} />
  </Stage>
);

export const NumberView: React.FC<Body<{ value?: string }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const value = scene.value ?? '';
  return (
    <Stage>
      <Headline t={t} text={scene.headline} base={SIZE.headlineSmall} lines={2} />
      <div
        style={{
          ...title(t, fitSize(value, SIZE.value, 1)),
          color: t.tab[0],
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

const Card: React.FC<{ t: Theme; label: string; text: string; delay: number }> = ({ t, label, text, delay }) => {
  const frame = useCurrentFrame();
  const inner = (WIDTH - 32) / 2 - 48;
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        background: t.books[0],
        border: `6px solid ${t.books[2]}`,
        borderRadius: SIZE.radius,
        padding: '44px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 18,
        opacity: interpolate(frame, [delay, delay + 8], [0, 1], enter),
        translate: interpolate(frame, [delay, delay + 12], ['0px 40px', '0px 0px'], enter),
      }}
    >
      <div style={{ ...title(t, fitSize(label, SIZE.cardLabel, 1, inner)), color: t.books[1], opacity: 0.75 }}>{label}</div>
      <div style={{ ...title(t, fitSize(text, SIZE.cardText, 2, inner)), color: t.books[1] }}>{text}</div>
    </div>
  );
};

export const CompareView: React.FC<Body<{ left?: { label: string; text: string }; right?: { label: string; text: string } }>> = ({ t, scene }) => (
  <Stage>
    <Headline t={t} text={scene.headline} base={SIZE.headlineSmall} lines={2} />
    <div style={{ display: 'flex', width: '100%', gap: 32, alignItems: 'stretch' }}>
      <Card t={t} label={scene.left?.label ?? ''} text={scene.left?.text ?? ''} delay={4} />
      <Card t={t} label={scene.right?.label ?? ''} text={scene.right?.text ?? ''} delay={10} />
    </div>
  </Stage>
);

export const ListView: React.FC<Body<{ items?: string[] }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = scene.items ?? [];
  return (
    <Stage>
      <Headline t={t} text={scene.headline} base={SIZE.headlineSmall} lines={2} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26, width: '100%' }}>
        {items.map((item, i) => {
          const start = 6 + i * Math.round(fps * 0.4);
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 28,
                background: t.books[0],
                border: `6px solid ${t.books[2]}`,
                borderRadius: SIZE.radius,
                padding: '24px 32px',
                opacity: interpolate(frame, [start, start + 8], [0, 1], enter),
                translate: interpolate(frame, [start, start + 12], ['-40px 0px', '0px 0px'], enter),
              }}
            >
              <div
                style={{
                  ...title(t, 46),
                  flex: 'none',
                  width: 78,
                  height: 78,
                  lineHeight: '80px',
                  borderRadius: 39,
                  background: t.tab[0],
                  color: t.tab[1],
                }}
              >
                {i + 1}
              </div>
              <div style={{ ...title(t, fitSize(item, SIZE.item, 1, WIDTH - 200)), color: t.books[1], textAlign: 'left' }}>{item}</div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};
