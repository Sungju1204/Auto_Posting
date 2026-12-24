// 색·글꼴·간격·안전 영역을 여기 한 곳에 모은다. 화면 코드에는 숫자를 직접 쓰지 않는다.
export const VIDEO = { width: 1080, height: 1920, fps: 30 } as const;

/** 인스타그램 UI 에 가리는 곳: 위 250px, 아래 400px. 중요한 글자는 이 사이에만 둔다. */
export const SAFE = {
  top: 250,
  bottom: 400,
  side: 90,
  get contentBottom() {
    return VIDEO.height - this.bottom; // 1520
  },
} as const;

// 색은 금융새내기 브랜드(BrandCover.tsx 의 THEMES·INK·GOLD)를 그대로 쓴다. 교시 번호로 테마가 정해진다.
export { DESK_Y, GOLD, INK, THEMES, themeOf } from './remotion/BrandCover.tsx';

export const FONT = {
  /** 제목·화면 글자 */
  title: 'Jua',
  /** 자막 */
  body: 'Pretendard',
  files: [
    { family: 'Jua', file: 'fonts/Jua-Regular.ttf', weight: '400' },
    { family: 'Pretendard', file: 'fonts/Pretendard-Medium.woff2', weight: '500' },
    { family: 'Pretendard', file: 'fonts/Pretendard-Bold.woff2', weight: '700' },
    { family: 'Pretendard', file: 'fonts/Pretendard-ExtraBold.woff2', weight: '800' },
    { family: 'Pretendard', file: 'fonts/Pretendard-Black.woff2', weight: '900' },
  ],
} as const;

/** 본문 캐릭터: 책상 위 왼쪽에 앉는다. 400x450 좌표계를 이 배율로 줄인다. */
export const MASCOT = { scale: 0.62, x: 56 } as const;
/** 자막 말풍선: 캐릭터 오른쪽, 책상 바로 위 */
export const BUBBLE = { left: 340, right: 60, top: 1250, bottom: 1480, bg: '#FFFFFF' } as const;

export const SIZE = {
  hook: 112,
  headline: 92,
  headlineSmall: 80,
  value: 260,
  item: 64,
  cardLabel: 48,
  cardText: 72,
  caption: 46,
  gap: 48,
  radius: 36,
} as const;

/** 장면 사이 여유 (음성이 끝나고 다음 장면까지) */
export const SCENE_TAIL_FRAMES = 9;
/** 영상 길이 범위 (초) */
export const DURATION = { min: 25, max: 40 } as const;
/** 배경음 크기 */
export const BGM_VOLUME = 0.08;
