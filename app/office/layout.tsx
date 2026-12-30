import type {Metadata} from 'next';
export const metadata:Metadata={
  title:'EnM 선생님 운영실',description:'EnM 강사 전용 수업 및 학습 관리',manifest:'/office/manifest.webmanifest',
  appleWebApp:{capable:true,title:'EnM 선생님',statusBarStyle:'default'},
};
export default function OfficeLayout({children}:{children:React.ReactNode}) { return children; }
