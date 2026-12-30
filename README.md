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
