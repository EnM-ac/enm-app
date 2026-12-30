import {takesAnswers, type HomeworkTask} from './homework';

/** 화면 종류: 초등 저학년, 초등 고학년, 중학생, 고등학생. 화면의 data-stage와 같은 이름이다. */
export type Stage = 'lower' | 'upper' | 'middle' | 'high';
/** 서버 함수 family_grades의 한 줄. 학년은 "중2", "초등 3학년"처럼 자유롭게 적힌 글자다. */
export type Grade = {id: string; grade: string | null};

/** 학년 글자를 화면 종류로 바꾼다. "초등 고학년"에도 '고'가 있어 초등을 먼저 본다. 읽을 수 없으면 중학생 화면이다. */
export function stageOf(grade: unknown): Stage {
  const text = typeof grade === 'string' ? grade.normalize('NFC') : '';
  if (text.includes('초')) {
    const year = Number(text.match(/\d+/)?.[0] ?? 1);
    return year >= 1 && year <= 3 ? 'lower' : year >= 4 && year <= 6 ? 'upper' : 'middle';
  }
  return text.includes('고') ? 'high' : 'middle';
}

export const isYoung = (stage: Stage) => stage === 'lower' || stage === 'upper';

/** 한 문제씩 푸는 화면을 쓰는 숙제. 채점됐거나 닫힌 숙제, 사진 숙제는 원래 화면을 쓴다. */
export const solves = (stage: Stage, item: HomeworkTask) =>
  isYoung(stage) && takesAnswers(item.kind) && !item.graded && item.open && item.items.length > 0;
