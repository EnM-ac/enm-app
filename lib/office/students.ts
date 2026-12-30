import type {Enrollment, Student, Subject} from './ops/types';

export function studentCode(input: string) {
  const value = input.trim().toUpperCase();
  if (!/^S[0-9]{2,4}$/.test(value)) throw new Error('학생 코드는 S와 숫자 2~4자리로 입력해 주세요.');
  return value;
}

export type ParentInvite = {code: string; class_name: string; token: string};

// K2는 프래그먼트를 읽은 직후 주소에서 지우고 서버에서 해시를 대조한다.
// 초대 토큰을 경로나 쿼리에 넣으면 서버 접근 기록에 남을 수 있다.
export function parentInviteUrl(origin: string, invitation: ParentInvite): string {
  if (!invitation.class_name.trim() || !/^[0-9a-f]{64}$/.test(invitation.token)) {
    throw new Error('초대 링크를 만들지 못했어요. 다시 발급해 주세요.');
  }
  const url = new URL('/join', origin);
  url.hash = new URLSearchParams({
    student: studentCode(invitation.code),
    class: invitation.class_name,
    invite: invitation.token,
  }).toString();
  return url.href;
}

// K2 로그인 코드는 S01 형태의 학생 관리 번호와 다른 값이다.
// 교사용 앱이 가입 앱보다 먼저 배포돼도 K2 프래그먼트 계약을 지킨다.
export function studentAccess(origin: string, code: unknown) {
  if (typeof code !== 'string' || !/^[0-9A-HJKMNP-TV-Z]{10}$/.test(code)) {
    throw new Error('로그인 코드를 확인하지 못했어요. 다시 발급하기 전에 연결 상태를 확인해 주세요.');
  }
  const url = new URL('/start', origin);
  url.hash = new URLSearchParams({code}).toString();
  return {display: code.slice(0,5) + '-' + code.slice(5), url: url.href};
}

/** 표시용 목록. 권한 경계는 서버의 학생·수강 조회와 office_students에서 적용한다. */
export function subjectStudents<S extends Pick<Student, 'id'>, E extends Pick<Enrollment, 'student_id' | 'subject' | 'status'>>(
  students: S[], enrollments: E[], subject: Subject, admin: boolean,
) {
  const assigned = new Set(enrollments.map(e => e.student_id));
  const byStudent = new Map<string, E>();
  const order = {active: 0, paused: 1, ended: 2};
  for (const item of enrollments) {
    if (item.subject !== subject) continue;
    const current = byStudent.get(item.student_id);
    if (!current || order[item.status] < order[current.status]) byStudent.set(item.student_id, item);
  }
  return students.flatMap(student => {
    const enrollment = byStudent.get(student.id);
    return enrollment || (admin && !assigned.has(student.id)) ? [{student, enrollment}] : [];
  });
}
