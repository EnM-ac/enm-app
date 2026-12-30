import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allowedSubjects} from '../lib/office/model';
import {canVisit,rpcFor,adminMenus,officeLoginDestination} from '../lib/office/policy';
import {sample} from '../lib/office/sample';
import manifest from '../app/office/manifest';

test('관리자와 전담 강사의 과목 및 운영 메뉴를 구분한다',()=>{
  assert.deepEqual(allowedSubjects(sample('owner').currentStaff),['english','math']);
  for (const subject of ['english','math'] as const){
    const staff=sample(subject).currentStaff;
    assert.deepEqual(allowedSubjects(staff),[subject]);
    assert.equal(canVisit(staff,'students',subject),true);
    assert.equal(canVisit(staff,'students',subject==='math'?'english':'math'),false);
    assert.equal(canVisit({...staff,active:false},'classes'),false);
    for(const tab of adminMenus)assert.equal(canVisit(staff,tab),false);
  }
});
test('공개 요청으로 임의의 RPC를 선택할 수 없다',()=>{
  for (const key of ['__proto__','constructor','study','office_core','staff.assign_email','load',''])assert.equal(rpcFor(key),undefined);
  assert.equal(rpcFor('session.save'),'office_core');
});
test('운영실은 독립적으로 설치할 수 있는 시작 주소를 쓴다',()=>{
  assert.equal(manifest().id,'/office');assert.equal(manifest().start_url,'/office');
});

test('운영실 로그인은 강사와 관리자만 운영실로 보내며 학생 코드 세션을 반복 이동시키지 않는다', () => {
  for (const role of ['owner','ops','english_lead','teacher'] as const) {
    assert.equal(officeLoginDestination(role), '/office');
  }
  for (const role of ['student','parent','unlinked'] as const) {
    assert.equal(officeLoginDestination(role), null);
  }
});
