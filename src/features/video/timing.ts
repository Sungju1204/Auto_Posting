// 음성 파일에서 단어마다 말하는 시각과 입 벌림을 구한다. 외부 요청 없이 파형의 쉼과 글자 수만 쓴다.
// 쉼(무음 구간)을 문장부호에 맞춰 고정점으로 삼고, 고정점 사이는 읽는 글자 수로 나눈다.

export type Word = {
  text: string;
  /** 초. 음성 파일 처음이 0 */
  start: number;
  end: number;
  /** 대본에서 *별표* 로 감싼 글자 범위 [처음, 끝). 강조가 없으면 null */
  strong: [number, number] | null;
};

const STEP = 0.01; // 파형을 10ms 단위로 본다
const MIN_PAUSE = 0.11;

/** 강조 표시(*…*)를 뗀, 실제로 읽을 문장 */
export function spoken(narration: string): string {
  return narration.replaceAll('*', '');
}

/** 띄어쓰기로 나눈 단어와 강조 범위. *여러 단어* 를 한 번에 감싸도 된다. */
export function splitWords(narration: string): Array<Pick<Word, 'text' | 'strong'>> {
  let inside = false;
  const words: Array<Pick<Word, 'text' | 'strong'>> = [];
  for (const raw of narration.trim().split(/\s+/)) {
    let text = '';
    let strong: Word['strong'] = null;
    for (const ch of raw) {
      if (ch === '*') {
        inside = !inside;
        continue;
      }
      if (inside) strong = [strong?.[0] ?? text.length, text.length + 1];
      text += ch;
    }
    if (text) words.push({ text, strong });
  }
  return words;
}

/** 숫자를 읽을 때의 글자 수. 120 → 백이십 3, 48,000 → 사만팔천 4 */
function numberSyllables(digits: string): number {
  const groups = digits.replace(/^0+(?=\d)/, '').match(/\d{1,4}(?=(?:\d{4})*$)/g) ?? [];
  let count = 0;
  groups.forEach((group, g) => {
    [...group].forEach((d, i) => {
      const place = group.length - 1 - i;
      if (d !== '0') count += (d === '1' && place > 0 ? 0 : 1) + (place > 0 ? 1 : 0);
    });
    if (Number(group) > 0 && g < groups.length - 1) count += 1; // 만, 억
  });
  return Math.max(1, count);
}

/** 단어를 읽는 데 드는 글자 수 */
export function syllables(word: string): number {
  const text = word.replace(/(\d),(?=\d{3})/g, '$1');
  let count = 0;
  for (const part of text.match(/\d+|[가-힣]|[A-Za-z]|%/g) ?? []) {
    count += /\d/.test(part) ? numberSyllables(part) : part === '%' ? 3 : /[A-Za-z]/.test(part) ? 1.6 : 1;
  }
  return Math.max(0.5, count);
}

/** 단어가 차지하는 시간의 비율. 받침이 있으면 조금 길고, 단어마다 살짝 뜸이 있다 (한국어 음성 600단어로 맞춘 값). */
function weightOf(word: string): number {
  const finals = [...word].filter((ch) => /[가-힣]/.test(ch) && (ch.charCodeAt(0) - 0xac00) % 28 > 0).length;
  return syllables(word) + 0.3 * finals + 0.3;
}

/** 10ms 단위 소리 크기 (0~1, 큰 소리 기준으로 맞춘 값) */
export function loudness(samples: Int16Array, sampleRate: number): number[] {
  const size = Math.max(1, Math.round(sampleRate * STEP));
  const raw: number[] = [];
  for (let at = 0; at < samples.length; at += size) {
    let sum = 0;
    const end = Math.min(samples.length, at + size);
    for (let i = at; i < end; i += 1) sum += samples[i]! * samples[i]!;
    raw.push(Math.sqrt(sum / (end - at)));
  }
  const loud = [...raw].sort((a, b) => a - b)[Math.floor(raw.length * 0.95)] || 1;
  return raw.map((v) => Math.min(1, v / loud));
}

type Span = { start: number; end: number };

/** 소리가 나는 구간들 (초). 짧은 틈은 잇고 짧은 잡음은 버린다. */
export function voicedSpans(level: number[]): Span[] {
  const spans: Span[] = [];
  level.forEach((v, i) => {
    if (v < 0.07) return;
    const last = spans[spans.length - 1];
    const start = i * STEP;
    if (last && start - last.end < MIN_PAUSE) last.end = start + STEP;
    else spans.push({ start, end: start + STEP });
  });
  return spans.filter((s) => s.end - s.start >= 0.05);
}

/** 문장부호 자리에 쉼이 없을 때, 문장부호가 아닌 자리에 쉼을 둘 때, 쉼을 버릴 때(길수록 크다)의 벌점. 단위는 글자 수 */
const COST = { missEnd: 3, missComma: 1, plain: 2, plainShort: 4, short: 0.18, dropPerSecond: 30 } as const;

/**
 * 단어마다 시작·끝 시각을 매긴다.
 * 쉼마다 어느 단어 뒤인지 고르는데, 쉼과 쉼 사이의 소리 길이가 그 사이 단어들의 글자 수와 맞을수록 좋다.
 */
export function wordTimings(narration: string, level: number[]): Word[] {
  const words = splitWords(narration);
  const spans = voicedSpans(level);
  if (!words.length || !spans.length) return words.map((w) => ({ ...w, start: 0, end: level.length * STEP }));

  const running = (values: number[]) => values.reduce<number[]>((sum, v) => [...sum, sum[sum.length - 1]! + v], [0]);
  const weight = running(words.map((w) => weightOf(w.text)));
  const voiced = running(spans.map((s) => s.end - s.start));
  const n = words.length;
  const end = spans.length; // 0 = 말 시작, 1..end-1 = 쉼, end = 말 끝
  const pace = voiced[end]! / weight[n]!;
  const pause = (j: number) => spans[j]!.start - spans[j - 1]!.end;
  const missed = running(words.map((w, i) => (i === n - 1 ? 0 : /[.?!]$/.test(w.text) ? COST.missEnd : w.text.endsWith(',') ? COST.missComma : 0)));
  const dropped = running(spans.slice(1).map((_, j) => pause(j + 1) * COST.dropPerSecond));

  // best[j][i]: 쉼 j 가 단어 i 개 뒤에 올 때까지의 가장 작은 벌점
  const best = Array.from({ length: end + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const back = Array.from({ length: end + 1 }, () => new Array<[number, number]>(n + 1).fill([0, 0]));
  best[0]![0] = 0;
  for (let j = 1; j <= end; j += 1) {
    for (let i = 1; i <= n; i += 1) {
      if ((j === end) !== (i === n)) continue;
      const free = j === end || /[.?!,]$/.test(words[i - 1]!.text);
      const place = free ? 0 : pause(j) < COST.short ? COST.plainShort : COST.plain;
      for (let a = 0; a < j; a += 1) {
        for (let b = 0; b < i; b += 1) {
          const off = Math.abs((voiced[j]! - voiced[a]!) / pace - (weight[i]! - weight[b]!));
          const cost = best[a]![b]! + off + place + dropped[j - 1]! - dropped[a]! + missed[i - 1]! - missed[b]!;
          if (cost < best[j]![i]!) {
            best[j]![i] = cost;
            back[j]![i] = [a, b];
          }
        }
      }
    }
  }

  // 고른 쉼 사이를 글자 수 비율로 나눈다
  const out: Word[] = [];
  for (let j = end, i = n; j > 0; ) {
    const [a, b] = back[j]![i]!;
    const start = spans[a]!.start;
    const perWeight = (spans[j - 1]!.end - start) / (weight[i]! - weight[b]!);
    const at = (k: number) => start + (weight[k]! - weight[b]!) * perWeight;
    out.unshift(...words.slice(b, i).map((w, k) => ({ ...w, start: at(b + k), end: at(b + k + 1) })));
    [j, i] = [a, b];
  }
  return out;
}

/** 프레임마다 입을 벌리는 정도 (0~1, 0.1 단위) */
export function mouthFrames(level: number[], fps: number): number[] {
  const per = 1 / fps / STEP;
  return Array.from({ length: Math.ceil(level.length / per) }, (_, f) => {
    const part = level.slice(Math.floor(f * per), Math.max(Math.floor(f * per) + 1, Math.floor((f + 1) * per)));
    const mean = part.reduce((a, b) => a + b, 0) / part.length;
    return Math.round(Math.min(1, Math.max(0, (mean - 0.08) / 0.75)) * 10) / 10;
  });
}
