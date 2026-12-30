import type {MetadataRoute} from 'next';
import {nameOf} from './app';
import {iconPath, type LogoKind} from './logo';

export default function manifest(logo: LogoKind = 'both'): MetadataRoute.Manifest {
  const {name, short, description} = nameOf();
  return {
    id: '/',
    name,
    short_name: short,
    description,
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
