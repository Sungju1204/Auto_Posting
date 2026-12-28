// 여는 화면: 표지 제목이 화면 가득 한 줄씩 박히고 캐릭터가 뛴다. 첫 프레임부터 움직인다. 이름표·책·책상은 표지와 같은 자리에 둔다.
// 표지(BrandCover)를 3초 띄우던 때는 1초 안에 절반 넘게 넘겼다 (2026-12-28 인사이트). 표지는 영상 맨 끝에 두고 인스타그램 표지로만 쓴다.
import type React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { Books, DESK_Y, INK, Mascot, THEMES, type Live, type Mood, type Outfit, type Theme } from './BrandCover.tsx';
import { juaWidth } from './scenes.tsx';
import { FONT, GOLD, OPENING, RED_PEN, VIDEO } from '../tokens.ts';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const letters = (word: string) => word.replace(/[^가-힣A-Za-z0-9]/g, '').length;

/** 표지 제목을 화면 가득 채울 짧은 줄로 나눈다: 짧은 말은 뒷말에 붙이고, 물음표로 끝나는 말은 혼자 둔다 */
export function posterLines(title: string[]): string[] {
  return title.flatMap((line) => {
    const rows: string[] = [];
    let row: string[] = [];
    for (const word of line.trim().split(/\s+/)) {
      row.push(word);
      if (letters(word) >= 3 || /[?!]$/.test(word)) {
        rows.push(row.join(' '));
        row = [];
      }
    }
    const rest = row.join(' ');
    if (rest && rows.length && letters(rest) <= 1) rows[rows.length - 1] += ` ${rest}`;
    else if (rest) rows.push(rest);
    return rows;
  });
}

/** 줄마다 폭을 꽉 채운 글자 크기. 다 더한 높이가 height 를 넘으면 함께 줄인다 */
export function posterSizes(rows: string[], height: number): number[] {
  const sizes = rows.map((r) => Math.min(OPENING.maxSize, OPENING.width / juaWidth(r)));
  const total = sizes.reduce((n, s) => n + s * OPENING.lineHeight, 0);
  return sizes.map((s) => Math.floor(s * Math.min(1, height / total)));
}

/** #RRGGBB 의 밝기 */
const light = (hex: string) => [1, 3, 5].reduce((n, i, k) => n + Number.parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k]!, 0);

export const Opening: React.FC<{ t: Theme; title: string[]; mood: Mood; live: Live; outfit?: Outfit; tab: string; books: [string, string]; frames: number }> = ({ t, title, mood, live, outfit, tab, books, frames }) => {
  const frame = useCurrentFrame();
  const bg = light(t.bg) < light(t.title) ? t.bg : t.title;
  const rows = posterLines(title);
  const sizes = posterSizes(rows, OPENING.bottom - OPENING.top - OPENING.tab);
  const slam = (i: number) => i * OPENING.beat;
  const last = slam(rows.length - 1);
  // 줄이 박힐 때마다 화면이 흔들린다
  const shake = rows.reduce((n, _, i) => {
    const d = frame - slam(i) - 3;
    return i && d >= 0 && d < 7 ? n + (1 - d / 7) * 13 * (d % 2 ? -1 : 1) : n;
  }, 0);
  const zoom = interpolate(frame, [0, 5, frames], [1.05, 1, 1.04], clamp);
  // 마지막 줄이 박힐 때 크게, 그 뒤로는 작게 뛴다
  const since = frame - last;
  const hop = since < 0 ? 0 : since < 16 ? Math.sin((since / 16) * Math.PI) * 84 : Math.abs(Math.sin(((since - 16) / 22) * Math.PI)) * 26;
  const s = 1.26;
  const x = 738 - 200 * s;
  const y = DESK_Y - 404 * s;
  return (
    <AbsoluteFill style={{ backgroundColor: bg, overflow: 'hidden' }}>
      <AbsoluteFill style={{ translate: `${shake}px ${-shake * 0.6}px` }}>
        <svg width={VIDEO.width} height={VIDEO.height} viewBox={`0 0 ${VIDEO.width} ${VIDEO.height}`} style={{ position: 'absolute', overflow: 'visible' }}>
          <g transform={`rotate(${frame * 0.7} 738 1354)`} fill="#FFFFFF" opacity={0.09}>
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M738 1354L548 -800H928Z" transform={`rotate(${i * 30} 738 1354)`} />
            ))}
          </g>
          <g transform={`translate(${x} ${y - hop}) scale(${s})`}>
            <Mascot mood={mood} leaves={THEMES[0]!.leaves} outfit={outfit} {...live} />
          </g>
          {/* 책상은 다음 장면의 책상과 같은 높이다. 흔들려도 끝이 보이지 않게 넓게 그린다 */}
          <rect x={-60} y={DESK_Y} width={VIDEO.width + 120} height={VIDEO.height} fill="#8A5210" />
          <rect x={-60} y={DESK_Y} width={VIDEO.width + 120} height={30} fill="#C27C1A" />
          <Books words={books} colors={t.books} />
          {[x + 74 * s, x + 326 * s].map((cx) => (
            <ellipse key={cx} cx={cx} cy={DESK_Y + 2 - Math.max(0, hop - 26)} rx={38} ry={27} fill={GOLD.rim} />
          ))}
        </svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ scale: zoom, translate: `${shake}px ${-shake * 0.6}px` }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: OPENING.top, height: OPENING.bottom - OPENING.top, paddingTop: OPENING.tab, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', rotate: '-2.5deg' }}>
          <div style={{ position: 'absolute', top: 0, padding: '15px 34px 11px', borderRadius: 22, backgroundColor: GOLD.face, color: INK, fontFamily: FONT.title, fontSize: 62, lineHeight: 1 }}>{tab}</div>
          {rows.map((row, i) => {
            const at = slam(i);
            const final = i === rows.length - 1;
            const size = sizes[i]!;
            return (
              <div
                key={i}
                style={{
                  position: 'relative',
                  fontFamily: FONT.title,
                  fontSize: size,
                  lineHeight: OPENING.lineHeight,
                  whiteSpace: 'pre',
                  color: final ? GOLD.face : '#FFFFFF',
                  // 캐릭터와 겹쳐도 읽히게 배경색 테두리를 두른다
                  WebkitTextStroke: `${Math.round(size * 0.11)}px ${bg}`,
                  paintOrder: 'stroke fill',
                  // 첫 줄은 0프레임부터 보인다. 나머지는 크게 날아와 박힌다
                  opacity: i ? interpolate(frame, [at - 1, at + 1], [0, 1], clamp) : 1,
                  scale: i ? interpolate(frame, [at, at + 4, at + 6, at + 8], [1.9, 0.96, 1.03, 1], { ...clamp, easing: Easing.in(Easing.quad) }) : interpolate(frame, [0, 5], [1.06, 1], clamp),
                }}
              >
                {row}
                {final ? (
                  <svg width="100%" height={size * 0.12} viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: -size * 0.03, overflow: 'visible', clipPath: `inset(-40% ${interpolate(frame, [at + 7, at + 14], [102, -2], clamp)}% -40% -2%)` }}>
                    <path d="M1 6Q30 1 52 5T99 4" fill="none" stroke={RED_PEN} strokeWidth={size * 0.06} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
