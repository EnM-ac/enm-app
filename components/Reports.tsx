import Link from 'next/link';
import {FileText} from 'lucide-react';
import {ChildPicker} from '@/components/ChildPicker';
import {Empty, Topic} from '@/components/Marks';
import {subjects} from '@/lib/homework';
import {linesOf, rangeOf, sentenceOf, summaryOf, titleOf, weekBars, type ChildReports, type Report} from '@/lib/reports';
import {isYoung, type Stage} from '@/lib/stage';

const Comments = ({report, link}: {report: Report; link: (id: string) => string}) => <>
  <h4>선생님 코멘트 {report.comments.length}개</h4>
  <ul>{report.comments.map(item => <li key={item.id}>
    <Link href={link(item.id)}>{subjects[item.subject]} · {item.title}</Link>
  </li>)}</ul>
</>;

/** 가장 최근 리포트. 숙제가 없던 기간에는 숫자를 보이지 않는다. */
function Latest({report, link}: {report: Report; link: (id: string) => string}) {
  const sum = summaryOf(report);
  return <article className="latest">
    <div className="period"><h3>{titleOf(report)}</h3><small>{rangeOf(report)}</small></div>
    {sum ? <>
      <section className="notice report ring">
        <svg viewBox="0 0 120 120" width={114} height={114} role="img" aria-label={`제출률 ${sum.rate}%`}>
          <circle cx="60" cy="60" r="52"/>
          {sum.rate > 0 && <circle className="arc" cx="60" cy="60" r="52" pathLength="100" strokeDasharray={`${sum.rate} 100`}/>}
          <text x="60" y="68" textAnchor="middle">{sum.rate}%</text>
        </svg>
        <div>
          <b>숙제 {sum.assigned}개 중 {sum.submitted}개 제출</b>
          {sum.missing > 0 && <b className="missing">안 낸 숙제 {sum.missing}개</b>}
          {sum.late > 0 && <small>기한 뒤 제출 {sum.late}개</small>}
          {sum.waiting > 0 && <small>채점 기다리는 숙제 {sum.waiting}개</small>}
        </div>
      </section>
      <section className="notice report"><h4>과목별 점수</h4>
        <ul className="scores">{sum.subjects.map(({subject, score, points}) => <li key={subject}>
          <Topic subject={subject}/><span>{subjects[subject]}{points && <small>답 입력 숙제 기준</small>}</span><b>{score}</b>
        </li>)}</ul>
      </section>
      {sum.questions > 0 && <section className="notice report"><h4>맞은 문제 <span>{sum.correct}/{sum.questions}</span></h4>
        <div className="bar"><i style={{width: `${sum.correct / sum.questions * 100}%`}}/></div>
      </section>}
    </> : <p className="notice">이 기간에는 숙제가 없었어요.</p>}
    {report.comments.length > 0 && <section className="notice report"><Comments report={report} link={link}/></section>}
    {report.note && <section className="notice report"><h4>선생님 한 줄 의견</h4><p>{report.note}</p></section>}
  </article>;
}

/** 초등 자녀의 가장 최근 리포트: 한 문장, 큰 숫자, 작은 숫자 넷, 최근 주간 막대, 선생님 의견 순서. */
function Young({report, reports, link}: {report: Report; reports: Report[]; link: (id: string) => string}) {
  const sum = summaryOf(report), bars = weekBars(reports);
  return <article className="latest">
    <div className="young-top">
      <small>{titleOf(report)} · {rangeOf(report)}</small><h3>{sentenceOf(sum)}</h3>
      {sum && <strong>{sum.submitted}<span>/{sum.assigned}개</span></strong>}
    </div>
    {sum && <dl className="fours">
      <div><dt>맞은 문제</dt><dd>{sum.questions ? `${sum.correct}/${sum.questions}` : '아직 없어요'}
        {sum.waiting > 0 && <small>채점 기다리는 숙제 {sum.waiting}개</small>}</dd></div>
      <div><dt>제때 낸 숙제</dt><dd>{sum.submitted - sum.late}개{sum.late > 0 && <small>기한 뒤 제출 {sum.late}개</small>}</dd></div>
      {(['english', 'math'] as const).map(subject => {
        const n = report.subjects[subject], scored = sum.subjects.find(s => s.subject === subject);
        return <div key={subject}><dt>{subjects[subject]}</dt><dd>{n?.assigned ? `${n.submitted}/${n.assigned}개` : '없었어요'}
          {scored?.points && <small>{scored.score} · 답 입력 숙제 기준</small>}</dd></div>;
      })}
    </dl>}
    {bars.length > 0 && <section className="notice report"><h4>맞은 문제 비율</h4>
      <ol className="bars">{bars.map(({id, start, rate}) => {
        const [, month, date] = start.split('-').map(Number);
        return <li key={id} data-current={id === report.id || undefined}><b>{rate}%</b><i style={{height: `${rate}px`}}/>
          <small><time dateTime={start}>{month}/{date}</time><span className="unseen">에 시작한 주</span></small></li>;
      })}</ol>
    </section>}
    {report.note && <section className="notice report"><h4>선생님 한 줄 의견</h4><p>{report.note}</p></section>}
    {report.comments.length > 0 && <section className="notice report"><Comments report={report} link={link}/></section>}
  </article>;
}

/** 지난 리포트는 접어 둔다. */
function Past({report, link}: {report: Report; link: (id: string) => string}) {
  const lines = linesOf(report);
  return <details className="notice report past">
    <summary><b>{titleOf(report)}</b> <small>{rangeOf(report)}</small></summary>
    {lines.length ? lines.map(line => <section key={line.subject}>
      <h4>{line.subject} <span className="score">{line.rate}</span></h4>
      <ul>{line.details.map(text => <li key={text}>{text}</li>)}</ul>
    </section>) : <p>이 기간에는 숙제가 없었어요.</p>}
    {report.comments.length > 0 && <section><Comments report={report} link={link}/></section>}
    {report.note && <section><h4>선생님 한 줄 의견</h4><p>{report.note}</p></section>}
  </details>;
}

/** 자녀별 리포트. 서버가 최근 순서로 준다. 같은 날이면 월간이 먼저다. stage는 지금 자녀의 학년이고 초등만 모양이 다르다. */
export function ReportBoard({items, current, base, results, stage, query}: {
  items: ChildReports[]; current: ChildReports; base: string; results: string; stage: Stage; query?: string;
}) {
  const [latest, ...past] = current.reports;
  const link = (id: string) => `${results}/${id}?child=${current.id}`;
  return <>
    <ChildPicker items={items} current={current} base={base} query={query}/>
    {latest ? <>
      {isYoung(stage) ? <Young report={latest} reports={current.reports} link={link}/> : <Latest report={latest} link={link}/>}
      <p>숫자는 발행할 때 기준이에요. 그 뒤에 내거나 채점한 숙제는 제출 현황에서 볼 수 있어요.</p>
      {past.length > 0 && <section className="latest"><h3>지난 리포트</h3>{past.map(report => <Past key={report.id} report={report} link={link}/>)}</section>}
    </> : <Empty icon={FileText}>아직 발행된 리포트가 없어요.</Empty>}
  </>;
}
