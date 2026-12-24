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

export const COLOR = {
  bg: '#0B1E4B',
  bgAccent: '#142C66',
  text: '#FFFFFF',
  sub: '#B9C6E8',
  accent: '#FFD43B',
  card: '#1C3778',
  captionBg: 'rgba(0, 0, 0, 0.55)',
} as const;

export const FONT = {
  family: 'Pretendard',
  files: [
    { file: 'fonts/Pretendard-Medium.woff2', weight: '500' },
    { file: 'fonts/Pretendard-Bold.woff2', weight: '700' },
    { file: 'fonts/Pretendard-ExtraBold.woff2', weight: '800' },
    { file: 'fonts/Pretendard-Black.woff2', weight: '900' },
  ],
} as const;

export const SIZE = {
  hook: 112,
  headline: 92,
  headlineSmall: 64,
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
