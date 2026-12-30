import type {MetadataRoute} from 'next';
import {iconPath, type LogoKind} from './logo';

export default function manifest(logo: LogoKind = 'both'): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'EnM 학생·학부모',
    short_name: 'EnM',
    description: '숙제와 결과, 리포트, 공지를 확인하는 EnM 학생·학부모 앱',
    lang: 'ko-KR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F2F4F7',
    theme_color: '#F2F4F7',
    icons: [
      {src: iconPath(logo, '192'), sizes: '192x192', type: 'image/png'},
      {src: iconPath(logo, '512'), sizes: '512x512', type: 'image/png'},
      {src: iconPath(logo, 'maskable-512'), sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ],
  };
}
