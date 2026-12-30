/** 처리방침과 동의 화면에 들어가는 운영 정보. 기태가 정한 값만 넣는다. 추측으로 채우지 않는다. */
export type Operator = {
  /** 개인정보처리자 이름(상호) */
  name: string;
  /** 개인정보 문의를 받는 담당 이름과 연락처. 공개 저장소에 올라가도 되는 업무용만 쓴다. */
  contact: string;
  /** 보유 기간. 예: '수업 종료 후 1년까지' */
  retention: string;
  /** 처리방침 시행일. 예: '2027년 1월 7일' */
  effective: string;
};

/** null이면 처리방침은 초안이고, 운영 주소에는 '준비 중'만 보이며, 가입 버튼도 꺼져 있다. */
export const operator: Operator | null = {
  name: 'EnM',
  contact: 'EnM 개인정보 담당 (enmtutoringkr@gmail.com)',
  retention: '수강 종료 후 1년까지',
  effective: '2027년 1월 4일',
};

export const purpose = '숙제 제출과 채점, 학습 결과·리포트·공지 제공, 학부모 알림, 수강료 수납 관리';
export const childItems = ['이름, 학년, 과목, 반, 만 14세 미만 여부', '학생 코드, 닉네임', '숙제 답과 사진, 점수, 선생님 코멘트, 리포트', '수납 기록(과목, 금액, 날짜)'];
export const refusal = '동의하지 않을 수 있어요. 다만 이 정보가 없으면 숙제와 리포트를 제공할 수 없어 앱에 가입할 수 없어요.';
