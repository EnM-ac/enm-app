import type {MetadataRoute} from 'next';
import manifest from '../../lib/manifest';
export default function officeManifest():MetadataRoute.Manifest {
  return {...manifest(),id:'/office',scope:'/office',start_url:'/office',name:'EnM 선생님 운영실',
    short_name:'EnM 선생님',description:'담당 수업과 학생을 관리하는 선생님 전용 앱'};
}
