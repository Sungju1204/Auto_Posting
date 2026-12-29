import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mockScript } from '../src/features/script/mock.ts';
import { inspectMp4, pcmToWav, readWav } from '../src/features/video/media.ts';
import { ensureLessonWith, planScenes } from '../src/features/video/plan.ts';
import { coverText, themeOf, THEMES } from '../src/features/video/remotion/BrandCover.tsx';
import { cueFrame, numberFrame, phrases, shown } from '../src/features/video/remotion/captions.tsx';
import { posterLines, posterSizes } from '../src/features/video/remotion/Opening.tsx';
import { coverMs, settledFrames, totalFrames } from '../src/features/video/remotion/props.ts';
import { fitSize, juaWidth, rollValue } from '../src/features/video/remotion/scenes.tsx';
import { splitWords } from '../src/features/video/timing.ts';
import { BUBBLE, OPENING, OUTRO_FRAMES } from '../src/features/video/tokens.ts';

function box(type: string, ...children: Buffer[]): Buffer {
  const body = Buffer.concat(children);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, 'ascii');
  return Buffer.concat([head, body]);
}
const trak = (withElst: boolean) => box('trak', withElst ? box('edts', box('elst', Buffer.alloc(8))) : Buffer.alloc(0), box('mdia'));

describe('MP4 검사', () => {
  it('moov 가 앞에 있고 elst 가 없으면 통과', () => {
    const info = inspectMp4(Buffer.concat([box('ftyp', Buffer.alloc(8)), box('moov', trak(false)), box('mdat', Buffer.alloc(16))]));
    expect(info).toMatchObject({ moovBeforeMdat: true, hasEditList: false });
  });
  it('moov 가 뒤에 있으면 잡는다', () => {
    const info = inspectMp4(Buffer.concat([box('ftyp'), box('mdat', Buffer.alloc(16)), box('moov', trak(false))]));
    expect(info.moovBeforeMdat).toBe(false);
  });
  it('edit list 를 잡는다', () => {
    const info = inspectMp4(Buffer.concat([box('ftyp'), box('moov', trak(true)), box('mdat')]));
    expect(info.hasEditList).toBe(true);
  });
});

describe('음성 길이 → 장면 길이', () => {
  it('WAV 길이를 읽는다 (24kHz 16bit mono 1.5초)', () => {
    expect(readWav(pcmToWav(Buffer.alloc(24000 * 2 * 1.5))).seconds).toBeCloseTo(1.5);
  });

  const speeches = (sec: number) => Array.from({ length: mockScript.scenes.length + 1 }, (_, i) => ({ file: `${i}.wav`, seconds: sec }));

  it('장면 = 훅 + 대본 장면, 길이는 음성 길이 + 여유', () => {
    const scenes = planScenes(mockScript, speeches(4.5));
    expect(scenes[0]).toMatchObject({ type: 'cover', narration: mockScript.hook, title: mockScript.coverTitle, mood: 'smile', audio: 'audio/0.wav' });
    // 여는 화면은 바로 말하고 바로 넘어간다: 앞 2프레임, 뒤 3프레임
    expect(scenes[0]).toMatchObject({ lead: 2, durationInFrames: 2 + Math.ceil(4.5 * 30) + 3 });
    expect(scenes[1]).toMatchObject({ lead: 9, durationInFrames: 9 + Math.ceil(4.5 * 30) + 11 });
    // 숫자 장면은 읽을 틈 0.6초를 더 준다
    expect(scenes[3]).toMatchObject({ type: 'number', durationInFrames: 9 + Math.ceil(4.5 * 30) + 11 + 18 });
  });
  it('음성 앞뒤 무음은 장면 길이에 넣지 않는다', () => {
    const word = { text: '안녕', start: 0.65, end: 1.2, strong: null };
    const scenes = planScenes(mockScript, speeches(6).map((s) => ({ ...s, words: [word], mouth: new Array(180).fill(0), voice: { start: 0.65, end: 5 } })));
    // 0.65초에 시작하는 소리: 0.05초를 남기고 18프레임을 잘라 낸다
    expect(scenes[2]).toMatchObject({ audioTrim: 18, durationInFrames: 9 + 150 - 18 + 11 });
    expect(scenes[2]!.words[0]!.from).toBe(9 + 20 - 18);
    expect(scenes[2]!.mouth).toHaveLength(180 - 18);
  });
  it('30초보다 짧으면 마지막 장면을 늘린다', () => {
    const scenes = planScenes(mockScript, speeches(2));
    expect(scenes.reduce((n, s) => n + s.durationInFrames, 0)).toBe(30 * 30);
  });
  it('맨 끝에 표지를 붙이고, 그 한가운데를 인스타그램 표지로 쓴다', () => {
    const scenes = planScenes(mockScript, speeches(2));
    expect(totalFrames(scenes)).toBe(900 + OUTRO_FRAMES);
    expect(coverMs(scenes)).toBe(30_300);
  });
  it('60초를 넘으면 멈춘다', () => {
    expect(() => planScenes(mockScript, speeches(9))).toThrow(/60초/);
  });
});

describe('자막과 숫자', () => {
  const lines = (text: string) =>
    phrases(splitWords(text).map((w, i) => ({ ...w, from: i, to: i + 1 })), BUBBLE.limit).map((line) => line.map((w) => shown(w.text)).join(' '));

  it('문장부호에서 끊는다', () => {
    expect(lines('생활비 통장, 저축 통장, 비상금 통장. 이렇게 세 개면 충분해요!')).toEqual(['생활비 통장', '저축 통장', '비상금 통장', '이렇게 세 개면', '충분해요!']);
  });
  it('강조한 말과 꾸미는 말은 나누지 않는다', () => {
    expect(lines('그래서 이자가 *4만 8천 원*이에요.')).toEqual(['그래서 이자가', '4만 8천 원이에요']);
    expect(lines('예금은 목돈을 한 번에 맡기는 거고,')).toEqual(['예금은 목돈을', '한 번에 맡기는 거고']);
    expect(lines('은행이 망하면 내 돈은 어떻게 될까요?')).toEqual(['은행이 망하면 내 돈은', '어떻게 될까요?']);
  });
  it('화면 요소는 그 말을 하는 순간에 나온다', () => {
    const words = splitWords('생활비 통장, 저축 통장, 그리고 연 4퍼센트 이자예요. 모두 2만 6천 원!').map((w, i) => ({ ...w, from: i * 10, to: i * 10 + 10 }));
    expect(cueFrame(words, ['저축 통장'], 999, 0)).toBe(17); // 앞의 "통장" 이 아니라 "저축" 에서
    expect(cueFrame(words, ['연 4%'], 999)).toBe(57);
    expect(cueFrame(words, ['없는 말'], 999)).toBe(999);
    expect(numberFrame(words, 999)).toBe(88); // 마지막 숫자 덩어리의 첫 단어
  });
  it('숫자는 모양을 지키며 올라가고, 끝에는 대본 그대로다', () => {
    expect(rollValue('이자 48,000원', 0.5)).toBe('이자 24,000원');
    expect(rollValue('연 2.50%', 0.5)).toBe('연 1.25%');
    expect(rollValue('이자 48,000원', 1)).toBe('이자 48,000원');
  });
});

describe('여는 화면', () => {
  it('표지 제목을 화면 가득 채울 짧은 줄로 나눈다', () => {
    expect(posterLines(['내 신용점수', '조회하면 깎여?'])).toEqual(['내 신용점수', '조회하면', '깎여?']);
    expect(posterLines(['예금 적금', '뭐가 달라?'])).toEqual(['예금 적금', '뭐가 달라?']);
    expect(posterLines(['코스피 왜', '출렁였을까?'])).toEqual(['코스피 왜', '출렁였을까?']);
    expect(posterLines(['다 올랐는데', '반도체는 왜?'])).toEqual(['다 올랐는데', '반도체는', '왜?']);
  });
  it('줄마다 폭 안에 들어가고, 다 더한 높이가 자리를 넘지 않는다', () => {
    const rows = posterLines(['5,300 앞에서', '멈춘 코스피']);
    const sizes = posterSizes(rows, 600);
    rows.forEach((r, i) => expect(juaWidth(r) * sizes[i]!).toBeLessThanOrEqual(OPENING.width));
    expect(sizes.reduce((n, s) => n + s * OPENING.lineHeight, 0)).toBeLessThanOrEqual(600);
  });
});

describe('금융새내기 표지', () => {
  it('조례·종례는 이름표에 주제를, 책에 날짜와 코너 이름을 적는다', () => {
    expect(coverText(0, '12/28 종례', 'closing')).toEqual({ tab: '오늘의 한국 증시', books: ['12/28', '종례'] });
    expect(coverText(0, '12/29 조례', 'morning')).toEqual({ tab: '밤사이 미국 증시', books: ['12/29', '조례'] });
    expect(coverText(0, '12/26 총정리', 'week')).toEqual({ tab: '이번 주 증시 정리', books: ['12/26', '총정리'] });
    expect(coverText(0, '12/27 시간표', 'plan')).toEqual({ tab: '다음 주 경제 일정', books: ['12/27', '시간표'] });
    expect(coverText(4, '4교시')).toEqual({ tab: '4교시', books: ['금융', '새내기'] });
  });

  it('교시 번호로 테마를 돌려 쓴다 (칠판·공책·연두)', () => {
    expect(themeOf(1)).toBe(THEMES[0]);
    expect(themeOf(2)).toBe(THEMES[1]);
    expect(themeOf(4)).toBe(THEMES[0]);
  });

  it('목 표지 제목은 한 줄 7자 안팎', () => {
    for (const line of mockScript.coverTitle) expect(line.length).toBeLessThanOrEqual(9);
    expect(juaWidth('금리가')).toBeCloseTo(2.55);
  });

  it('영상에 박힌 교시 번호가 다를 때만 다시 렌더한다', async () => {
    const id = 'reel-test-lesson';
    const dir = path.join(process.cwd(), 'out', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'render.json'), JSON.stringify({ lesson: 2 }));
    const calls: number[] = [];
    const render = async (_id: string, lesson: number) => calls.push(lesson);
    try {
      expect(await ensureLessonWith(id, 2, render)).toBe(false);
      expect(await ensureLessonWith(id, 3, render)).toBe(true);
      expect(calls).toEqual([3]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('글자 넘침', () => {
  it('띄어쓰기가 없는 긴 숫자는 한 줄에 들어가게 줄인다 (2026-12-29 종례의 133,580원)', () => {
    expect(fitSize('133,580원', 128, 2, 434) * juaWidth('133,580원')).toBeLessThanOrEqual(434);
    expect(fitSize('+5천억 넘게', 128, 2, 434)).toBeGreaterThan(fitSize('+5천억넘게', 128, 2, 434)); // 나눌 수 있으면 크게 둔다
    expect(fitSize('15%', 128, 2, 434)).toBe(128);
  });

  it('장면마다 내용이 빠지기 전의 한 프레임을 본다', () => {
    const scenes = [{ type: 'cover', durationInFrames: 87 }, { type: 'compare', durationInFrames: 200 }] as unknown as Parameters<typeof settledFrames>[0];
    expect(settledFrames(scenes)).toEqual([{ at: 86, name: '여는 화면' }, { at: 280, name: '장면 1 compare' }]);
  });
});
