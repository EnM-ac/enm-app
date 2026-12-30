import Students from './Students';
import Assignments from './Assignments';
import Grading from './Grading';
import Reports from './Reports';
import Notices from './Notices';
import type {OfficeProps} from '@/lib/office/model';
export const features:Record<string,(props:OfficeProps)=>React.ReactNode>={
  students:Students,
  homework:Assignments,
  grading:Grading,
  reports:Reports,
  notices:Notices,
};
