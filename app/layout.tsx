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
export const viewport: Viewport = {themeColor: '#F2F4F7', width: 'device-width', initialScale: 1, viewportFit: 'cover'};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ko"><body><RegisterWorker/>{children}</body></html>;
}
