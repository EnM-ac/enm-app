import Assignments from './Assignments';
import type {OfficeProps} from '@/lib/office/model';
export const features:Record<string,(props:OfficeProps)=>React.ReactNode>={
  students:({data,subject})=><div className="list">{data.students.filter(s=>data.enrollments.some(e=>e.subject===subject&&e.student_id===s.id)||!data.enrollments.some(e=>e.student_id===s.id)).map(s=><div key={s.id} className="item"><strong>{s.code} {s.name}</strong><p>{s.grade} · {s.class_name}</p></div>)}</div>,
  homework:Assignments,
};
