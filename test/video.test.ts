import { describe, expect, it } from 'vitest';
import { mockScript } from '../src/features/script/mock.ts';
import { inspectMp4, pcmToWav, readWav } from '../src/features/video/media.ts';
import { planScenes } from '../src/features/video/plan.ts';
import { chunkNarration } from '../src/features/video/remotion/scenes.tsx';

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
    expect(scenes[0]).toMatchObject({ type: 'hook', headline: mockScript.hook, audio: 'audio/0.wav' });
    expect(scenes[1]?.durationInFrames).toBe(Math.ceil(4.5 * 30) + 9);
  });
  it('25초보다 짧으면 마지막 장면을 늘린다', () => {
    const scenes = planScenes(mockScript, speeches(2));
    expect(scenes.reduce((n, s) => n + s.durationInFrames, 0)).toBe(25 * 30);
  });
  it('40초를 넘으면 멈춘다', () => {
    expect(() => planScenes(mockScript, speeches(7))).toThrow(/40초/);
  });
  it('자막은 짧은 조각으로 나뉜다', () => {
    const chunks = chunkNarration('생활비 통장, 저축 통장, 비상금 통장. 이렇게 세 개예요.');
    expect(chunks.join(' ')).toBe('생활비 통장, 저축 통장, 비상금 통장. 이렇게 세 개예요.');
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(20);
  });
});
