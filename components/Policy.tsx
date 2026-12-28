import {childItems, purpose, type Operator} from '@/lib/policy';

const undecided = '(정하는 중)';

/** 개인정보 처리방침 본문. 항목은 실제 DB 표와 로그인 기능에서 뽑았다. 표가 늘면 함께 고친다. */
export default function Policy({operator}: {operator: Operator | null}) {
  const name = operator?.name ?? undecided;
  const contact = operator?.contact ?? undecided;
  const retention = operator?.retention ?? undecided;
  return <article className="policy">
    <p>{name}은(는) EnM 학생·학부모 앱을 운영하며 아래와 같이 개인정보를 처리합니다.</p>

    <h2>1. 처리 목적</h2>
    <p>{purpose}. 다른 목적으로는 쓰지 않습니다.</p>

    <h2>2. 처리하는 항목</h2>
    <ul>
      <li><b>학생</b> (보호자 동의를 받아 처리): {childItems.join(', ')}</li>
      <li><b>학부모</b> (서비스 제공에 필요해 처리): 이메일, 비밀번호(암호화해 저장), 연결된 자녀, 동의한 시각과 항목. 선생님이 등록한 경우 이름과 연락처</li>
      <li><b>자동으로 생기는 정보</b>: 로그인 시각, 접속 주소(IP), 브라우저 종류, 알림을 켠 경우 기기의 알림 주소</li>
    </ul>
    <p>가입할 때 입력한 자녀 이름은 등록된 이름과 같은지만 확인하고 따로 저장하지 않습니다.</p>

    <h2>3. 학생 실명을 볼 수 있는 사람</h2>
    <p>관리자와 선생님, 연결된 학부모만 볼 수 있습니다. 학생 화면에는 닉네임이나 학생 코드가 보입니다.</p>

    <h2>4. 보유 기간과 파기</h2>
    <p>{retention} 보관한 뒤 복구할 수 없게 지웁니다. 법령에서 더 오래 보관하도록 정한 정보는 그 기간 동안 따로 보관합니다.</p>

    <h2>5. 제3자 제공</h2>
    <p>개인정보를 다른 회사나 사람에게 제공하지 않습니다.</p>

    <h2>6. 처리 위탁</h2>
    <ul>
      <li>Supabase: 데이터베이스, 로그인, 파일 보관 (서울 리전)</li>
      <li>Vercel: 앱 화면 제공 (서울 리전)</li>
    </ul>

    <h2>7. 학생과 보호자의 권리</h2>
    <p>개인정보를 열람하거나 고치고, 지우거나 처리를 멈추도록 요청할 수 있습니다. 동의도 언제든 철회할 수 있습니다. 아래 문의처로 요청해 주세요. 동의를 철회하면 학생 코드 로그인이 중단됩니다.</p>

    <h2>8. 쿠키</h2>
    <p>로그인을 유지하는 데 필요한 쿠키만 씁니다. 브라우저에서 쿠키를 막을 수 있지만, 그러면 로그인할 수 없습니다. 광고나 방문 분석 쿠키는 쓰지 않습니다.</p>

    <h2>9. 안전성 확보 조치</h2>
    <p>전송 구간을 암호화하고, 로그인한 계정의 역할에 따라 볼 수 있는 정보를 나눕니다.</p>

    <h2>10. 문의처</h2>
    <p>{contact}</p>
  </article>;
}
