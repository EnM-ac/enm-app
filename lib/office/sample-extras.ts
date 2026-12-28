import type {OfficeData} from './model';

export function sampleExtras(courses:OfficeData['enrollments'],today:string) {
  const assignments:OfficeData['assignments']=[];
  const guardians:OfficeData['guardians']=[];
  const reports:OfficeData['reports']=[];
  const notices:OfficeData['notices']=[];
  return {assignments,guardians,reports,notices};
}

export function editExtra(d:OfficeData,action:string,p:Record<string,any>){
  return undefined;
}
