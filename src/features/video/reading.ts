// 숫자와 영어 약자를 소리 나는 대로 한글로 바꾼다. 목소리 모델에만 넘기고 자막은 대본 그대로 둔다.
const DIGITS = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const PLACES = ['', '십', '백', '천'];
const GROUPS = ['', '만', '억', '조'];

/** 1400 → 천사백, 1634000 → 백육십삼만사천 */
function sino(digits: string): string {
  const groups = digits.replace(/^0+(?=\d)/, '').match(/\d{1,4}(?=(?:\d{4})*$)/g) ?? [];
  let out = '';
  groups.forEach((group, g) => {
    const unit = GROUPS[groups.length - 1 - g] ?? '';
    let part = '';
    [...group].forEach((d, i) => {
      const place = PLACES[group.length - 1 - i]!;
      if (d !== '0') part += (d === '1' && place ? '' : DIGITS[Number(d)]!) + place;
    });
    if (part === '일' && unit === '만') part = ''; // 10000 → 만
    if (Number(group) > 0) out += part + unit;
  });
  return out || '영';
}

const ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
/** 15 → 열다섯, 20 → 스무 */
const native = (n: number) => (n === 20 ? '스무' : TENS[Math.floor(n / 10)]! + ONES[n % 10]!);
/** 고유어 수로 세는 말. "3개월" 의 개월은 아니다 */
const COUNTED = /^(시간|시(?![가-힣])|명|개(?!월)|가지|번|살|달|배|마리|잔|권|장|편|군데|곳)/;

const LETTERS: Record<string, string> = {
  A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치', I: '아이', J: '제이', K: '케이', L: '엘', M: '엠',
  N: '엔', O: '오', P: '피', Q: '큐', R: '알', S: '에스', T: '티', U: '유', V: '브이', W: '더블유', X: '엑스', Y: '와이', Z: '제트',
};

/** 숫자에 바로 붙여 읽는 조사 */
const PARTICLE = /^(에서|에|은|는|이(?![가-힣])|이에요|이고|가(?![가-힣])|을|를|로|으로|도|과|와|보다|까지|부터|예요)/;

/** "ETF 3.3% 올라 1,400원" → "이티에프 삼 점 삼 퍼센트 올라 천사백 원" */
export function toReading(text: string): string {
  return text
    .replace(/(\d)\s*~\s*(\d)/g, '$1에서 $2')
    .replace(/([A-Z])&([A-Z])/g, '$1앤$2')
    .replace(/([A-Z])(\d)/g, '$1 $2')
    .replace(/(\d[\d,]*)(?:\.(\d+))?\s*(%p|%)?/g, (_all, whole: string, decimals: string | undefined, percent: string | undefined, at: number, all: string) => {
      const digits = whole.replaceAll(',', '');
      const trailing = whole.endsWith(',') ? ',' : '';
      const after = all.slice(at + _all.length);
      const n = Number(digits);
      const unit = percent === '%p' ? ' 퍼센트포인트' : percent ? ' 퍼센트' : '';
      if (decimals) return `${sino(digits)} 점 ${[...decimals].map((d) => DIGITS[Number(d)]).join('')}${unit || (/^\s|^$/.test(after) || PARTICLE.test(after) ? '' : ' ')}`;
      if (!percent && !trailing) {
        if (n >= 1 && n < 100 && COUNTED.test(after.trimStart()) && !(n > 12 && /^시(?![가-힣])/.test(after.trimStart()))) return `${native(n)} `;
        if (n === 1 && /^[만천백]/.test(after)) return ''; // 1만 → 만, 1천 → 천
        if (n === 6 && after.startsWith('월')) return '유';
        if (n === 10 && after.startsWith('월')) return '시';
      }
      const glued = trailing || /^(\s|$|[만천백억조월.,?!])/.test(after) || PARTICLE.test(after) ? '' : ' ';
      return sino(digits) + unit + trailing + glued;
    })
    .replace(/[A-Z]+/g, (word) => [...word].map((ch) => LETTERS[ch]).join(''))
    .replace(/ {2,}/g, ' ');
}
