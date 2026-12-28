export type ConsentForm = {version: string; items: {id: string; label: string}[]};

/**
 * 보호자 동의 문구는 K3에서 채운다. null이면 가입 버튼이 켜지지 않는다.
 * 서버도 동의가 없는 가입을 거절한다(family 'join').
 */
export const consentForm: ConsentForm | null = null;
