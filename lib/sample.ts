import type {NoticeItem} from './notices';
import type {Area} from './access';

/** 검수용 가짜 공지. 운영 배포의 /preview는 404다. */
export function sampleNotices(area: Area): NoticeItem[] {
  const parent = area === 'parent';
  return [
    {id: '1', title: '1월 첫째 주 수업 안내', subject: null, published_at: '2026-12-28T01:00:00Z', children: parent ? ['초록별', 'S02'] : [],
      body: '이번 주 수업은 평소와 같은 시간에 해요.\n연습장과 필기구를 준비해 주세요.'},
    {id: '2', title: '수학 숙제 제출 시간이 바뀌었어요', subject: 'math', published_at: '2026-12-26T09:00:00Z', children: parent ? ['초록별'] : [],
      body: '수학 숙제는 밤 10시까지 내 주세요.'},
  ];
}
