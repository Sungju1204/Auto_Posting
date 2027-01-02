// 직접 쓴 대본: 올라온 파일이 모두 바로 렌더할 수 있는 상태인지 확인한다.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GeneratedBodySchema, parseHandScript, parseScript } from '../src/features/script/schema.ts';
import { loadScripts, selectScripts, summaryMarkdown } from '../src/features/publish/produce.ts';
import { composeCaption, ensureScript, ruleProblems, unverified } from '../src/features/script/index.ts';
import { SERIES_FILE } from '../src/features/script/schema.ts';
import { assertArt } from '../src/features/video/art.ts';
import { resolveTarget } from '../src/features/video/make.ts';
import { scenesOf } from '../src/features/video/remotion/props.ts';
import { spoken } from '../src/features/video/timing.ts';
import { givenVoices, VOICE_DIR } from '../src/features/video/tts.ts';

const DIR = path.join(process.cwd(), 'content', 'scripts');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (file: string) => parseHandScript(file.replace(/\.json$/, ''), JSON.parse(readFileSync(path.join(DIR, file), 'utf8')));

describe.each(files)('content/scripts/%s', (file) => {
  const script = load(file);

  it('그림이 모두 있고, 확인할 사실이 남아 있지 않다', () => {
    expect(() => assertArt(script)).not.toThrow();
    expect(script.checks).toEqual([]);
    expect(() => composeCaption(script)).not.toThrow();
  });

  it('해시태그와 그림 규칙을 지킨다', () => {
    expect(ruleProblems(script)).toEqual([]);
  });

  // 1초에 6.2자쯤 읽는다. 수업은 35~52초, 조례·종례는 42~58초
  it('대사 합이 수업 220~320자, 조례·종례·주말 코너 260~360자다', () => {
    const total = spoken([script.hook, ...script.scenes.map((s) => s.narration)].join('')).length;
    const [min, max] = script.series ? [260, 360] : [220, 320];
    expect(total).toBeGreaterThanOrEqual(min!);
    expect(total).toBeLessThanOrEqual(max!);
  });

  it('대조 기록이 있으면 대본의 숫자가 모두 들어 있다', () => {
    if (script.verified) expect(unverified(script)).toEqual([]);
  });

  it('파일 이름이 종류와 날짜에 맞다', () => {
    // 해가 바뀌어도 이름이 겹치지 않게 연도를 넣는다. 처음 두 편(12/24)만 MMDD 다
    const day = (script.day ?? script.date)?.slice(2).replaceAll('-', '');
    if (script.series) {
      const planned = `${SERIES_FILE[script.series]}-${day === '261224' ? '1224' : day}`;
      // 잘못 올라간 영상을 지우고 다시 올릴 때만 원래 이름 뒤에 b 를 붙인다
      expect(files.includes(`${planned}.json`) ? [planned, `${planned}b`] : [planned]).toContain(script.id);
    } else expect(script.id).toMatch(/^ep\d{2,}$/);
    expect(script.date).toBeDefined();
    expect(script.sources?.length ?? 0).toBeGreaterThanOrEqual(script.series ? 3 : 1);
  });
});

describe('직접 넣은 음성', () => {
  const inTemp = (run: (dir: string) => void) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'voice-'));
    try {
      run(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it.each(files.filter((f) => existsSync(path.join(VOICE_DIR, f.replace(/\.json$/, '')))))('%s 의 모든 대사에 음성이 있다', (file) => {
    const script = load(file);
    const texts = scenesOf(script).map((s) => spoken(s.narration));
    inTemp((dir) => expect(givenVoices(script.id, texts, dir)?.every((v) => v.seconds > 1)).toBe(true));
  });

  it('폴더가 없으면 Gemini 를 쓰고, 대사와 맞는 음성이 없으면 멈춘다', () => {
    inTemp((dir) => {
      expect(givenVoices('ep98', ['안녕'], dir, dir)).toBeUndefined();
      mkdirSync(path.join(dir, 'ep98'));
      expect(() => givenVoices('ep98', ['안녕'], dir, dir)).toThrow(/대본과 맞지 않습니다/);
    });
  });
});

describe('직접 쓴 대본 연결', () => {
  const ep02 = load('ep02.json');

  it('make 가 id 를 알아보고 Gemini 없이 그 대본을 쓴다', async () => {
    const target = resolveTarget('ep02');
    expect(target).toEqual({ id: 'ep02', concept: ep02.concept });
    const dir = mkdtempSync(path.join(os.tmpdir(), 'planned-'));
    try {
      expect(await ensureScript(target.id, target.concept, dir)).toEqual(ep02);
      expect(parseScript(JSON.parse(readFileSync(path.join(dir, 'script.json'), 'utf8')))).toEqual(ep02);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('produce 가 게시할 날에 맞춰 2교시로 고른다', () => {
    const first = { id: 'reel-fe04fbc2', lesson: 1, date: '2026-12-24', videoUrl: 'u', caption: 'c', status: 'posted' as const };
    const made = selectScripts(loadScripts(), [first], '2026-12-25', ['ep02']).make;
    expect(made.map((m) => [m.script.id, m.date, m.lesson])).toEqual([['ep02', '2026-12-25', 2]]);
  });

  it('하루 늦게 올리는 종례는 승인 화면에 장이 열린 날을 적는다', () => {
    const script = load('close-1224.json');
    const made = { id: script.id, lesson: 0, series: script.series, date: script.date!, videoUrl: 'u', script };
    expect(summaryMarkdown([made], { make: [], past: [], queued: [], undated: [] })).toMatch(/^## 12\/24 종례 · 2026-12-25/m);
  });

  it('없는 회차는 콘셉트로 오해하지 않고 멈춘다', () => {
    expect(() => resolveTarget('ep99')).toThrow(/git pull/);
  });

  it('없는 그림이면 렌더 전에 멈춘다', () => {
    const scenes = ep02.scenes.map((s) => (s.art ? { ...s, art: 'no-such-art' } : s));
    expect(() => assertArt({ ...ep02, scenes })).toThrow(/no-such-art/);
  });

  it('그림을 쓸 수 없는 장면에 art 를 넣으면 에러', () => {
    const scenes = ep02.scenes.map((s) => (s.type === 'coins' ? { ...s, art: 'bundle' } : s));
    expect(() => parseScript({ ...ep02, scenes })).toThrow(/art/);
  });

  it('Gemini 스키마에는 coins 장면이 없다', () => {
    const { id: _id, concept: _concept, ...body } = ep02;
    expect(GeneratedBodySchema.safeParse(body).success).toBe(false);
  });
});
