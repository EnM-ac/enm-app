import test from 'node:test';
import assert from 'node:assert/strict';
import {sameOfficeOrigin} from '../lib/office/origin';

test('쓰기 요청은 브라우저가 연 주소의 호스트, 포트, 프로토콜과 일치해야 한다',()=>{
  const testOrigin=(origin:string,host='127.0.0.1:35871',protocol='http:')=>sameOfficeOrigin({
    headers:new Headers({origin,host}),nextUrl:{protocol,host:'localhost:35871'},
  });
  assert.equal(testOrigin('http://127.0.0.1:35871'),true);
  assert.equal(testOrigin('http://localhost:35871'),false);
  assert.equal(testOrigin('http://127.0.0.1:35872'),false);
  assert.equal(testOrigin('https://demo.example','demo.example','https:'),true);
  assert.equal(testOrigin('http://demo.example','demo.example','https:'),false);
  assert.equal(testOrigin('https://other.example','demo.example','https:'),false);
  assert.equal(testOrigin('null'),false);
});
