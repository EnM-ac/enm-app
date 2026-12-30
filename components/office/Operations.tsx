'use client';

import type {OfficeProps} from '@/lib/office/model';
import Classes from './ops/Classes';
import Materials from './ops/Materials';
import Payments from './ops/Payments';
import Contacts from './ops/Contacts';
import Settings from './ops/Settings';

export default function Operations({tab,...props}: OfficeProps & {tab:string}) {
  if (tab === 'classes') return <Classes key={props.subject} {...props}/>;
  if (tab === 'materials') return <Materials key={props.subject} {...props}/>;
  if (props.admin) {
    if (tab === 'payments') return <Payments {...props}/>;
    if (tab === 'cs') return <Contacts {...props}/>;
    if (tab === 'settings') return <Settings {...props}/>;
  }
  return <p className="empty-state">이 메뉴를 열 권한이 없어요.</p>;
}
