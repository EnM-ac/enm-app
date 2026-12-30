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

`.env.local`에는 공유 백엔드의 공개 주소와 공개 키만 넣는다. 알림(K6)을 시험할 때만 `FAMILY_…` 세 값을 더한다. 값이 없으면 로그인 화면은 열리지만 로그인은 되지 않는다.

## 앱 나누기 (K14)

한 저장소를 Vercel 프로젝트 세 개로 배포한다. `NEXT_PUBLIC_ENM_APP` 값이 앱을 정한다.

| 앱 | 값 | 주소 | 여는 화면 |
|---|---|---|---|
| 학생 | `student` | https://enm-student.vercel.app | `/start`, `/student/*` |
| 학부모 | `parent` | https://enm-parent.vercel.app | `/login`, `/join`, `/family`, `/parent/*` |
| 운영실 | `office` | https://enm-app.vercel.app | `/office/*` |

- 다른 앱의 주소를 열면 `proxy.ts`가 그 앱으로 보낸다. 규칙과 세 주소는 `lib/app.ts`에 있다. 예전에 보낸 초대 링크와 학생 링크도 새 주소로 이어진다. 권한은 지금처럼 각 화면과 DB가 확인한다.
- 값이 없으면 나누기 전처럼 모든 화면이 한 주소에서 열린다. 로컬 개발과 전환 전 배포가 이 상태다. 빌드 때 읽는 값이라 바꾼 뒤에는 다시 배포해야 한다.
- 학생과 학부모 화면을 오가는 버튼은 없다. 선생님 계정은 검증하려고 학부모 앱에도 들어간다. 보이는 학생은 DB의 보호자 연결(`private.guardian_links`)이 정하므로, 연결하지 않은 선생님에게는 자녀가 보이지 않는다. 학생 앱은 학생 코드로만 들어가고, 선생님 계정에는 운영실 링크와 로그아웃 버튼만 보인다.
- 켜는 순서: ① 학생·학부모 프로젝트를 만들고 앱 구분 값과 Supabase 공개 값 두 개를 넣어 배포한다. ② Supabase Authentication → URL Configuration의 Redirect URLs에 `https://enm-parent.vercel.app/login`을 더한다. ③ 두 주소가 열리는지 본 뒤 `enm-app`에 `office`를 넣고 다시 배포한다. ③을 먼저 하면 초대 링크가 없는 주소로 간다.
- 되돌리기: `enm-app`에서 값을 지우고 다시 배포한다.
- 알림 키 세 값은 학부모 프로젝트에만 넣는다. 로그인, 알림 허용, 홈 화면 앱은 주소마다 따로라서 옛 주소에서 쓰던 사람은 새 주소에서 다시 로그인하고 앱을 다시 추가해야 한다.

## 화면

| 주소 | 내용 |
|---|---|
| `/login` | 이메일·비밀번호 로그인 |
| `/student/homework`, `results`, `notices` | 학생 메뉴: 숙제, 결과, 공지 |
| `/parent/status`, `reports`, `notices` | 학부모 메뉴: 제출 현황, 리포트, 공지 |
| `/preview/student/homework`, `/preview/parent/status` | 로그인 없이 메뉴 틀만 확인. 가짜 데이터이고 운영 배포에서는 404. `?due=soon`, `late`, `both`로 기한 임박·지남 상태를 본다 |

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
- K6의 알림은 `family_homework`의 제출 저장 지점 뒤에 잇는다.
- DB 변경은 `supabase/migrations/20261228130000_k4_homework.sql`이고 S2와 K2 뒤에 적용한다. `supabase/tests/k4_homework.sql`은 빈 시험 DB에서만 실행한다.

## 자동 채점과 결과 (K5)

- 객관식·단답 숙제는 제출하는 순간 서버가 채점하고 상태를 '채점 완료'로 바꾼다. 그래서 **한 번만 낼 수 있고**, 제출 전에 확인을 받는다. 비운 문제는 오답이다.
- 비교할 때 앞뒤 공백과 대소문자를 무시한다. 운영실(S4)의 '정답지와 대조'와 같은 함수를 쓴다.
- 사진 숙제와 기존 학습실로 낸 숙제는 선생님이 채점한다. 사진 숙제에는 배점이 없어 맞은 문제 수만 보여 준다.
- 결과는 학생의 `/student/results`, 학부모의 `/parent/status`에서 연다. 학부모는 연결되고 동의한 자녀의 결과만 본다. 자녀 이름은 학부모에게만 실명으로 보여 준다.
- 정답은 채점 뒤에도 보내지 않는다. 같은 숙제를 아직 내지 않은 친구가 있을 수 있다.
- 점수는 저장하지 않고 배점과 오답 번호로 계산한다. 선생님이 채점을 고치면 점수도 바뀐다.
- DB 변경은 `supabase/migrations/20261229100000_k5_results.sql`이고 **K4와 S4 뒤에** 적용한다. `supabase/tests/k5_results.sql`은 빈 시험 DB에서만 실행한다. K5를 적용한 뒤에는 `k4_homework.sql` 시험의 재제출 검사가 통과하지 않는다.

## 학부모 제출 현황 (K7)

- `/parent/status`: 자녀별 숙제의 제출 여부, 제출 시각, 기한 뒤 제출, 점수, 코멘트 여부. 미제출이 먼저 나온다. 알림을 받지 못해도 여기서 확인한다.
- 연결되고 동의한 자녀만 실명으로 보인다. 자녀가 2명 이상일 때만 전환 버튼이 나온다. 주소의 `child`는 화면만 고르며 권한과 관계없다.
- 채점된 숙제를 누르면 결과(K5)가 열린다. 사진 숙제는 제출 여부만 보이고 사진은 열 수 없다.
- 수강이 끝난 과목의 미제출은 보이지 않는다. 자녀마다 기한이 늦은 순으로 100개까지 나온다.
- DB 변경은 `supabase/migrations/20261229110000_k7_status.sql`이고 **K5 뒤에** 적용한다. `supabase/tests/k7_status.sql`은 빈 시험 DB에서만 실행한다.

## 주간·월간 리포트 (K8)

- `/parent/reports`: 연결되고 동의한 자녀의 발행된 리포트. 과목별 제출률, 맞은 문제, 점수, 선생님 코멘트가 있는 숙제, 한 줄 의견(S5)을 보여 준다.
- 주간은 일요일(월~일), 월간은 말일에 만들고 의견이 없어도 발행한다. 연결된 보호자의 동의가 있는 재원생만 만들고, 동의를 철회하면 다음 발행부터 만들지 않는다(이미 낸 것은 남는다). 기한이 마지막 날 22시(한국)까지인 숙제를 세고, 그 뒤가 기한이면 다음 리포트에 넣는다.
- 제출률은 제출 수 ÷ 출제 수다. 늦게 낸 숙제도 제출로 센다. 숫자는 발행 때 저장하며 뒤에 채점을 고쳐도 바뀌지 않는다.
- 만드는 함수는 `private.publish_reports(day)`이고 앱에서는 부를 수 없다. 마지막 날 22시부터 실행할 수 있고, 다시 실행해도 이미 있는 리포트와 의견을 건드리지 않는다. **예약 실행은 아직 켜지 않았다.**
- `study_reports.stats`: `{subjects: {math: {assigned, submitted, late, graded, questions, correct, earned, total}}, comments: [{id, title, subject, due_at}]}`. 최상위 `subject`는 S5가 리포트 전체의 과목으로 읽으므로 넣지 않는다.
- DB 변경은 `supabase/migrations/20261229120000_k8_reports.sql`이고 **S5와 K7 뒤에** 적용한다. `supabase/tests/k8_reports.sql`은 빈 시험 DB에서만 실행한다.
- 자동 발행은 `supabase/schedule/k8_reports_on.sql`로 켜고 `k8_reports_off.sql`로 끈다. 매일 한국 22:30에 돌며 최근 6일 안에 놓친 날을 채운다. 마이그레이션이 아니므로 허락받은 뒤 직접 실행한다. K8을 되돌릴 때는 먼저 끈다.

## 학부모 알림 (K6)

- 설치 안내는 모두에게, 알림은 학부모에게만 보인다. 홈 화면에 추가한 앱에서 ‘알림 켜기’를 눌렀을 때만 허용을 묻는다. 아이폰은 iOS 16.4 이상이 필요하다. 끄기는 `/family`에 있다. 알림이 안 되는 기기에는 제출 현황을 안내한다.
- 알림은 다섯 가지다: 숙제 제출(처음 낼 때만), 숙제 출제(S2), 코멘트(S4), 공지(S6), 리포트 발행(K8). 연결되고 동의한 재원생의 학부모가 받는다. 서버는 종류만 보내고 문구와 여는 화면은 `public/sw.js`에 고정돼 있다. 이름, 점수, 숙제 내용은 넣지 않는다.
- 흐름: 표에 저장 → 트리거가 `private.family_push_events`에 넣음 → `POST /api/push`가 꺼내서 보냄. 알림이 실패해도 원래 저장은 성공한다. 꺼낸 알림은 지우므로 재시도까지 실패하면 다시 가지 않고, 1시간이 지난 것은 버린다. 404·410을 받은 구독은 지운다.
- `/api/push`를 부르는 곳은 둘이다. 학생 앱은 제출 직후에 학부모 앱 주소로 부른다. 출제, 코멘트, 공지, 리포트는 DB가 부르며 **아직 켜지 않았다.** 켜기 전에는 1시간 안에 누군가 제출할 때만 함께 나간다. 허락받은 뒤 `supabase/schedule/k6_push_on.sql`로 켜고 `k6_push_off.sql`로 끈다. pg_net이 필요하다.
- 구독은 `private.family_push_devices`에 계정·기기별로 둔다. 로그아웃하면 지워지고 계정당 최근 5대까지다. `study_devices`는 운영 앱이 다른 키로 발송하는 표라 함께 쓰지 않는다.
- 키: `node scripts/push-keys.mjs`가 Vercel 학부모 프로젝트에 넣을 세 값과 DB에 등록할 SQL을 보여 준다. 저장소와 채팅에 붙여 넣지 않는다. 세 값이 없으면 화면은 ‘준비 중’으로 보이고 발송은 503이다. 키를 바꾸면 학부모가 알림을 다시 켜야 한다.
- DB 변경은 `supabase/migrations/20261229130000_k6_push.sql`이고 **K8 뒤에** 적용한다. `supabase/tests/k6_push.sql`과 `k6_wake.sql`은 빈 시험 DB에서만 실행한다.
- `/preview/setup`은 검수용 견본이다. 운영 배포에서는 404다.

## 학년별 화면 (K11)

- 학년은 `family_grades()`가 준다. 학생은 본인, 학부모는 연결되고 동의한 재원생 자녀의 id와 학년만 받는다. 함수가 없거나 실패하면 화면은 그대로 열리고 중학생 숙제 목록과 중·고등 리포트를 쓴다.
- 학년 글자는 `lib/stage.ts`의 `stageOf`가 네 종류로 바꾼다: 초1~3과 숫자 없는 초등은 저학년, 초4~6은 고학년, 중은 중학생, 고와 예비 고1은 고등. 읽을 수 없으면 중학생이다. 학년은 화면 모양만 고르고 권한과 관계없다.
- 숙제 목록만 네 가지다(`components/HomeworkLists.tsx`). 일정, 제출, 결과, 공지는 모든 학년이 같다. 남은 개수는 낼 수 있는 미제출 전체, 진행 막대는 이번 주(월~일, 서울)가 기한인 숙제다.
- 초등의 답 입력 숙제는 한 화면에 한 문제씩 푼다(`components/Solve.tsx`). 채점됐거나 닫힌 숙제와 사진 숙제는 원래 화면이다. 제출 호출은 `components/useSubmit.ts` 하나를 함께 쓴다. 쓰던 답은 저장하지 않으므로 도중에 닫으면 처음부터 다시 쓴다.
- 초등 자녀의 가장 최근 리포트는 문장, 큰 숫자, 막대로 보인다. 지난 리포트는 모든 학년이 같다.
- 견본은 `/preview/student/homework?grade=초3`, `/preview/parent/reports?grade=초3`처럼 학년 글자로 바꾼다. `due`(soon, late, both), `left=0`(모두 낸 화면)과 함께 쓸 수 있다. 운영 배포에서는 404다.
- DB 변경은 `supabase/migrations/20261230100000_k11_grades.sql`이고 **K8 뒤에** 적용한다. `supabase/tests/k11_grades.sql`은 빈 시험 DB에서만 실행한다.

## 과목별 로고 (K12)

- 로고는 세 가지다: 수학만 들으면 고친 11-2(흰 바탕), 영어만 들으면 고친 11-5(파란 바탕), 두 과목이거나 검정고시거나 모르면 고친 11-3(남색 바탕). 도형과 색은 `lib/logo.ts` 한 곳에 있고 화면은 `components/Logo.tsx`로 그린다.
- 과목은 `family_subjects()`가 준다. 학생은 본인, 학부모는 연결되고 동의한 재원생 자녀 모두의 과목을 모아 받는다. 끝난 수강은 뺀다. 앱에 검정고시 구분은 없다. 함수가 없거나 실패하면 11-3이다.
- 로그인 화면, 안내 화면, 운영실, 알림은 11-3이다.
- 홈 화면 아이콘은 설치할 때 정해진다. 그래서 설치 안내는 과목을 아는 로그인 뒤 첫 메뉴에만 있다. 설치한 뒤 과목이 바뀌면 앱을 지우고 다시 추가해야 확실하다.
- 설치용 PNG 12개는 `npx tsx scripts/icons.mts`로 다시 만든다. maskable은 휴대폰이 가장자리를 잘라도 글자가 남게 작게 그린다.
- DB 변경은 `supabase/migrations/20261230200000_k12_subjects.sql`(함수 하나)이고 **K11 뒤에** 적용한다. `supabase/tests/k12_subjects.sql`은 빈 시험 DB에서만 실행한다.
- 견본은 `/preview/student/homework?subject=math`, `english`로 바꾼다.
