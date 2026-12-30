import type {Metadata, Viewport} from 'next';
import RegisterWorker from '@/components/RegisterWorker';
import {logoMetadata} from '@/lib/logo';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'EnM 학생·학부모',
  description: '숙제와 결과, 리포트, 공지를 확인하는 EnM 학생·학부모 앱',
  applicationName: 'EnM',
  robots: {index: false, follow: false},
  ...logoMetadata('both'),
  appleWebApp: {capable: true, title: 'EnM', statusBarStyle: 'default'},
};
// 휴대폰이 다크모드여도 브라우저가 색을 바꾸지 않게 한다. 숙제 기한의 먹색은 앱이 직접 칠하므로 그대로다.
export const viewport: Viewport = {colorScheme: 'only light', themeColor: '#F2F4F7', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ko"><body><RegisterWorker/>{children}</body></html>;
}
