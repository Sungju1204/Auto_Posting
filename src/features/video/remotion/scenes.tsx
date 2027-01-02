// 본문 장면. 표지와 같은 교시 테마 색·책상을 쓰고, 화면 요소는 그 말을 할 때 나타난다.
// 화면 글자는 위 250px ~ 1200px 안에, 단어 자막은 캐릭터 옆 말풍선에 둔다. 1500 아래는 책상이라 글자가 없다.
import type React from 'react';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Sun, type Live, type Theme } from './BrandCover.tsx';
import { cueFrame, numberFrame } from './captions.tsx';
import type { CaptionWord } from './props.ts';
import { CHANGE_COLOR, DESK_Y, FONT, GOLD, RED_PEN, SAFE, SFX_VOLUME, SIZE, VIDEO } from '../tokens.ts';

const enter = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;
const STAGE = { top: SAFE.top, bottom: 1200 } as const;
const WIDTH = VIDEO.width - SAFE.side * 2;

/** Jua 글자 폭 어림 (글자 크기 1 기준). 한글 0.85, 영문 대문자·% 0.72, 공백·쉼표·점 0.3, 그 밖 0.6 */
export function juaWidth(text: string): number {
  return [...text].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 0.85 : /[A-Z%]/.test(ch) ? 0.72 : /[ .,:!]/.test(ch) ? 0.3 : 0.6), 0);
}

/** maxLines 줄로 놓을 때 가장 긴 줄의 폭. 줄은 띄어쓰기에서만 바뀐다 (133,580원 은 나뉘지 않는다). */
function longestLine(words: string[], maxLines: number): number {
  const whole = juaWidth(words.join(' '));
  if (maxLines <= 1) return whole;
  return Math.min(whole, ...words.slice(1).map((_, i) => Math.max(juaWidth(words.slice(0, i + 1).join(' ')), longestLine(words.slice(i + 1), maxLines - 1))));
}

/** maxLines 줄 안에 들어가도록 글자 크기를 줄인다. */
export function fitSize(text: string, base: number, maxLines: number, width = WIDTH): number {
  const need = longestLine(text.trim().split(/\s+/), maxLines);
  return Math.floor(Math.min(base, width / Math.max(need, 1) / 1.08));
}

const title = (t: Theme, size: number): React.CSSProperties => ({
  fontFamily: FONT.title,
  fontWeight: 400, // Jua 는 한 굵기뿐이다. h1 기본값(굵게)이면 획이 뭉개진다
  color: t.title,
  fontSize: size,
  lineHeight: 1.15,
  textAlign: 'center',
  wordBreak: 'keep-all',
  textWrap: 'balance', // 두 줄일 때 마지막 줄에 한 단어만 남지 않게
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
      <Sun t={t} />
      <rect y={DESK_Y} width={1080} height={VIDEO.height - DESK_Y} fill="#8A5210" />
      <rect y={DESK_Y} width={1080} height={30} fill="#C27C1A" />
    </svg>
  </AbsoluteFill>
);

/** 말하는 캐릭터의 움직임: 말할 때 입·잎·눈이 움직이고, 2.5초마다 깜빡인다. frame 은 영상 전체 기준이라 장면이 바뀌어도 이어진다. */
export function liveAt(frame: number, talk: number, speaking: boolean): Live {
  const sec = frame / VIDEO.fps;
  const cycle = frame % Math.round(VIDEO.fps * 2.5);
  return {
    talk,
    sway: speaking ? 7 * Math.sin(sec * Math.PI * 2 * 1.1) : 2.5 * Math.sin(sec * Math.PI * 2 * 0.45),
    look: speaking ? [2 * Math.sin(sec * Math.PI), 3 * Math.sin(sec * Math.PI * 2 * 1.3)] : [0, 0],
    blink: cycle >= 40 && cycle < 43 ? 1 : 0,
  };
}

/** 효과음. at 은 장면 처음 기준 프레임 */
export const Sfx: React.FC<{ name: keyof typeof SFX_VOLUME; at: number }> = ({ name, at }) => (
  <Sequence from={Math.max(0, Math.round(at))} durationInFrames={30} layout="none" name={name}>
    <Audio src={staticFile(`sfx/${name}.wav`)} volume={SFX_VOLUME[name]} />
  </Sequence>
);

/** 화면 글자 영역 */
const Stage: React.FC<{ children: React.ReactNode; gap?: number }> = ({ children, gap = SIZE.gap }) => (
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
      gap,
    }}
  >
    {children}
  </div>
);

/** words·lead 로 말에 맞춰 등장시킨다. end 는 말이 끝나는 프레임 */
type Body<S> = { t: Theme; scene: { headline: string; words: CaptionWord[]; lead: number; durationInFrames: number } & S };
const spokenEnd = (scene: { words: CaptionWord[]; durationInFrames: number }) => scene.words[scene.words.length - 1]?.to ?? scene.durationInFrames * 0.8;
/** 대사의 몇 % 지점 */
const along = (scene: { words: CaptionWord[]; lead: number; durationInFrames: number }, ratio: number) => scene.lead + (spokenEnd(scene) - scene.lead) * ratio;

/** 제목. 대본에서 줄을 나눠 두면(\n) 첫 줄은 바로, 다음 줄은 그 말을 하는 순간 나온다. */
const Headline: React.FC<{ t: Theme; scene: Body<object>['scene']; base: number; lines?: number }> = ({ t, scene, base, lines = 3 }) => {
  const frame = useCurrentFrame();
  const rows = scene.headline.split('\n').map((r) => r.trim());
  const size = Math.min(...rows.map((r) => fitSize(r, base, rows.length > 1 ? 1 : lines)));
  let at = 0;
  return (
    <h1 style={title(t, size)}>
      {rows.map((row, i) => {
        if (i) at = cueFrame(scene.words, [row], along(scene, i / rows.length), at);
        return (
          <div
            key={i}
            style={{
              opacity: interpolate(frame, [at, at + 6], [0, 1], enter),
              translate: interpolate(frame, [at, at + 10], ['0px 30px', '0px 0px'], enter),
            }}
          >
            {row}
          </div>
        );
      })}
    </h1>
  );
};

/** 값 안의 첫 숫자만 progress(0~1)만큼으로 바꾼다. 쉼표·소수점 모양은 그대로 둔다. */
export function rollValue(value: string, progress: number): string {
  if (progress >= 1) return value;
  return value.replace(/\d[\d,]*(?:\.(\d+))?/, (num, decimals?: string) => {
    const digits = decimals?.length ?? 0;
    const now = Number(num.replaceAll(',', '')) * progress;
    return num.includes(',') ? now.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : now.toFixed(digits);
  });
}

/** 핵심 숫자. 말하기 전에는 ? 로 비워 두고, 말하는 순간 튀어나오며 숫자가 올라가고 밑줄이 그어진다. */
const Value: React.FC<{ t: Theme; value: string; at: number; base: number }> = ({ t, value, at, base }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const blank = value.replace(/\d[\d,.]*/g, '?');
  const said = frame >= at;
  const roll = /\d(년|월|일|시)/.test(value) ? 1 : interpolate(frame, [at, at + 14], [0.15, 1], enter); // 날짜는 올리지 않는다
  return (
    <div style={{ position: 'relative', ...title(t, fitSize(value, base, 1)), lineHeight: 1.1, whiteSpace: 'nowrap' }}>
      <div style={{ visibility: 'hidden' }}>{value}</div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          color: said ? t.tab[0] : t.title,
          opacity: said ? 1 : blank === value ? 0 : interpolate(frame, [4, 12], [0, 0.35], enter),
          scale: said ? 0.72 + 0.28 * spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 190 } }) : 1,
        }}
      >
        {said ? rollValue(value, roll) : blank}
      </div>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: 'absolute', left: '2%', bottom: -14, width: '96%', height: 18, overflow: 'visible', clipPath: `inset(-20px ${interpolate(frame, [at + 8, at + 18], [102, -2], enter)}% -20px -2%)` }}>
        <path d="M0 6Q24 0 50 5T100 3" fill="none" stroke={GOLD.rim} strokeWidth={11} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
};

/** 그림: 톡 튀어나온 뒤 천천히 떠 있는다 */
const Art: React.FC<{ name: string; height: number | string; delay?: number }> = ({ name, height, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Img
      src={staticFile(`art/${name}.svg`)}
      style={{
        height,
        maxWidth: '100%',
        objectFit: 'contain',
        scale: spring({ frame: frame - delay, fps, config: { damping: 12, stiffness: 170 } }),
        translate: `0px ${8 * Math.sin((frame / fps) * Math.PI * 0.8)}px`,
      }}
    />
  );
};

/** 흐름·목록 위에 놓는 그림. 제목이 두 줄이면 남은 자리만큼 작아진다 */
const TopArt: React.FC<{ name: string }> = ({ name }) => (
  <div style={{ flex: `0 1 ${SIZE.topArt}px`, minHeight: 0, width: '100%', display: 'flex', justifyContent: 'center' }}>
    <Art name={name} height="100%" />
  </div>
);

export const BigTextView: React.FC<Body<{ art?: string }>> = ({ t, scene }) => (
  <Stage>
    {scene.art ? <Art name={scene.art} height={SIZE.art} /> : null}
    <Headline t={t} scene={scene} base={SIZE.hook} />
  </Stage>
);

export const NumberView: React.FC<Body<{ value?: string; art?: string }>> = ({ t, scene }) => {
  const at = numberFrame(scene.words, along(scene, 0.4));
  return (
    <>
      <Sfx name="ding" at={at} />
      <Stage>
        {scene.art ? <Art name={scene.art} height={SIZE.art * 0.75} /> : null}
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <Value t={t} value={scene.value ?? ''} at={at} base={SIZE.value} />
      </Stage>
    </>
  );
};

type SideProps = { label: string; text: string; art?: string };

const Card: React.FC<{ t: Theme; side: SideProps | undefined; delay: number }> = ({ t, side, delay }) => {
  const { label, text, art } = side ?? { label: '', text: '' };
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
      {art ? <Art name={art} height={SIZE.cardArt} delay={delay + 4} /> : null}
      <div style={{ ...title(t, fitSize(label, SIZE.cardLabel, 1, inner)), color: t.books[1], opacity: 0.75 }}>{label}</div>
      <div style={{ ...title(t, fitSize(text, art ? SIZE.cardText : SIZE.cardTextOnly, 2, inner)), color: t.books[1] }}>{text}</div>
    </div>
  );
};

export const CompareView: React.FC<Body<{ left?: SideProps; right?: SideProps }>> = ({ t, scene }) => {
  const needles = (side: SideProps | undefined) => (side ? [side.label, side.text] : []);
  const left = cueFrame(scene.words, needles(scene.left), scene.lead);
  const right = cueFrame(scene.words, needles(scene.right), along(scene, 0.5), left + 8);
  return (
    <>
      <Sfx name="pop" at={left} />
      <Sfx name="pop" at={right} />
      <Stage>
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <div style={{ display: 'flex', width: '100%', gap: 32, alignItems: 'stretch' }}>
          <Card t={t} side={scene.left} delay={left} />
          <Card t={t} side={scene.right} delay={right} />
        </div>
      </Stage>
    </>
  );
};

/** 항목마다 그 말을 하는 순간. 못 찾으면 대사 길이에 고르게 편다 */
function itemStarts(scene: { words: CaptionWord[]; lead: number; durationInFrames: number }, items: string[]): number[] {
  let after = -1;
  return items.map((item, i) => {
    const at = Math.max(after + 6, cueFrame(scene.words, [item], along(scene, i / items.length), after));
    after = at;
    return at;
  });
}

export const ListView: React.FC<Body<{ items?: string[]; art?: string }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const items = scene.items ?? [];
  const starts = itemStarts(scene, items);
  return (
    <>
      {starts.map((at, i) => <Sfx key={i} name="pop" at={at} />)}
      <Stage gap={scene.art ? SIZE.gapTight : undefined}>
        {scene.art ? <TopArt name={scene.art} /> : null}
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: scene.art ? 18 : 26, width: '100%' }}>
          {items.map((item, i) => {
            const start = starts[i]!;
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
                  padding: scene.art ? '14px 32px' : '24px 32px',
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
    </>
  );
};

/** 시세판: 지수 이름을 말할 때 줄이 나오고, 등락률을 말할 때 화살표가 튀어나온다. 오름은 빨강, 내림은 파랑. */
export const BoardView: React.FC<Body<{ rows?: Array<{ name: string; value: string; change: string }> }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows = scene.rows ?? [];
  const starts = itemStarts(scene, rows.map((r) => r.name));
  const numbers = starts.map((at) => Math.max(at + 6, (scene.words.find((w) => w.from > at + 4 && /\d/.test(w.text))?.from ?? at + 12) - 2));
  return (
    <>
      {numbers.map((at, i) => <Sfx key={i} name="pop" at={at} />)}
      <Stage>
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26, width: '100%' }}>
          {rows.map((row, i) => {
            const [at, numberAt] = [starts[i]!, numbers[i]!];
            const way = row.change.startsWith('+') ? 'up' : row.change.startsWith('-') ? 'down' : 'flat';
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: t.books[0],
                  border: `6px solid ${t.books[2]}`,
                  borderRadius: SIZE.radius,
                  padding: '26px 34px',
                  opacity: interpolate(frame, [at, at + 8], [0, 1], enter),
                  translate: interpolate(frame, [at, at + 12], ['0px 34px', '0px 0px'], enter),
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div style={{ ...title(t, 50), textAlign: 'left', color: t.books[1], opacity: 0.75 }}>{row.name}</div>
                  <div style={{ ...title(t, 84), textAlign: 'left', color: t.books[1], lineHeight: 1.05 }}>{row.value}</div>
                </div>
                <div style={{ ...title(t, 68), background: CHANGE_COLOR[way], color: '#FFFFFF', borderRadius: 24, padding: '20px 26px 14px', lineHeight: 1, whiteSpace: 'nowrap', scale: spring({ frame: frame - numberAt, fps, config: { damping: 11, stiffness: 180 } }) }}>
                  <svg viewBox="0 0 40 36" style={{ width: '0.62em', height: '0.56em', marginRight: '0.18em' }}>
                    {way === 'flat' ? <rect x={2} y={14} width={36} height={9} rx={4} fill="#FFFFFF" /> : <path d={way === 'up' ? 'M20 2L38 34H2Z' : 'M20 34L2 2H38Z'} fill="#FFFFFF" strokeLinejoin="round" />}
                  </svg>
                  {row.change.replace(/^[+-]/, '')}
                </div>
              </div>
            );
          })}
        </div>
      </Stage>
    </>
  );
};

/** 흐름: 무엇이 무엇으로 이어지는지 위에서 아래로 화살표로 잇는다. 상자마다 그 말을 할 때 나온다. */
export const FlowView: React.FC<Body<{ items?: string[]; art?: string }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const items = scene.items ?? [];
  const starts = itemStarts(scene, items);
  // 그림이 있으면 상자와 화살표를 낮춰 자리를 낸다
  const [base, arrow, gap, padding] = scene.art ? [SIZE.item, 46, 6, '18px 30px 12px'] : [SIZE.item + 8, 62, 12, '28px 30px 22px'];
  const size = Math.min(...items.map((item) => fitSize(item, base, 1, WIDTH - 90)));
  return (
    <>
      {starts.map((at, i) => <Sfx key={i} name="pop" at={at} />)}
      <Stage gap={scene.art ? SIZE.gapTight : undefined}>
        {scene.art ? <TopArt name={scene.art} /> : null}
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap, width: '100%' }}>
          {items.map((item, i) => {
            const at = starts[i]!;
            const last = i === items.length - 1;
            return (
              <div key={i} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap }}>
                {i ? (
                  <svg width={64} height={arrow} viewBox="0 0 64 62" style={{ clipPath: `inset(0 0 ${interpolate(frame, [at - 5, at + 3], [100, 0], enter)}% 0)` }}>
                    <path d="M32 6V50M12 32L32 53L52 32" fill="none" stroke={GOLD.rim} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
                <div
                  style={{
                    ...title(t, size),
                    width: '100%',
                    background: last ? t.tab[0] : t.books[0],
                    color: last ? t.tab[1] : t.books[1],
                    border: `6px solid ${last ? t.tab[0] : t.books[2]}`,
                    borderRadius: SIZE.radius,
                    padding,
                    opacity: interpolate(frame, [at, at + 8], [0, 1], enter),
                    scale: interpolate(frame, [at, at + 10], [0.92, 1], enter),
                  }}
                >
                  {item}
                </div>
              </div>
            );
          })}
        </div>
      </Stage>
    </>
  );
};

/** 동전 탑: 동전 수가 곧 값이다. 비어 있는 자리는 흐린 칸으로 남겨 차이가 보이게 하고, 마지막 탑을 말할 때 빨간펜으로 동그라미를 친다. */
export const CoinsView: React.FC<Body<{ value?: string; towers?: number[]; ends?: [string, string]; note?: string }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const towers = scene.towers ?? [];
  const valueAt = numberFrame(scene.words, along(scene, 0.7));
  const never = scene.durationInFrames * 2;
  const circleAt = scene.ends ? cueFrame(scene.words, [scene.ends[1]], never) + 12 : never;
  const full = 12;
  const [gap, coin, step] = [12, 30, 33];
  const w = (WIDTH - gap * (towers.length - 1)) / towers.length;
  const height = full * step;
  // 숫자를 말하는 순간(또는 마지막 탑을 말하는 순간)에 마지막 동전이 놓이도록 쌓는 속도를 맞춘다
  const begin = scene.lead + 2;
  const pace = Math.max(24, Math.min(valueAt - 6, circleAt) - begin) / (towers.length + full * 0.45);
  const dropAt = (col: number, row: number) => begin + (col + row * 0.45) * pace;
  const last = towers.length - 1;
  const lastHeight = (towers[last] ?? 0) * step;
  const circle = interpolate(frame, [circleAt, circleAt + 12], [1.02, 0], enter);
  const small: React.CSSProperties = { fontFamily: FONT.body, fontWeight: 700, fontSize: SIZE.note, color: t.title, lineHeight: 1.3 };
  return (
    <>
      <Sfx name="ding" at={valueAt} />
      <Stage>
        <Headline t={t} scene={scene} base={SIZE.headlineSmall} lines={2} />
        <Value t={t} value={scene.value ?? ''} at={valueAt} base={SIZE.coinValue} />
        <div style={{ width: '100%' }}>
          <svg width={WIDTH} height={height} viewBox={`0 0 ${WIDTH} ${height}`} style={{ display: 'block', overflow: 'visible' }}>
            {towers.map((count, col) =>
              Array.from({ length: full }, (_, row) => {
                const x = col * (w + gap);
                const y = height - (row + 1) * step;
                if (row >= count) return <rect key={`${col}-${row}`} x={x} y={y} width={w} height={coin} rx={9} fill={t.title} opacity={0.09} />;
                const at = dropAt(col, row);
                return (
                  <g key={`${col}-${row}`} opacity={interpolate(frame, [at, at + 3], [0, 1], enter)} transform={`translate(0 ${interpolate(frame, [at, at + 7], [-46, 0], enter)})`}>
                    <rect x={x} y={y} width={w} height={coin} rx={9} fill={GOLD.rim} />
                    <rect x={x + 6} y={y + 6} width={w - 12} height={coin - 14} rx={5} fill={GOLD.face} />
                  </g>
                );
              }),
            )}
            {scene.ends ? (
              <ellipse
                cx={WIDTH - w / 2}
                cy={height - lastHeight / 2}
                rx={w / 2 + 22}
                ry={lastHeight / 2 + 20}
                transform={`rotate(-7 ${WIDTH - w / 2} ${height - lastHeight / 2})`}
                fill="none"
                stroke={RED_PEN}
                strokeWidth={9}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1 1.1"
                strokeDashoffset={circle}
              />
            ) : null}
          </svg>
          {scene.ends ? (
            <div style={{ ...small, display: 'flex', justifyContent: 'space-between', marginTop: 22 }}>
              <span>{scene.ends[0]}</span>
              <span style={{ backgroundImage: `linear-gradient(${RED_PEN}, ${RED_PEN})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 100%', backgroundSize: `${100 * (1 - Math.min(1, circle))}% 6px` }}>{scene.ends[1]}</span>
            </div>
          ) : null}
          {scene.note ? <div style={{ ...small, fontWeight: 500, textAlign: 'center', marginTop: 14 }}>{scene.note}</div> : null}
        </div>
      </Stage>
    </>
  );
};

/** Jua 에는 화살표 글자가 없어 직접 그린다 */
const Arrow: React.FC = () => (
  <svg viewBox="0 0 60 40" style={{ width: '0.95em', height: '0.63em', margin: '0 0.12em', verticalAlign: '-0.02em' }}>
    <path d="M6 20H52M36 6L52 20L36 34" fill="none" stroke={GOLD.rim} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** 마지막 필기 정리: 공책에 한 줄씩 써 내려간다. 저장해 두고 다시 볼 화면이라 끝까지 남는다. */
export const RecapView: React.FC<Body<{ items?: string[] }>> = ({ t, scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = scene.items ?? [];
  const starts = items.map((_, i) => 8 + i * Math.round(Math.max(14, (spokenEnd(scene) - 16) / items.length)));
  const size = Math.min(...items.map((item) => fitSize(item, SIZE.recap, 1, WIDTH - 170)));
  return (
    <>
      {starts.map((at, i) => <Sfx key={i} name="pop" at={at + 12} />)}
      <Stage>
        <div style={{ position: 'relative', width: '100%', background: '#FFFDF6', border: `6px solid ${t.books[2]}`, borderRadius: SIZE.radius, padding: '92px 40px 34px' }}>
          <div style={{ ...title(t, 58), position: 'absolute', left: 40, top: -46, background: t.tab[0], color: t.tab[1], borderRadius: 22, padding: '18px 34px 14px', lineHeight: 1 }}>{scene.headline}</div>
          {items.map((item, i) => {
            const at = starts[i]!;
            return (
              <div key={i} style={{ height: 150, display: 'flex', alignItems: 'center', gap: 22, borderBottom: '4px solid #DDE8CC' }}>
                <svg width={56} height={56} viewBox="0 0 56 56" style={{ flex: 'none' }}>
                  <rect x={5} y={5} width={46} height={46} rx={12} fill="none" stroke="#97C459" strokeWidth={6} />
                  <path d="M16 29L25 38L42 17" fill="none" stroke="#3B6D11" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1.1" strokeDashoffset={interpolate(frame, [at + 12, at + 19], [1.05, 0], enter)} />
                </svg>
                <div style={{ ...title(t, size), color: '#27500A', textAlign: 'left', whiteSpace: 'nowrap', clipPath: `inset(-20% ${interpolate(frame, [at, at + Math.round(fps * 0.45)], [100, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}% -20% 0)` }}>
                  {item.split('→').map((part, k) => (
                    <span key={k}>
                      {k ? <Arrow /> : null}
                      {part.trim()}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Stage>
    </>
  );
};
