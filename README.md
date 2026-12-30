# EnM 학생·학부모 앱

홈 화면에 설치하는 웹앱(PWA)이다. Next.js로 만들고 Vercel에 배포한다. 작업 규칙은 [AGENTS.md](AGENTS.md)를 따른다.

## 선생님 운영실

[운영실 실행과 데이터 전환](docs/office.md) 안내를 확인한다. `/office`가 강사용 시작 주소이며 `/preview/office`에서 가상 데이터로 검수할 수 있다.

## 실행

```bash
npm ci
cp .env.example .env.local
npm run dev
```

`.env.local`에는 공유 백엔드의 공개 주소와 공개 키만 넣는다. 값이 없으면 로그인 화면은 열리지만 로그인은 되지 않는다.

## 화면

| 주소 | 내용 |
|---|---|
| `/login` | 이메일·비밀번호 로그인 |
| `/student/homework`, `results`, `notices` | 학생 메뉴: 숙제, 결과, 공지 |
| `/parent/status`, `reports`, `notices` | 학부모 메뉴: 제출 현황, 리포트, 공지 |
| `/preview/student/homework`, `/preview/parent/status` | 로그인 없이 메뉴 틀만 확인. 데이터가 없고 운영 배포에서는 404 |

역할은 요청마다 공유 백엔드의 `portals('role')`로 확인한다.

## 검사

```bash
npm test
npm run typecheck
npm run build
```

## 가입과 학생 코드 (K2)

- `/join#student=…&class=…&invite=…`: 운영실(S3)이 발급한 초대 링크로 학부모가 가입하고 자녀와 연결한다. 학생당 2명까지다. 동의 문구는 `lib/consent.ts`, 운영자 이름·문의처·보유 기간은 `lib/policy.ts`에 있다. 운영 정보가 비어 있으면 가입 버튼이 꺼지고 운영 주소의 `/privacy`에는 '준비 중'만 보인다. 서버는 동의 버전과 필수 항목, 자녀 이름이 모두 맞아야 연결한다.
- `/family`: 학부모가 자녀 닉네임을 정하고 학생 로그인 코드를 만들거나 바꾼다. 보호자 동의가 없으면 코드가 나오지 않는다.
- `/start#code=…`: 학생이 코드로 들어온다. Supabase 익명 로그인을 쓰므로 프로젝트 설정에서 켜야 한다.
- DB 변경은 `supabase/migrations/20261228110000_k2_family.sql`이고 F1과 S3 뒤에 적용한다. `supabase/tests/k2_family.sql`은 빈 시험 DB에서만 실행한다.
- 학생 화면의 데이터 함수는 `private.family_student(auth.uid())`로 학생을 찾는다. 기존 `study_links`에는 이 앱의 학생이 들어가지 않는다.
- `/privacy`: 로그인 없이 여는 개인정보 처리방침. 수집하는 표나 항목이 늘면 `components/Policy.tsx`도 고친다.
- `/preview/family`, `/preview/consent`는 검수용 견본이다. 운영 배포에서는 404다.

## 공지 (K9)

- `/student/notices`, `/parent/notices`: 받은 공지 목록. 누르면 본문이 열린다. 읽기만 한다.
- 받는 사람은 운영실(S6)이 게시할 때 정한 수강생이다. 그 행이 없는 공지는 아무에게도 보이지 않는다.
- DB 변경은 `supabase/migrations/20261228120000_k9_notices.sql`(함수 하나)이고 K2 뒤에 적용한다. `supabase/tests/k9_notices.sql`은 빈 시험 DB에서만 실행한다.

## 숙제 (K4)

- `/student/homework`: 숙제 목록과 상태(미제출, 제출됨, 채점 완료). 기한이 지나도 채점 전이면 낼 수 있다.
- 사진형은 1장을 받는다. 올리기 전에 긴 변을 1600px 이하 JPEG로 줄이며, 원본의 위치 정보와 파일 이름은 남지 않는다. 다시 내면 같은 기기에서 올린 예전 사진은 지운다.
- 답 입력형은 객관식(1~9)과 단답형을 받는다. 정답과 채점 결과는 이 화면에 보내지 않는다.
- 학생 코드 기기는 익명 로그인이라 기존 `study` 함수와 저장소 규칙을 쓸 수 없다. 그래서 `family_homework` 함수와 `study-work` 저장소 규칙 3개를 따로 둔다.
- K5의 자동 채점과 K6의 알림은 `family_homework`의 제출 저장 지점 뒤에 잇는다.
- DB 변경은 `supabase/migrations/20261228130000_k4_homework.sql`이고 S2와 K2 뒤에 적용한다. `supabase/tests/k4_homework.sql`은 빈 시험 DB에서만 실행한다.
