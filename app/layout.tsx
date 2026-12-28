import type {Metadata, Viewport} from 'next';
import RegisterWorker from '@/components/RegisterWorker';
import './globals.css';

export const metadata: Metadata = {
  title: 'EnM 학생·학부모',
  description: '숙제와 결과, 리포트, 공지를 확인하는 EnM 학생·학부모 앱',
  applicationName: 'EnM',
  robots: {index: false, follow: false},
  icons: {icon: '/icon-192.png', apple: '/icon-180.png'},
  appleWebApp: {capable: true, title: 'EnM', statusBarStyle: 'default'},
};
export const viewport: Viewport = {themeColor: '#0b1020', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ko"><body><RegisterWorker/>{children}</body></html>;
}
