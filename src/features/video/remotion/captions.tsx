// 단어 자막: 말하는 단어가 하나씩 튀어나온다. 지금 단어는 초록, *강조* 한 글자에는 형광펜이 그어진다.
import type React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { BUBBLE, CAPTION, FONT, INK, VIDEO } from '../tokens.ts';
import type { CaptionWord } from './props.ts';

/** Pretendard 굵은 글자 폭 어림 (글자 크기 1 기준, 렌더한 화면에서 잰 값) */
function width(text: string): number {
  return [...text].reduce((n, ch) => n + (/[가-힣]/.test(ch) ? 0.845 : /[\d%A-Z]/.test(ch) ? 0.63 : ch === ' ' ? 0.24 : 0.32), 0);
}

/** 자막에서는 쉼표·마침표를 빼고 물음표·느낌표만 남긴다. 48,000 같은 숫자 안의 쉼표는 둔다. */
export const shown = (text: string) => text.replace(/[.,]+$/, '');

const PAUSE_MARK = /[.,?!]$/;
/** 뒤 단어를 꾸미는 말. 줄 끝에 남기지 않는다 */
const MODIFIER = /^(한|두|세|네|몇|이|그|저|내|제|더|덜|안|못|딱|꼭|잘|다|또|각|매|첫|새|전|약|총|연|왜|뭘|제일|가장|아주|거의)$/;
/** 앞말에 기대는 말. 줄 처음에 두지 않는다 */
const DEPENDENT = /^(수|것|거|게|걸|때|때문|뿐|만큼|대로|동안|정도|원|명|개|번|년|달|배|주|있|없|보세요|볼게요|봐요|돼요|해요|하죠|줘요|주는|주세요|두고)/;

/** 조사나 어미로 끝난 말. 이 뒤가 끊기 좋다 */
const CLOSED = /(은|는|이|가|을|를|에|도|로|면|고|서|게|지|만|의|와|과|나|요|다|며|건|데)$/;

/** 두 단어 사이에서 줄을 끊을 때의 어색함. 0 이면 끊기 좋은 자리다 */
function breakCost(prev: CaptionWord, next: CaptionWord): number {
  if (prev.strong && next.strong) return 20; // *4만 8천 원* 은 나누지 않는다
  return (MODIFIER.test(prev.text) ? 3 : CLOSED.test(prev.text) ? 0 : 1) + (/\d[만천백억조]?$/.test(prev.text) ? 3 : 0) + (DEPENDENT.test(next.text) ? 2 : 0);
}

/** 한 줄에 들어가는 묶음으로 나눈다. 문장부호에서는 반드시 끊고, 나머지는 뜻이 이어지는 말끼리 붙인다. */
export function phrases(words: CaptionWord[], limit: number): CaptionWord[][] {
  const out: CaptionWord[][] = [];
  for (let first = 0; first < words.length; ) {
    const mark = words.findIndex((w, i) => i >= first && PAUSE_MARK.test(w.text));
    const chunk = words.slice(first, mark < 0 ? words.length : mark + 1);
    first += chunk.length;
    // best[i]: 앞의 i 단어를 줄로 나눈 가장 좋은 방법
    const best: Array<{ cost: number; from: number }> = [{ cost: 0, from: 0 }];
    for (let i = 1; i <= chunk.length; i += 1) {
      best[i] = { cost: Infinity, from: i - 1 };
      for (let from = 0; from < i; from += 1) {
        const w = width(chunk.slice(from, i).map((x) => shown(x.text)).join(' '));
        if (w > limit && i - from > 1) continue;
        const stub = i === chunk.length && from > 0 && w < 3 ? 2.5 : 0; // 마지막 줄에 짧은 말 하나만 남는 것
        const cut = i < chunk.length ? breakCost(chunk[i - 1]!, chunk[i]!) : 0;
        const cost = best[from]!.cost + 1.5 + 2 * Math.max(0, 1 - w / limit) ** 2 + stub + cut;
        if (cost < best[i]!.cost) best[i] = { cost, from };
      }
    }
    const lines: CaptionWord[][] = [];
    for (let i = chunk.length; i > 0; i = best[i]!.from) lines.unshift(chunk.slice(best[i]!.from, i));
    out.push(...lines);
  }
  return out;
}

const LEAD = 2; // 소리보다 살짝 먼저 보여야 맞아 보인다
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const pop = { ...clamp, easing: Easing.out(Easing.back(2.2)) };

/** next 는 다음 단어가 나오는 프레임, joined 는 다음 단어까지 형광펜이 이어지는지 */
const WordView: React.FC<{ word: CaptionWord; next: number; joined: boolean }> = ({ word, next, joined }) => {
  const frame = useCurrentFrame();
  const at = word.from - LEAD;
  const now = frame >= at && frame < next - LEAD;
  const text = shown(word.text);
  const [a, b] = word.strong ?? [0, 0];
  const mark = interpolate(frame, [at + 2, at + 8], [0, 100], clamp);
  return (
    <span
      style={{
        display: 'inline-block',
        whiteSpace: 'pre',
        scale: interpolate(frame, [at, at + 5], [0.72, 1], pop),
        translate: `0px ${interpolate(frame, [at, at + 5], [16, 0], pop)}px`,
        color: now && !word.strong ? CAPTION.now : INK,
      }}
    >
      {text.slice(0, a)}
      {word.strong ? (
        <span
          style={{
            backgroundImage: `linear-gradient(${CAPTION.marker}, ${CAPTION.marker})`,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: '0 82%',
            backgroundSize: `${mark}% 46%`,
          }}
        >
          {text.slice(a, b) + (joined ? ' ' : '')}
        </span>
      ) : null}
      {text.slice(b)}
    </span>
  );
};

type Box = { bottom: number } & ({ left: number; right?: undefined } | { right: number; left?: undefined });

/**
 * 말풍선. side 는 캐릭터가 있는 쪽(꼬리 방향), rows 는 한 번에 보일 줄 수.
 * 다 찼을 때의 크기로 자리를 잡아 두고, 그 자리의 왼쪽 위에서부터 단어가 나올 때마다 말풍선이 커진다.
 */
export const Captions: React.FC<{ words: CaptionWord[]; side: 'left' | 'right'; box: Box; size: number; limit: number; rows?: number }> = ({ words, side, box, size, limit, rows = 1 }) => {
  const frame = useCurrentFrame();
  const pages: CaptionWord[][][] = [];
  for (const line of phrases(words, limit)) {
    const page = pages[pages.length - 1];
    if (page && page.length < rows && !PAUSE_MARK.test(page[page.length - 1]!.at(-1)!.text)) page.push(line);
    else pages.push([line]);
  }
  const index = pages.filter((page) => frame >= page[0]![0]!.from - LEAD).length - 1;
  const page = pages[index];
  if (!page) return null;
  const start = page[0]![0]!.from - LEAD;
  const flat = [...page.flat(), ...(pages[index + 1]?.[0] ?? [])];
  const bubble: React.CSSProperties = {
    borderRadius: 34,
    padding: `${size * 0.36}px ${size * 0.42}px`,
    fontFamily: FONT.body,
    fontWeight: 800,
    fontSize: size,
    lineHeight: 1.28,
    letterSpacing: '-0.01em',
    whiteSpace: 'pre',
  };
  return (
    <div style={{ position: 'absolute', ...(side === 'left' ? { left: box.left } : { right: box.right }), bottom: VIDEO.height - box.bottom }}>
      <div style={{ ...bubble, visibility: 'hidden' }}>
        {page.map((line, r) => (
          <div key={r}>{line.map((w) => shown(w.text)).join(' ')}</div>
        ))}
      </div>
      <div
        data-bubble
        style={{
          ...bubble,
          position: 'absolute',
          left: 0,
          top: 0,
          background: BUBBLE.bg,
          color: INK,
          transformOrigin: side === 'left' ? '0% 50%' : '100% 30%',
          scale: interpolate(frame, [start, start + 5], [0.93, 1], pop),
          boxShadow: '0 7px 0 rgba(0,0,0,0.13)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            [side]: -22,
            top: size - 16, // 첫 줄 가운데
            borderTop: '16px solid transparent',
            borderBottom: '16px solid transparent',
            [side === 'left' ? 'borderRight' : 'borderLeft']: `24px solid ${BUBBLE.bg}`,
          }}
        />
        {page.map((line, r) => {
          const said = line.filter((w) => frame >= w.from - LEAD);
          return said.length ? (
            <div key={r}>
              {said.map((word, i) => {
                const joined = !!word.strong && word.strong[1] === word.text.length && line[i + 1]?.strong?.[0] === 0;
                return (
                  <span key={i}>
                    <WordView word={word} next={flat[flat.indexOf(word) + 1]?.from ?? Infinity} joined={joined && i + 1 < said.length} />
                    {i + 1 < said.length && !joined ? ' ' : ''}
                  </span>
                );
              })}
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
};

const spokenForm = (text: string) => shown(text).replace('%', '퍼센트');

/** 화면 글자(needles)를 대사에서 말하는 프레임. 앞쪽 단어부터 찾고(한 글자는 건너뛴다), 없으면 fallback */
export function cueFrame(words: CaptionWord[], needles: string[], fallback: number, after = -1): number {
  const heads = needles.flatMap((n) => n.trim().split(/\s+/)).map(spokenForm).filter((n) => n.length >= 2);
  for (const head of heads) {
    const hit = words.find((w) => w.from > after && (w.text.startsWith(head) || (shown(w.text).length >= 2 && head.startsWith(shown(w.text)))));
    if (hit) return Math.max(0, hit.from - 3);
  }
  return fallback;
}

/** 숫자를 말하는 프레임. 여러 번 나오면 마지막 덩어리의 첫 단어 */
export function numberFrame(words: CaptionWord[], fallback: number): number {
  let i = words.length - 1;
  while (i >= 0 && !/\d/.test(words[i]!.text)) i -= 1;
  if (i < 0) return fallback;
  while (i > 0 && /\d/.test(words[i - 1]!.text)) i -= 1;
  return Math.max(0, words[i]!.from - 2);
}
