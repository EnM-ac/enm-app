// 알림용 키를 새로 만들어 이 화면에만 보여 준다. 파일로 저장하지 않는다.
// 다시 만들어 바꾸면 이미 켠 학부모는 모두 앱에서 알림을 다시 켜야 한다.
import {createHash, randomBytes} from 'node:crypto';
import webpush from 'web-push';

const {publicKey, privateKey} = webpush.generateVAPIDKeys();
const token = randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(token).digest('hex');
console.log(`1) Vercel → enm-app → Settings → Environment Variables에 넣을 값 (Production과 Preview에 같은 값)

FAMILY_VAPID_PUBLIC=${publicKey}
FAMILY_VAPID_PRIVATE=${privateKey}
FAMILY_PUSH_TOKEN=${token}

2) K6을 적용한 뒤 Supabase SQL Editor에서 한 번 실행할 문장 (해시라서 원래 값은 알 수 없음)

insert into private.family_push_config(token_sha256) values('${hash}')
  on conflict (singleton) do update set token_sha256=excluded.token_sha256;

앞의 세 값은 채팅, 볼트, 저장소에 붙여 넣지 않는다.`);
