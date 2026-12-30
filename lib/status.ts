import type {HomeworkItem} from './homework';
import type {ResultItem} from './results';

export type StatusItem = Pick<HomeworkItem, 'id' | 'title' | 'subject' | 'due_at' | 'submitted_at' | 'graded'>
  & Pick<ResultItem, 'count' | 'correct' | 'earned' | 'total' | 'commented'>;
export type ChildStatus = {id: string; name: string; homework: StatusItem[]};

/** 주소의 자녀가 목록에 없으면 첫 자녀를 연다. 볼 수 있는 자녀는 서버 함수가 이미 골랐다. */
export const pickChild = <T extends {id: string}>(items: T[], id?: string | string[]) => items.find(c => c.id === id) ?? items[0];

export const isLate = ({submitted_at, due_at}: StatusItem) => submitted_at !== null && Date.parse(submitted_at) > Date.parse(due_at);
