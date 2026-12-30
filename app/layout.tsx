import type {Metadata, Viewport} from 'next';
import RegisterWorker from '@/components/RegisterWorker';
import {logoMetadata} from '@/lib/logo';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import {nameOf} from '@/lib/app';

const {name, short, description} = nameOf();

export const metadata: Metadata = {
  title: name,
  description,
  applicationName: short,
  robots: {index: false, follow: false},
  ...logoMetadata('both'),
  appleWebApp: {capable: true, title: short, statusBarStyle: 'default'},
};
// 휴대폰이 다크모드여도 브라우저가 색을 바꾸지 않게 한다. 숙제 기한의 먹색은 앱이 직접 칠하므로 그대로다.
export const viewport: Viewport = {colorScheme: 'only light', themeColor: '#F2F4F7', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ko"><body><RegisterWorker/>{children}</body></html>;
}
