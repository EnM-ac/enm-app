import {operator} from './policy';

export type ConsentForm = {version: string; items: {id: string; label: string}[]};

/** DB의 private.consent_version()·consent_items()와 같아야 한다. 다르면 tests/family.test.ts가 실패한다. */
export const consentVersion = '2027-01-v1';
export const consentItemIds = ['guardian', 'child_data'] as const;

const labels: Record<(typeof consentItemIds)[number], string> = {
  guardian: '저는 이 학생의 법정대리인(부모님 등 보호자)이에요. (필수)',
  child_data: '자녀의 개인정보 수집·이용에 동의해요. (필수)',
};

export const consentItems = consentItemIds.map(id => ({id, label: labels[id]}));

/** 운영 정보가 정해지기 전에는 null이라 가입 버튼이 켜지지 않는다. */
export const consentForm: ConsentForm | null = operator && {version: consentVersion, items: consentItems};
