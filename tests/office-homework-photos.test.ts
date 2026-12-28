import test from 'node:test';
import assert from 'node:assert/strict';
import {isSubmittedPhoto} from '../lib/office/homework';

test('제출 사진은 같은 숙제의 이미지 경로만 허용한다', () => {
  const user = '10000000-0000-4000-8000-000000000001';
  const task = '20000000-0000-4000-8000-000000000001';
  const file = '30000000-0000-4000-8000-000000000001';
  const base = [user,task,file].join('/');
  for (const ext of ['jpg','jpeg','png','webp']) assert.ok(isSubmittedPhoto(base+'.'+ext,task));
  assert.equal(isSubmittedPhoto(base+'.jpg', user), false);
  for (const path of [undefined,'',base+'.svg',base+'.jpg#',base+'.pdf.jpg',base+'/../'+file+'.jpg','https://'+base+'.jpg']) {
    assert.equal(isSubmittedPhoto(path,task),false);
  }
});
