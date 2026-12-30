import test from 'node:test';
import assert from 'node:assert/strict';
import {bookPath, managesBooks, inspectBook, validSize, pdfLimit, storedPdf, recipients} from '../lib/office/ops/books';

const id='00000000-0000-4000-8000-000000000001';
const owner='00000000-0000-4000-8000-000000000002';
const prefix=owner+'/'+id;

test('관리자에게만 교재 관리 허용',()=>{
  for (const role of ['teacher','english_lead','student','parent','unlinked','admin',undefined]) assert.equal(managesBooks(role),false);
  assert.equal(managesBooks('ops'),true);
  assert.equal(managesBooks('owner'),true);
});
test('교재 경로는 RPC가 발급한 업로더와 교재 번호 조합만 허용',()=>{
  assert.equal(bookPath(prefix,id),prefix+'/book.pdf');
  for (const invalid of ['../../'+id,prefix+'/book.pdf',owner+'/'+owner,null]) assert.equal(bookPath(invalid,id),null);
});
test('크기와 확장자, 파일 종류, PDF 헤더 확인',async()=>{
  assert.equal(validSize(pdfLimit),true);
  for (const n of [0,-1,1.5,pdfLimit+1,'3']) assert.equal(validSize(n),false);
  await inspectBook(new File(['%PDF-1.7\n'],'book.PDF',{type:'application/pdf'}));
  await inspectBook(new File(['%PDF-1.6\n'],'book.pdf',{type:'application/octet-stream'}));
  await assert.rejects(inspectBook(new File([],'book.pdf')));
  await assert.rejects(inspectBook(new File(['%PDF-1.7'],'book.txt')));
  await assert.rejects(inspectBook(new File(['%PDF-1.7'],'book.pdf',{type:'image/png'})));
  await assert.rejects(inspectBook(new File(['other'],'book.pdf',{type:'application/pdf'})));
});
test('저장한 PDF는 분할된 첫 구간까지 다시 검사하고 나머지 읽기를 종료',async()=>{
  let cancelled=false;
  const stream=new ReadableStream<Uint8Array>({
    start(c){for(const part of ['%P','DF-1.7']) c.enqueue(new TextEncoder().encode(part));},
    cancel(){cancelled=true;},
  });
  assert.equal(await storedPdf(stream),true);
  assert.equal(cancelled,true);
  assert.equal(await storedPdf(new Blob(['not a PDF']).stream()),false);
});
test('비공개와 명시한 수강 선택만 허용하고 중복은 거부',()=>{
  assert.equal(recipients([]),true);
  assert.equal(recipients([id,owner]),true);
  assert.equal(recipients([id,id]),false);
  assert.equal(recipients(['*']),false);
  assert.equal(recipients(null),false);
});
