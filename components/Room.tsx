import Link from 'next/link';
import {ChartNoAxesColumn, ClipboardList, FileText, LogOut, Megaphone, NotebookPen, Users, type LucideIcon} from 'lucide-react';
import {Empty} from '@/components/Marks';
import {areaName, menu, type Area, type Tab} from '@/lib/access';

const icons: Record<string, LucideIcon> = {
  homework: NotebookPen, results: ChartNoAxesColumn, status: ClipboardList, reports: FileText, notices: Megaphone,
};

/** 역할별 메뉴 틀. 내용(children)이 없으면 빈 안내를 보인다. */
export default function Room({area, tab, base = '', switchable, sample = false, family, setup, children}: {
  area: Area; tab: Tab; base?: string; switchable: boolean; sample?: boolean; family?: string; setup?: React.ReactNode; children?: React.ReactNode;
}) {
  return <div className="room" data-area={area}>
    <header>
      <strong>EnM {areaName[area]}</strong>
      {switchable && <nav aria-label="화면 전환" className="switch">
        {(['student', 'parent'] as const).map(a =>
          <Link key={a} href={`${base}/${a}/${menu[a][0].id}`} aria-current={a === area ? 'true' : undefined}>{areaName[a]}</Link>)}
      </nav>}
      {family && <Link className="icon" href={family} aria-label="자녀 관리" title="자녀 관리"><Users size={19}/></Link>}
      {!sample && <form action="/auth/signout" method="post">
        <button className="icon" aria-label="로그아웃" title="로그아웃"><LogOut size={19}/></button>
      </form>}
    </header>
    {sample && <p className="sample">화면 확인용 견본이에요. 로그인하지 않았고 내용은 가짜예요.</p>}
    <main><h1>{tab.label}</h1>{setup}{children ?? <Empty icon={icons[tab.id]}>{tab.empty}</Empty>}</main>
    <nav aria-label="메뉴" className="tabs">
      {menu[area].map(item => {
        const Icon = icons[item.id];
        return <Link key={item.id} href={`${base}/${area}/${item.id}`} aria-current={item.id === tab.id ? 'page' : undefined}>
          <Icon size={21} aria-hidden="true"/>{item.label}
        </Link>;
      })}
    </nav>
  </div>;
}
