// 승인 없이 올려도 되는 대본인지 본다. 대조 기록(verified)은 대본을 쓰지 않은 에이전트가 docs/check-guide.md 대로 남긴다.
import type { Script } from './schema.ts';

/** 퍼센트, 소수, 돈 앞의 숫자. 날짜·개수처럼 틀려도 눈에 띄는 숫자는 보지 않는다 */
const FIGURE = /\d[\d,]*(?:\.\d+)?\s*(?:%|퍼센트)|\d[\d,]*\.\d+|\d[\d,]*(?=\s*(?:원|달러|[천만억조]))/g;
const NUMBER = /\d[\d,]*(?:\.\d+)?(?:\s*(?:%|퍼센트))?/g;
/** 3.7% 와 3.7조 는 다른 숫자다. 퍼센트는 % 로 맞춘다 */
const figures = (text: string, pattern: RegExp): string[] => (text.match(pattern) ?? []).map((t) => t.replace(/\s*(?:%|퍼센트)$/, '%'));

/** 화면·대사·캡션에 나오는 글자 전부 */
function textOf(script: Script): string {
  const scenes = script.scenes.flatMap((s) => [s.narration, s.headline, s.value, s.note, ...(s.items ?? []), s.left?.text, s.right?.text, ...(s.rows ?? []).flatMap((r) => [r.value, r.change])]);
  return [...script.coverTitle, script.hook, ...scenes, script.caption].filter(Boolean).join('\n');
}

const sites = (facts: { url: string }[]): number => new Set(facts.map((f) => new URL(f.url).hostname.replace(/^(www|m|mobile)\./, ''))).size;

/** 대조가 덜 된 것을 적어 돌려준다. 비어 있으면 대조가 끝난 대본이다 */
export function unverified(script: Script): string[] {
  const facts = script.verified ?? [];
  if (!facts.length) return ['대조 기록(verified)이 없습니다'];
  const left: string[] = [];
  for (const row of script.scenes.flatMap((s) => s.rows ?? [])) {
    const same = facts.filter((f) => f.fact.includes(row.value) && f.fact.includes(row.change));
    if (sites(same) < 2) left.push(`${row.name} ${row.value} (${row.change}) 는 서로 다른 매체 두 곳이 필요합니다`);
  }
  // 증시 코너의 compare 는 사고판 금액이고 매체마다 다르다. 지수처럼 두 곳에서 본다
  for (const side of script.series ? script.scenes.flatMap((s) => [s.left, s.right]) : []) {
    const amount = figures(side?.text ?? '', FIGURE);
    const same = facts.filter((f) => amount.every((n) => figures(f.fact, NUMBER).includes(n)));
    if (amount.length && sites(same) < 2) left.push(`${side?.label} ${side?.text} 는 서로 다른 매체 두 곳이 필요합니다`);
  }
  if (sites(facts) < 2) left.push('서로 다른 사이트 두 곳 이상에서 확인해야 합니다');
  const seen = new Set(facts.flatMap((f) => figures(f.fact, NUMBER)));
  const missing = [...new Set(figures(textOf(script), FIGURE))].filter((n) => !seen.has(n));
  if (missing.length) left.push(`대조 기록에 없는 숫자: ${missing.join(' / ')}`);
  return left;
}
