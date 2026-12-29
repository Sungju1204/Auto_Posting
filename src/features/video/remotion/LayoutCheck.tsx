// 글자가 상자나 화면 밖으로 나갔는지 실제 화면에서 잰다. 장면마다 내용이 다 나온 한 프레임만 본다.
// 걸리면 콘솔에 OVERFLOW 로 시작하는 줄을 남기고, render.ts 가 그것을 읽어 영상을 만들지 않은 것으로 친다.
import type React from 'react';
import { useLayoutEffect, useRef } from 'react';
import { cancelRender, continueRender, delayRender, useCurrentFrame } from 'remotion';
import { DESK_Y, VIDEO } from '../tokens.ts';

export const OVERFLOW = '[넘침]';

/** 화면 양옆에서 띄울 거리(긴 휴대폰은 52px 씩 잘린다), 본문 글자가 올라갈 수 있는 가장 위, 반올림 오차. 세로는 글꼴의 위아래 여백만큼 넉넉히 본다 */
const EDGE = 70;
const TOP = 200;
const SLACK = { x: 2, y: 14 } as const;

type Rect = { left: number; right: number; top: number; bottom: number };

function visible(el: Element, root: Element): boolean {
  if (getComputedStyle(el).visibility === 'hidden') return false;
  for (let e: Element | null = el; e && e !== root; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.05) return false;
  return true;
}

/** 배경색이나 테두리가 있는 가장 가까운 조상. 없으면 화면 */
function boxOf(el: Element, root: Element): Element {
  for (let e: Element | null = el; e && e !== root; e = e.parentElement) {
    const style = getComputedStyle(e);
    if (parseFloat(style.borderLeftWidth) > 0 || !/^(transparent|rgba\(.+, 0\))$/.test(style.backgroundColor)) return e;
  }
  return root;
}

/** 넘친 글자와 말풍선에 덮인 글자를 사람이 읽을 수 있게 적어 돌려준다. root 는 영상 화면 하나 */
export function findOverflow(root: Element): string[] {
  const screen = root.getBoundingClientRect();
  const k = screen.width / VIDEO.width; // 여러 장면을 줄여 놓은 화면(look)에서도 같은 자로 잰다
  const inside: Rect = { left: screen.left + EDGE * k, right: screen.right - EDGE * k, top: screen.top + TOP * k, bottom: screen.top + DESK_Y * k };
  const bubbles = [...root.querySelectorAll('[data-bubble]')].filter((b) => visible(b, root));
  const found: string[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    const text = node.textContent?.trim();
    if (!text || !el || el instanceof SVGElement || !visible(el, root)) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    const box = boxOf(el, root);
    const b = box.getBoundingClientRect();
    const border = parseFloat(getComputedStyle(box).borderLeftWidth) * k;
    const limit: Rect = b.width >= screen.width - 1 ? inside : { left: b.left + border, right: b.right - border, top: b.top + border, bottom: b.bottom - border };
    const x = Math.max(limit.left - r.left, r.right - limit.right) / k;
    const y = Math.max(limit.top - r.top, r.bottom - limit.bottom) / k;
    if (x > SLACK.x || y > SLACK.y) found.push(`"${text}" 이(가) ${limit === inside ? '화면' : '상자'} 밖으로 ${Math.round(Math.max(x, y))}px 나갑니다`);
    for (const bubble of bubbles) {
      if (bubble.contains(el)) continue;
      const c = bubble.getBoundingClientRect();
      const [w, h] = [Math.min(r.right, c.right) - Math.max(r.left, c.left), Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top)];
      if (w / k > SLACK.x && h / k > SLACK.y) found.push(`"${text}" 이(가) 말풍선에 덮입니다`);
    }
  }
  return found;
}

/** marks 의 프레임에서 자기 부모(영상 화면)를 잰다 */
export const LayoutCheck: React.FC<{ marks: Array<{ at: number; name: string }> }> = ({ marks }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLDivElement>(null);
  const name = marks.find((m) => m.at === frame)?.name;
  useLayoutEffect(() => {
    const root = ref.current?.parentElement;
    if (!name || !root) return;
    const handle = delayRender('글자 넘침 검사');
    document.fonts.ready
      .then(() => {
        for (const line of findOverflow(root)) console.error(`${OVERFLOW} ${name}: ${line}`);
        continueRender(handle);
      })
      .catch((err: unknown) => cancelRender(err));
  }, [name]);
  return <div ref={ref} style={{ display: 'none' }} />;
};
