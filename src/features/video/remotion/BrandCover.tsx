// 금융새내기 표지. 영상 맨 끝에 두고 프로필 표지로 쓴다. 첫 장면(Opening.tsx)도 이름표·책·책상을 여기와 같은 자리에 둔다.
// Jua 글꼴은 Root.tsx 가 public/fonts/Jua-Regular.ttf 를 delayRender 로 불러온다 (첫 프레임에 글꼴이 빠지지 않게).
// 예시: <BrandCover lesson={1} title={["금리가", "뭔데?"]} mood="curious" />
import React from "react";
import {AbsoluteFill} from "remotion";
import type {Series} from "../../script/schema.ts";

export type Mood = "smile" | "curious" | "compare" | "worry";

export const INK = "#412402";
export const GOLD = {rim: "#F2AE1C", ridge: "#CF8C0E", face: "#FFD75E", blush: "#F9AE6E"};
export const DESK_Y = 1500; // 이 아래는 인스타그램 캡션과 버튼이 덮는다. 글자를 두지 않는다.

type Leaves = {left: string; right: string; stem: string; vein: string};
export type Theme = {
  bg: string;
  grid?: string;
  title: string;
  tab: [string, string]; // [배경, 글자]
  books: [string, string, string, string]; // [위 책, 위 글자, 아래 책, 아래 글자]
  leaves: Leaves;
  /** 책상 뒤로 뜨고 지는 해: [해 색, 둘레 색, 가운데 x] */
  sun?: [string, string, number];
};

// 교시 번호 순서대로 돌려 쓴다: 칠판, 공책, 연두
export const THEMES: Theme[] = [
  {
    bg: "#27500A",
    title: "#F6FAEE",
    tab: ["#FFD75E", INK],
    books: ["#F6FAEE", "#27500A", "#97C459", "#173404"],
    leaves: {left: "#97C459", right: "#C0DD97", stem: "#97C459", vein: "#3B6D11"},
  },
  {
    bg: "#EAF3DE",
    grid: "#D9E9C6",
    title: "#27500A",
    tab: ["#3B6D11", "#F6FAEE"],
    books: ["#FFFFFF", "#27500A", "#3B6D11", "#F6FAEE"],
    leaves: {left: "#4F8317", right: "#7FB23F", stem: "#3B6D11", vein: "#EAF3DE"},
  },
  {
    bg: "#C0DD97",
    title: "#173404",
    tab: ["#173404", "#EAF3DE"],
    books: ["#F6FAEE", "#27500A", "#3B6D11", "#F6FAEE"],
    leaves: {left: "#3B6D11", right: "#558A1C", stem: "#27500A", vein: "#C0DD97"},
  },
];

const SPROUT: Leaves = {left: "#4F8317", right: "#7FB23F", stem: "#3B6D11", vein: "#EAF3DE"};

// 주말(총정리·시간표)은 느긋한 보라
const WEEKEND: Theme = {
  bg: "#DCD5F2",
  title: "#2D2254",
  tab: ["#2D2254", "#F3EFFF"],
  books: ["#FFFFFF", "#2D2254", "#6A56B5", "#F6F3FF"],
  leaves: SPROUT,
};

// 조례(미국장)는 해 뜨는 아침, 종례(국장)는 해 지는 저녁
export const SERIES_THEMES: Record<Series, Theme> = {
  week: WEEKEND,
  plan: WEEKEND,
  morning: {
    bg: "#CBE6F1",
    title: "#12384A",
    tab: ["#12384A", "#EAF6FB"],
    books: ["#FFFFFF", "#12384A", "#2F7F9E", "#F2FAFD"],
    leaves: SPROUT,
    sun: ["#FFD978", "#FFEDB8", 250],
  },
  closing: {
    bg: "#F9CFA8",
    title: "#4A1F0B",
    tab: ["#4A1F0B", "#FFF0E0"],
    books: ["#FFF9F2", "#4A1F0B", "#B5532A", "#FFF3E8"],
    leaves: SPROUT,
    sun: ["#F28C55", "#F7B184", 830],
  },
};

/** 책상 뒤의 해. 글자 영역(1200 위)까지 올라오지 않는다 */
export const Sun: React.FC<{t: Theme}> = ({t}) =>
  t.sun ? (
    <g>
      <circle cx={t.sun[2]} cy={DESK_Y + 40} r={330} fill={t.sun[1]} />
      <circle cx={t.sun[2]} cy={DESK_Y + 40} r={236} fill={t.sun[0]} />
    </g>
  ) : null;

const EYE_SHIFT: Record<Mood, [number, number]> = {
  smile: [0, 0],
  curious: [7, -8],
  compare: [-11, 2],
  worry: [0, 3],
};

// 살아 있는 캐릭터. look: 눈동자 이동, blink: 0=뜬 눈 1=감은 눈, talk: 입 벌림 0~1, sway: 잎 흔들림 각도. 비우면 원본과 같다.
export type Live = {look?: [number, number]; blink?: number; talk?: number; sway?: number};

// 옷차림: sleepy=눈꺼풀이 반쯤 내려온 아침 얼굴, bag=책가방
export type Outfit = "sleepy" | "bag";

const Face: React.FC<{mood: Mood; sleepy?: boolean} & Omit<Live, "sway">> = ({mood, sleepy, look = [0, 0], blink = 0, talk = 0}) => {
  const talking = talk > 0.12;
  const [dx, dy] = [EYE_SHIFT[mood][0] + look[0], EYE_SHIFT[mood][1] + look[1]];
  const open = 1 - 0.85 * blink;
  const line = {fill: "none", stroke: INK, strokeLinecap: "round", strokeLinejoin: "round"} as const;
  return (
    <g>
      <ellipse cx={108} cy={328} rx={21} ry={13} fill={GOLD.blush} />
      <ellipse cx={292} cy={328} rx={21} ry={13} fill={GOLD.blush} />
      {[142, 258].map((x) => (
        <g key={x}>
          <ellipse cx={x + dx} cy={290 + dy} rx={16} ry={21 * open} fill={INK} />
          {open > 0.5 && !sleepy && <circle cx={x + dx + 5} cy={281 + dy} r={6} fill="#fff" />}
          {sleepy && (
            <>
              <rect x={x + dx - 24} y={262 + dy} width={48} height={28} fill={GOLD.face} />
              <path d={`M${x + dx - 23} ${290 + dy}H${x + dx + 23}`} {...line} strokeWidth={10} />
            </>
          )}
        </g>
      ))}
      {mood === "curious" && <path d="M240 243q20-15 40-4" {...line} strokeWidth={10} />}
      {mood === "worry" && <path d="M116 262l34-16M284 262l-34-16" {...line} strokeWidth={10} />}
      {!talking && mood === "smile" && <path d="M172 322q28 34 56 0" {...line} strokeWidth={12} />}
      {!talking && mood === "curious" && <ellipse cx={203} cy={336} rx={13} ry={15} fill={INK} />}
      {!talking && mood === "compare" && <path d="M176 334q12-14 24 0t24 0" {...line} strokeWidth={11} />}
      {!talking && mood === "worry" && <path d="M176 344q24-24 48 0" {...line} strokeWidth={12} />}
      {talking && mood === "smile" && (
        <>
          <path d={`M168 321Q200 ${334 + talk * 62} 232 321Q200 317 168 321Z`} fill={INK} stroke={INK} strokeWidth={8} strokeLinejoin="round" />
          {talk > 0.45 && <ellipse cx={200} cy={325 + talk * 23} rx={13} ry={talk * 8} fill="#E8755A" />}
        </>
      )}
      {talking && mood !== "smile" && (
        <>
          <ellipse cx={201} cy={338} rx={15 + talk * 4} ry={7 + talk * 15} fill={INK} />
          {talk > 0.5 && <ellipse cx={201} cy={340 + talk * 8} rx={9} ry={talk * 6} fill="#E8755A" />}
        </>
      )}
    </g>
  );
};

// 400x450 좌표계의 새싹 동전. 본문 장면에서도 <svg> 안에 넣어 쓸 수 있다.
export const Mascot: React.FC<{mood?: Mood; leaves?: Leaves; outfit?: Outfit} & Live> = ({
  mood = "smile",
  outfit,
  leaves = THEMES[0].leaves,
  sway = 0,
  look,
  blink,
  talk,
}) => (
  <g strokeLinecap="round" strokeLinejoin="round">
    <path d="M200 146V108" stroke={leaves.stem} strokeWidth={16} />
    <g transform={sway ? `rotate(${sway} 200 116)` : undefined}>
      <path d="M200 116C188 62 142 34 84 44C90 98 140 130 200 116Z" fill={leaves.left} />
      <path d="M200 116C202 56 252 20 318 26C318 86 264 128 200 116Z" fill={leaves.right} />
      <path d="M114 63Q156 74 184 104M288 47Q242 64 215 102" fill="none" stroke={leaves.vein} strokeWidth={6} opacity={0.55} />
    </g>
    {outfit === "bag" && (
      <g>
        <path d="M150 150Q200 104 250 150" fill="none" stroke="#8A3A1C" strokeWidth={16} />
        <rect x={22} y={168} width={356} height={250} rx={70} fill="#C4562B" />
        <rect x={22} y={296} width={356} height={16} fill="#8A3A1C" opacity={0.45} />
      </g>
    )}
    <circle cx={200} cy={288} r={154} fill={GOLD.rim} />
    <circle cx={200} cy={288} r={142} fill="none" stroke={GOLD.ridge} strokeWidth={12} strokeDasharray="6 12.59" strokeLinecap="butt" />
    <circle cx={200} cy={288} r={126} fill={GOLD.face} />
    <path d="M170 194L184 230L200 200L216 230L230 194M160 211H240" fill="none" stroke={GOLD.ridge} strokeWidth={10} />
    {outfit === "bag" && <path d="M88 186Q62 262 84 372M312 186Q338 262 316 372" fill="none" stroke="#C4562B" strokeWidth={26} />}
    <Face mood={mood} sleepy={outfit === "sleepy"} look={look} blink={blink} talk={talk} />
  </g>
);

// Jua 글자 폭(글자 크기 1 기준). 폰트를 재지 않고도 제목 크기를 정할 수 있다.
const widthOf = (text: string) =>
  [...text].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 0.85 : /[A-Z%]/.test(ch) ? 0.72 : ch === " " ? 0.3 : 0.6), 0);

export const titleSize = (title: string[]) =>
  Math.floor(Math.min(224, 912 / Math.max(...title.map(widthOf)), 500 / title.length / 1.12));

export const themeOf = (lesson: number): Theme => THEMES[(Math.max(1, lesson) - 1) % THEMES.length]!;

/** 이름표에는 처음 보는 사람도 바로 아는 말을 쓴다. 조례·종례의 날짜와 코너 이름은 책에 적는다. label 은 "3교시" 나 "12/28 종례" */
export const coverText = (lesson: number, label?: string, series?: Series): {tab: string; books: [string, string]} => {
  if (!series) return {tab: label ?? `${lesson}교시`, books: ["금융", "새내기"]};
  const [day = "", corner = ""] = (label ?? "").split(" ");
  return {tab: {morning: "밤사이 미국 증시", closing: "오늘의 한국 증시", week: "이번 주 증시 정리", plan: "다음 주 경제 일정"}[series], books: [day, corner]};
};

/** 조례는 졸린 얼굴, 종례는 책가방 */
export const coverOutfit = (series?: Series): Outfit | undefined => (series === "morning" ? "sleepy" : series === "closing" ? "bag" : undefined);

/** 책상 위에 쌓은 책 두 권. 코너 이름을 적는다 */
export const Books: React.FC<{words: [string, string]; colors: Theme["books"]}> = ({words: [topWord, lowWord], colors: [topBook, topInk, lowBook, lowInk]}) => (
  <g fontSize={60} fontFamily="Jua" textAnchor="middle">
    <rect x={100} y={DESK_Y - 92} width={330} height={92} rx={12} fill={lowBook} />
    <text x={265} y={DESK_Y - 25} fill={lowInk}>{lowWord}</text>
    <rect x={128} y={DESK_Y - 180} width={280} height={88} rx={12} fill={topBook} />
    <text x={268} y={DESK_Y - 115} fill={topInk}>{topWord}</text>
  </g>
);

/** series 가 있으면 조례·종례 색을 쓴다 */
export const BrandCover: React.FC<{lesson: number; title: string[]; mood?: Mood; live?: Live; label?: string; series?: Series}> = ({lesson, title, mood = "smile", live, label, series}) => {
  const t = series ? SERIES_THEMES[series] : themeOf(lesson);
  const {tab, books} = coverText(lesson, label, series);
  const s = 1.36;
  const x = 738 - 200 * s;
  const y = DESK_Y - 404 * s;
  return (
    <AbsoluteFill style={{backgroundColor: t.bg, fontFamily: "Jua"}}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{position: "absolute"}}>
        {t.grid &&
          Array.from({length: 18}, (_, i) => 60 + i * 80).map((p) => (
            <path key={p} d={`M${p} 0V${DESK_Y}M0 ${p}H1080`} stroke={t.grid} strokeWidth={3} />
          ))}
        <Sun t={t} />
        <g transform={`translate(${x} ${y}) scale(${s})`}>
          <Mascot mood={mood} leaves={t.leaves} outfit={coverOutfit(series)} {...live} />
        </g>
        <rect y={DESK_Y} width={1080} height={1920 - DESK_Y} fill="#8A5210" />
        <rect y={DESK_Y} width={1080} height={30} fill="#C27C1A" />
        <Books words={books} colors={t.books} />
        {[x + 74 * s, x + 326 * s].map((cx) => (
          <ellipse key={cx} cx={cx} cy={DESK_Y + 2} rx={38} ry={27} fill={GOLD.rim} />
        ))}
      </svg>
      <div
        style={{
          position: "absolute", left: 84, top: 300, padding: "28px 44px 22px", borderRadius: 26,
          fontSize: 104, lineHeight: 1, backgroundColor: t.tab[0], color: t.tab[1],
        }}
      >
        {tab}
      </div>
      <div
        style={{
          position: "absolute", left: 84, top: 480, color: t.title, fontSize: titleSize(title),
          lineHeight: 1.12, letterSpacing: "-0.01em", whiteSpace: "nowrap",
        }}
      >
        {title.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
