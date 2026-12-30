import {consentItems} from '@/lib/consent';
import {childItems, purpose, refusal, type Operator} from '@/lib/policy';

/** 자녀 개인정보 동의. 알려야 할 네 가지를 체크박스 바로 위에 보여 주고, 미리 체크해 두지 않는다. */
export default function Consent({operator}: {operator: Operator}) {
  return <fieldset className="consent">
    <legend>자녀 개인정보 수집·이용 동의</legend>
    <dl>
      <dt>이용 목적</dt><dd>{purpose}</dd>
      <dt>수집 항목</dt><dd>{childItems.join(' / ')}</dd>
      <dt>보유 기간</dt><dd>{operator.retention}. 다만 수납 기록은 법령에 따라 세금 신고기한이 지난 날부터 5년 동안 보관해요.</dd>
      <dt>거부할 권리</dt><dd>{refusal}</dd>
    </dl>
    {consentItems.map(item => <label key={item.id} className="check">
      <input type="checkbox" name="consent" value={item.id} required/>{item.label}
    </label>)}
    <a className="plain" href="/privacy" target="_blank">개인정보 처리방침 보기</a>
  </fieldset>;
}
