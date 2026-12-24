// 공개 레포라 Actions 로그도 공개된다. 에러 메시지에 키가 섞여도 가려지는지 확인한다.
import { describe, expect, it } from 'vitest';
import { redact } from '../src/lib/core.ts';

const fakeIg = ['IG', 'AA', 'x'.repeat(30)].join('');
const fakeGemini = ['AQ', '.', 'y'.repeat(40)].join('');
const fakeCloudinary = ['cloud', 'inary://', '123456', ':', 'secretValue', '@demo'].join('');

describe('redact', () => {
  it('세 종류 키와 access_token 파라미터를 가린다', () => {
    const text = `token=${fakeIg} key=${fakeGemini} url=${fakeCloudinary} q?access_token=abc&x=1`;
    const out = redact(text);
    expect(out).not.toContain(fakeIg);
    expect(out).not.toContain(fakeGemini);
    expect(out).not.toContain('secretValue');
    expect(out).not.toContain('access_token=abc');
  });

  it('.env 에 있는 실제 값과 똑같은 문자열도 가린다', () => {
    process.env.IG_ACCESS_TOKEN = 'plain-token-value-123';
    expect(redact('error: plain-token-value-123 invalid')).toBe('error: <IG_ACCESS_TOKEN> invalid');
    delete process.env.IG_ACCESS_TOKEN;
  });
});

describe('Unified Login 토큰', () => {
  it('EAA 토큰을 가린다', () => {
    const fakeMeta = ['EA', 'AV', 'z'.repeat(60)].join('');
    expect(redact(`t=${fakeMeta}`)).not.toContain(fakeMeta);
  });
});
