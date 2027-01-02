// 색·글꼴·간격·안전 영역을 여기 한 곳에 모은다. 화면 코드에는 숫자를 직접 쓰지 않는다.
export const VIDEO = { width: 1080, height: 1920, fps: 30 } as const;

/**
 * 인스타그램 UI 에 가리는 곳: 위 250px, 아래 400px. 중요한 글자는 이 사이에만 둔다.
 * 긴 휴대폰에서는 릴스가 화면을 채우느라 양옆도 잘린다 (아이폰 16 프로에서 한쪽에 52px, 2026-12-29 캡처로 잼). side 안쪽만 쓴다.
 */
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
export const MASCOT = { scale: 0.62, x: 72 } as const;
/**
 * 단어 자막 말풍선: 캐릭터 오른쪽, 책상 바로 위 한 줄. limit 은 한 줄에 들어갈 글자 폭(글자 크기 1 기준).
 * 가장 긴 줄도 x 960 을 넘지 않는다. 화면 오른쪽 아래 120px 은 좋아요·댓글 버튼 자리다.
 */
export const BUBBLE = { left: 346, bottom: 1474, size: 68, limit: 8.6, bg: '#FFFFFF' } as const;
/** 여는 화면에서 훅 대사가 나오는 말풍선: 큰 캐릭터 왼쪽, 책 위. 두 줄까지 */
export const COVER_BUBBLE = { right: 566, bottom: 1300, size: 58, limit: 6.75, rows: 2 } as const;
/** 여는 화면: 이름표(tab 높이)와 표지 제목을 채우는 자리(top~bottom), 가장 큰 글자, 줄이 박히는 간격(프레임) */
export const OPENING = { top: 258, bottom: 1064, tab: 108, width: 880, maxSize: 330, lineHeight: 1, beat: 5 } as const;
/** 지금 말하는 단어 색, 강조 단어에 긋는 형광펜 */
export const CAPTION = { now: '#3B6D11', marker: '#FFD75E' } as const;
/** 화면에서 한 곳을 짚을 때 치는 동그라미·밑줄 */
export const RED_PEN = '#E4572E';
/** 시세판의 등락 색 (우리나라 방식: 오름 빨강, 내림 파랑) */
export const CHANGE_COLOR = { up: '#D93A2B', down: '#1F62C9', flat: '#6B6B6B' } as const;

export const SIZE = {
  hook: 112,
  headline: 92,
  headlineSmall: 80,
  value: 260,
  item: 64,
  cardLabel: 48,
  cardText: 72,
  /** 그림 없는 비교 카드의 글자 */
  cardTextOnly: 128,
  /** 그림 높이: 큰 글자 장면, 비교 카드 */
  art: 580,
  cardArt: 210,
  /** 흐름·목록 위에 놓는 그림의 가장 큰 높이 */
  topArt: 320,
  coinValue: 170,
  recap: 68,
  note: 36,
  gap: 48,
  /** 그림이 함께 나오는 흐름·목록의 간격 */
  gapTight: 34,
  radius: 36,
} as const;

/** 장면이 바뀌고 말을 시작하기까지. 여는 화면은 거의 바로 시작한다. 음성 앞뒤의 무음은 잘라 내므로 이 값이 곧 호흡이다 */
export const LEAD_FRAMES = { cover: 2, first: 9, scene: 9 } as const;
/** 말이 끝나고 다음 장면까지. 여는 화면 뒤에서 많이 나가므로 바로 넘긴다 */
export const SCENE_TAIL_FRAMES = 11;
export const COVER_TAIL_FRAMES = 3;
/** 말이 끝난 뒤 더 보여 줄 시간(초). 숫자와 필기는 읽을 틈이 필요하다. 대본의 hold 가 있으면 그것을 쓴다 */
export const HOLD_SECONDS: Record<string, number> = { number: 0.6, coins: 0.8, recap: 1.6 };
/** 영상 맨 끝에 표지를 보여 주는 시간. 인스타그램 표지는 이 장면에서 뽑는다 */
export const OUTRO_FRAMES = 18;
/** 여는 화면이 왼쪽으로 넘어가는 시간, 장면 내용이 빠지는 시간 */
export const COVER_OUT_FRAMES = 9;
export const SCENE_OUT_FRAMES = 6;
/** 효과음 크기 */
export const SFX_VOLUME = { pop: 0.16, ding: 0.2, swish: 0.12 } as const;
/** 영상 길이 범위 (초) */
export const DURATION = { min: 30, max: 60 } as const;
/** 목소리 크기를 맞추는 기준 (1 = 최대). 효과음·배경음 크기는 이 목소리에 맞춘 값이다 */
export const VOICE_LEVEL = { rms: 0.17, peak: 0.86 } as const;
/** 배경음 크기, 끝에서 줄어드는 시간 */
export const BGM_VOLUME = 0.13;
export const BGM_OUT_FRAMES = 30;
