// 계약 예시를 그대로 돌려주는 목. Studio 미리보기와 테스트가 쓴다. docs/contract.md 와 같게 유지한다.
import type { Script } from './schema.ts';

export const mockScript: Script = {
  id: 'reel-mock0001',
  concept: '용돈 받으면 통장 3개로 나눠요. 생활비 70%, 저축 20%, 비상금 10%',
  coverTitle: ['통장 3개로', '쪼개 봤어요'],
  mood: 'smile',
  hook: '용돈 받자마자 3개로 쪼개요',
  scenes: [
    {
      type: 'bigText',
      narration: '저는 용돈이 들어오면 그날 바로 통장 세 개로 나눠요.',
      headline: '들어온 날 바로 나눠요',
    },
    {
      type: 'list',
      narration: '생활비 통장, 저축 통장, 비상금 통장. 이렇게 세 개예요.',
      headline: '통장 3개',
      items: ['생활비 통장', '저축 통장', '비상금 통장'],
    },
    {
      type: 'number',
      narration: '생활비에는 70퍼센트를 넣어요.',
      headline: '생활비',
      value: '70%',
    },
    {
      type: 'compare',
      narration: '나머지는 저축에 20퍼센트, 비상금에 10퍼센트예요.',
      headline: '나머지는 이렇게',
      left: { label: '저축', text: '20%' },
      right: { label: '비상금', text: '10%' },
    },
    {
      type: 'bigText',
      narration: '생활비 통장 잔액만 보면 돼서, 이번 달에 얼마 쓸 수 있는지 바로 보여요.',
      headline: '잔액 = 쓸 수 있는 돈',
    },
    {
      type: 'bigText',
      narration: '여러분은 용돈 어떻게 나눠요? 댓글로 알려 주세요.',
      headline: '여러분은 어떻게 나눠요?',
    },
  ],
  caption: '용돈 받자마자 통장 3개로 나누는 방법 💸\n생활비 70 / 저축 20 / 비상금 10\n여러분 비율도 궁금해요!',
  hashtags: ['#통장쪼개기', '#대학생재테크', '#금융기초', '#용돈관리'],
  checks: [],
};
