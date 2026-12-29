import Link from 'next/link';
import {FileText} from 'lucide-react';
import {ChildPicker} from '@/components/ChildPicker';
import {Empty} from '@/components/Marks';
import {subjects} from '@/lib/homework';
import {linesOf, rangeOf, titleOf, type ChildReports} from '@/lib/reports';

export function ReportBoard({items, current, base, results}: {items: ChildReports[]; current: ChildReports; base: string; results: string}) {
  return <>
    <ChildPicker items={items} current={current} base={base}/>
    {current.reports.length ? <>
      <p>숫자는 발행할 때 기준이에요. 그 뒤에 내거나 채점한 숙제는 제출 현황에서 볼 수 있어요.</p>
      {current.reports.map(report => {
        const lines = linesOf(report);
        return <article key={report.id} className="notice report">
          <h3>{titleOf(report)}</h3>
          <small>{rangeOf(report)}</small>
          {lines.length ? lines.map(line => <section key={line.subject}>
            <h4>{line.subject} <span className="score">{line.rate}</span></h4>
            <ul>{line.details.map(text => <li key={text}>{text}</li>)}</ul>
          </section>) : <p>이 기간에는 숙제가 없었어요.</p>}
          {report.comments.length > 0 && <section>
            <h4>선생님 코멘트 {report.comments.length}개</h4>
            <ul>{report.comments.map(item => <li key={item.id}>
              <Link href={`${results}/${item.id}?child=${current.id}`}>{subjects[item.subject]} · {item.title}</Link>
            </li>)}</ul>
          </section>}
          {report.note && <section><h4>선생님 한 줄 의견</h4><p>{report.note}</p></section>}
        </article>;
      })}
    </> : <Empty icon={FileText}>아직 발행된 리포트가 없어요.</Empty>}
  </>;
}
