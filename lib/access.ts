// 역할 이름은 공유 백엔드의 portals('role') 응답과 같다.
export const roles = ['owner', 'english_lead', 'teacher', 'ops', 'student', 'parent', 'unlinked'] as const;
export type Role = (typeof roles)[number];
export type Area = 'student' | 'parent';
export type Tab = {id: string; label: string; empty: string};

export const areaName: Record<Area, string> = {student: '학생', parent: '학부모'};

export const menu: Record<Area, Tab[]> = {
  student: [
    {id: 'homework', label: '숙제', empty: '아직 볼 수 있는 숙제가 없어요.'},
    {id: 'results', label: '결과', empty: '아직 채점된 결과가 없어요.'},
    {id: 'notices', label: '공지', empty: '아직 올라온 공지가 없어요.'},
  ],
  parent: [
    {id: 'status', label: '제출 현황', empty: '아직 볼 수 있는 제출 기록이 없어요.'},
    {id: 'reports', label: '리포트', empty: '아직 발행된 리포트가 없어요.'},
    {id: 'notices', label: '공지', empty: '아직 올라온 공지가 없어요.'},
  ],
};

export function isRole(value: unknown): value is Role {
  return (roles as readonly unknown[]).includes(value);
}

export function isArea(value: unknown): value is Area {
  return value === 'student' || value === 'parent';
}

export function tabOf(area: string, id: string): Tab | undefined {
  return isArea(area) ? menu[area].find(tab => tab.id === id) : undefined;
}

/** 채점 결과를 여는 메뉴. 학부모는 제출 현황에서 함께 본다. */
export function resultsTab(area: Area): Tab {
  return tabOf(area, area === 'student' ? 'results' : 'status')!;
}

const staffRoles: readonly Role[] = ['owner', 'english_lead', 'teacher', 'ops'];
export const isStaff = (role: Role) => staffRoles.includes(role);

/** 선생님은 검증하려고 학부모 화면도 연다. 보이는 학생은 DB의 보호자 연결이 정하므로 연결이 없으면 비어 있다. */
export function canOpen(area: Area, role: Role): boolean {
  return role === area || (area === 'parent' && isStaff(role));
}

/** 로그인 뒤 처음 열 화면. 열 수 있는 화면이 없으면 null. */
export function homeFor(role: Role): string | null {
  const area = (['student', 'parent'] as const).find(a => canOpen(a, role));
  return area ? `/${area}/${menu[area][0].id}` : null;
}

/** 주소에 쿼리를 붙인다. 빈 값은 뺀다. */
export const withQuery = (path: string, ...query: string[]) => [path, query.filter(Boolean).join('&')].filter(Boolean).join('?');
