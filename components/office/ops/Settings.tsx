import type {OfficeProps} from '@/lib/office/model';
import {time,subjectNames} from '@/lib/office/ops/actions';
import {parseIntegerKRW} from '@/lib/office/ops/domain';
import {Editor} from './Forms';

const policies = {attendance_policy:'출결',makeup_policy:'보강',payment_policy:'납부',refund_policy:'환불',settlement_policy:'정산'};
const optionalAmount = (value:string) => value ? parseIntegerKRW(value,{allowZero:true}) : null;

export default function Settings(props:OfficeProps) {
  const {data}=props;
  const [current,...history] = data.settings_versions.slice().sort((a,b)=>b.revision-a.revision);
  const values=current?.values || {};
  const owner=data.currentStaff.role==='owner';
  return <section className="panel stack">
    <h2>수업 기본값과 정책</h2>
    <p>{current && 'v'+current.revision+' · '+time(current.created_at)+' · '}
      {owner ? '변경 사항은 새 기록부터 적용돼요.' : '최고 관리자만 변경할 수 있어요.'}</p>
    <Editor {...props} key={current?.revision} action="settings.publish" submit="새 기준 적용" disabled={!owner}
      payload={f=>({revision:current?.revision||0,values:{
        ...values,team_name:f.team_name,timezone:'Asia/Seoul',
        default_session_minutes:Number(f.default_session_minutes),lesson_buffer_minutes:Number(f.lesson_buffer_minutes),
        default_package_sessions:f.default_package_sessions ? Number(f.default_package_sessions) : null,
        prices:{...values.prices,math:optionalAmount(f.math),english:optionalAmount(f.english)},
        ...Object.fromEntries(Object.keys(policies).map(name=>[name,f[name]])),
      }})}>
      <div className="fields">
        <label>팀 이름<input name="team_name" required maxLength={80} readOnly={!owner} defaultValue={values.team_name || 'EnM'}/></label>
        <label>기본 수업 시간 (분)<input type="number" min={10} max={480} required name="default_session_minutes" readOnly={!owner} defaultValue={values.default_session_minutes ?? 90}/></label>
        <label>수업 사이 간격 (분)<input type="number" min={0} max={180} required name="lesson_buffer_minutes" readOnly={!owner} defaultValue={values.lesson_buffer_minutes ?? 0}/></label>
        <label>기본 회차<input type="number" min={1} max={100} name="default_package_sessions" readOnly={!owner} defaultValue={values.default_package_sessions ?? ''} placeholder="미정"/></label>
        {(['math','english'] as const).map(name=><label key={name}>{subjectNames[name]} 수강료 (원)
          <input type="number" min={0} max={1000000000} name={name} readOnly={!owner} defaultValue={values.prices?.[name] ?? ''} placeholder="미정"/></label>)}
      </div>
      {Object.entries(policies).map(([name,label])=><label key={name}>{label} 기준
        <textarea name={name} readOnly={!owner} rows={2} maxLength={5000} defaultValue={String(values[name] ?? '')}/></label>)}
    </Editor>
    {history.length>0 && <details><summary>이전 기준 {history.length}건</summary>
      {history.map(row=><details key={row.id}><summary>v{row.revision} · {time(row.created_at)} · {row.values.team_name}</summary>
        <p>수업 {row.values.default_session_minutes}분 · 간격 {row.values.lesson_buffer_minutes}분 · 회차 {row.values.default_package_sessions ?? '미정'}</p>
        <p>수학 {row.values.prices?.math ?? '미정'} · 영어 {row.values.prices?.english ?? '미정'}</p>
        {Object.entries(policies).map(([name,label])=><p key={name}>{label} · {String(row.values[name] || '미정')}</p>)}
      </details>)}
    </details>}
  </section>;
}
