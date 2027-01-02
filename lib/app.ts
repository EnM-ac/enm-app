/** 한 저장소를 세 주소로 나눠 배포한다. 주소가 다르면 로그인, 알림 허용, 홈 화면 앱이 서로 섞이지 않는다. */
export type AppKind = 'student' | 'parent' | 'office';

export const sites: Record<AppKind, string> = {
  student: 'https://enm-student.vercel.app',
  parent: 'https://enm-parent.vercel.app',
  office: 'https://enm-app.vercel.app',
};

export function readApp(value: string | undefined): AppKind | null {
  return value && Object.hasOwn(sites, value) ? value as AppKind : null;
}

/** 이 배포가 맡은 앱. 값이 없으면(로컬 개발, 나누기 전) 모든 화면을 한 주소에서 연다. */
export const app = readApp(process.env.NEXT_PUBLIC_ENM_APP);

/** 다른 앱으로 보내는 링크의 주소. 같은 앱이거나 나누기 전이면 지금 주소를 쓴다. */
export function siteOf(kind: AppKind, origin: string, current = app): string {
  return !current || current === kind ? origin : sites[kind];
}

const homes: Record<string, AppKind> = {
  student: 'student', start: 'student', parent: 'parent', family: 'parent', join: 'parent', login: 'parent', office: 'office',
};

/** 이 앱의 화면이 아니면 옮겨 갈 주소를, 맞으면 null을 준다. 권한 확인이 아니다. 권한은 각 화면과 DB가 본다. */
export function moveTo(path: string, current = app): string | null {
  if (!current) return null;
  const first = path.split('/')[1];
  if (current === 'office' && !first) return '/office';
  if (current === 'student' && first === 'login') return '/start';
  const home = Object.hasOwn(homes, first) ? homes[first] : current;
  return home === current ? null : sites[home] + path;
}

/** 학생·학부모 앱의 첫 주소에서 바로 갈 화면. null이면 첫 화면(app/page.tsx)이 정한다. 빠른 길일 뿐 권한은 도착한 화면이 확인한다. */
export function firstStop(signed: 'guest' | 'account' | 'none' | 'unknown', current = app): string | null {
  if (current === 'student') return signed === 'guest' ? '/student/homework' : signed === 'none' ? '/start' : null;
  if (current === 'parent') return signed === 'account' ? '/parent/status' : signed === 'none' ? '/login' : null;
  return null;
}

const names = {
  student: {name: 'EnM 학생', short: 'EnM 학생', description: '숙제와 결과, 공지를 확인하는 EnM 학생 앱'},
  parent: {name: 'EnM 학부모', short: 'EnM 학부모', description: '제출 현황과 리포트, 공지를 확인하는 EnM 학부모 앱'},
  all: {name: 'EnM 학생·학부모', short: 'EnM', description: '숙제와 결과, 리포트, 공지를 확인하는 EnM 학생·학부모 앱'},
};
/** 화면 제목과 홈 화면 이름. 운영실은 app/office에서 따로 정한다. */
export const nameOf = (current = app) => names[current === 'student' || current === 'parent' ? current : 'all'];
