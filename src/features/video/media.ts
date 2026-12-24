// 미디어 파일을 직접 읽는 작은 도구: WAV 길이, PCM→WAV, MP4 박스 검사.

export type WavInfo = { sampleRate: number; channels: number; bitsPerSample: number; seconds: number };

export function readWav(buf: Buffer): WavInfo {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('WAV 파일이 아닙니다');
  let offset = 12;
  let fmt: Omit<WavInfo, 'seconds'> & { byteRate: number } | undefined;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    let size = buf.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      fmt = {
        channels: buf.readUInt16LE(offset + 10),
        sampleRate: buf.readUInt32LE(offset + 12),
        byteRate: buf.readUInt32LE(offset + 16),
        bitsPerSample: buf.readUInt16LE(offset + 22),
      };
    }
    if (id === 'data') {
      if (!fmt) throw new Error('WAV 에 fmt 청크가 없습니다');
      // 스트리밍으로 만든 WAV 는 크기가 0 이나 0xFFFFFFFF 로 적혀 있기도 하다
      if (size === 0 || size === 0xffffffff || offset + 8 + size > buf.length) size = buf.length - offset - 8;
      const { byteRate, ...rest } = fmt;
      return { ...rest, seconds: size / byteRate };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error('WAV 에 data 청크가 없습니다');
}

/** 16bit WAV 의 소리 표본. 여러 채널이면 첫 채널만 쓴다. */
export function wavSamples(buf: Buffer): { samples: Int16Array; sampleRate: number } {
  const { sampleRate, channels, bitsPerSample, seconds } = readWav(buf);
  if (bitsPerSample !== 16) throw new Error(`16bit WAV 만 읽을 수 있습니다 (${bitsPerSample}bit)`);
  const count = Math.round(seconds * sampleRate);
  const start = buf.indexOf('data', 12, 'ascii') + 8;
  const samples = new Int16Array(count);
  for (let i = 0; i < count; i += 1) samples[i] = buf.readInt16LE(start + i * channels * 2);
  return { samples, sampleRate };
}

/** 헤더 없는 16bit PCM 에 WAV 헤더를 붙인다. */
export function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export type Mp4Info = { topLevel: string[]; moovBeforeMdat: boolean; hasEditList: boolean };

const CONTAINERS = new Set(['moov', 'trak', 'edts', 'mdia', 'minf', 'stbl']);

function boxes(buf: Buffer, start: number, end: number, visit: (type: string, from: number, to: number) => void): void {
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    let header = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header) throw new Error(`MP4 박스 크기가 잘못됐습니다: ${type}`);
    visit(type, offset + header, Math.min(offset + size, end));
    offset += size;
  }
}

/** 인스타그램 규격 확인용: moov 가 mdat 앞에 있는지, edit list(elst)가 있는지 */
export function inspectMp4(buf: Buffer): Mp4Info {
  const topLevel: string[] = [];
  let hasEditList = false;
  const walk = (from: number, to: number) =>
    boxes(buf, from, to, (type, a, b) => {
      if (type === 'elst') hasEditList = true;
      if (CONTAINERS.has(type)) walk(a, b);
    });
  boxes(buf, 0, buf.length, (type, a, b) => {
    topLevel.push(type);
    if (CONTAINERS.has(type)) walk(a, b);
  });
  const moov = topLevel.indexOf('moov');
  const mdat = topLevel.indexOf('mdat');
  return { topLevel, moovBeforeMdat: moov !== -1 && mdat !== -1 && moov < mdat, hasEditList };
}
