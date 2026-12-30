import {letters, logos, type LogoKind} from '@/lib/logo';

/** 화면 안의 EnM 로고. 옆에 글자로 앱 이름이 있으면 label을 비운다. */
export default function Logo({kind = 'both', size, label = ''}: {kind?: LogoKind; size: number; label?: string}) {
  const {back, ink} = logos[kind];
  return <svg className="logo" data-logo={kind} viewBox="0 0 1000 1000" width={size} height={size}
    role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
    <rect width="1000" height="1000" fill={back}/>
    <g fill={ink}>{letters.map(d => <path key={d} d={d}/>)}</g>
  </svg>;
}
