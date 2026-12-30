import type {Metadata} from 'next';
import {logoMetadata} from '@/lib/logo';
import {loadLogo} from '@/lib/logo-load';

/** 로그인한 화면에서 설치하면 듣는 과목의 아이콘이 홈 화면에 놓인다. */
export const generateMetadata = async (): Promise<Metadata> => logoMetadata(await loadLogo());

export default function RoomLayout({children}: {children: React.ReactNode}) { return children; }
