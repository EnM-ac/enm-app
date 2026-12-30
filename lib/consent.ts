export type ConsentForm = {version: string; items: {id: string; label: string}[]};

/** DB의 private.consent_version()·consent_items()와 같아야 한다. 다르면 tests/family.test.ts가 실패한다. */
export const consentVersion = '2027-01-v1';
export const consentItemIds = ['guardian', 'child_data'] as const;

/** 보호자 동의 문구는 K3에서 채운다. null이면 가입 버튼이 켜지지 않는다. */
export const consentForm: ConsentForm | null = null;
