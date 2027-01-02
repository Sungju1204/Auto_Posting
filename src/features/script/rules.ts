// 추천에서 밀리지 않으려고 지키는 규칙 (docs/video-guide.md). 2027-01-02 에 올리는 대본부터 본다.
import type { Scene, Script } from './schema.ts';

const HASHTAGS = 5;
const TEXT_ONLY = 3;
const FROM = '2027-01-02';

/** 캐릭터 말고도 볼 것이 있는 장면. 동전 탑은 그 자체가 그림이다 */
export function hasPicture(scene: Scene): boolean {
  return scene.type === 'coins' || [scene.art, scene.left?.art, scene.right?.art].some((art) => art !== undefined);
}

/** 어긴 규칙. 없으면 빈 배열. 날짜가 없거나 옛 규칙으로 쓴 대본은 보지 않는다 */
export function ruleProblems(script: Script): string[] {
  if (!script.date || script.date < FROM) return [];
  const problems: string[] = [];
  if (script.hashtags.length > HASHTAGS) problems.push(`해시태그가 ${script.hashtags.length}개입니다. ${HASHTAGS}개까지만 답니다`);
  const plain = script.scenes.flatMap((s, i) => (hasPicture(s) ? [] : [`장면 ${i + 1} ${s.type}`]));
  if (plain.length > TEXT_ONLY) problems.push(`글자뿐인 장면이 ${plain.length}개입니다 (${plain.join(', ')}). 그림을 넣어 ${TEXT_ONLY}개까지 줄입니다`);
  return problems;
}
