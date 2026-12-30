import type {Subject} from './types';

export const bucket='study-lectures';
export const pdfLimit=40*1024*1024;
export type Book={id:string;title:string;description:string;subject:Subject;pdf_size:number;
  state:'ready'|'uploading'|'deleting';revision:number;published:boolean};
export type Ticket={id:string;revision:number;path:string};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const bookId=(id:unknown):id is string=>typeof id==='string' && uuid.test(id);
export const managesBooks=(role:unknown)=>role==='owner'||role==='ops';
export const validSize=(size:unknown)=>typeof size==='number' && Number.isInteger(size) && size>0 && size<=pdfLimit;
export function recipients(value:unknown): value is string[] {
  return Array.isArray(value) && value.length<=200 && value.every(bookId) && value.length===new Set(value).size;
}
export function bookPath(prefix:unknown,id:string) {
  if (!bookId(id) || typeof prefix!=='string') return null;
  const parts=prefix.split('/');
  return parts.length===2 && bookId(parts[0]) && parts[1]===id ? prefix+'/book.pdf' : null;
}

const isPdf=(header:string)=>/^\s*%PDF-\d\.\d/.test(header);
export async function inspectBook(file:File) {
  if (!validSize(file.size)) throw new Error('빈 파일이 아닌 40MB 이하의 PDF를 선택해 주세요.');
  if (!/\.pdf$/i.test(file.name) || !['','application/pdf','application/octet-stream'].includes(file.type) ||
      !isPdf(await file.slice(0,1024).text())) throw new Error('PDF 확장자와 파일 형식을 확인해 주세요.');
}

// Check the object already in private storage before finalizing it. Never proxy a whole PDF.
export async function storedPdf(stream: ReadableStream<Uint8Array>) {
  const reader=stream.getReader();
  const header=new Uint8Array(1024);
  let count=0;
  try {
    while (count<header.length) {
      const {done,value}=await reader.read();
      if (done) break;
      const part=value.subarray(0,header.length-count);
      header.set(part,count);
      count+=part.length;
      if (count>=8 && isPdf(new TextDecoder().decode(header.subarray(0,count)))) return true;
    }
    return false;
  } finally {
    await reader.cancel().catch(()=>{});
  }
}
