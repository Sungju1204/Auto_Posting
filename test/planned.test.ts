// 직접 쓴 대본: 올라온 파일이 모두 바로 렌더할 수 있는 상태인지 확인한다.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GeneratedBodySchema, parseHandScript, parseScript } from '../src/features/script/schema.ts';
import { loadScripts, selectScripts } from '../src/features/publish/produce.ts';
import { composeCaption, ensureScript } from '../src/features/script/index.ts';
import { assertArt } from '../src/features/video/art.ts';
import { resolveTarget } from '../src/features/video/make.ts';
import { spoken } from '../src/features/video/timing.ts';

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

  it('대사 합이 220~320자다 (35~50초)', () => {
    const total = spoken([script.hook, ...script.scenes.map((s) => s.narration)].join('')).length;
    expect(total).toBeGreaterThanOrEqual(220);
    expect(total).toBeLessThanOrEqual(320);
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
    const made = selectScripts(loadScripts(), [first], '2026-12-25').make;
    expect(made.map((m) => [m.script.id, m.date, m.lesson])[0]).toEqual(['ep02', '2026-12-25', 2]);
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
