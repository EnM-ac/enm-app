import Card from './Card';

export default function Notice({title, body, retry = false}: {title: string; body: string; retry?: boolean}) {
  return <Card title={title}>
    <p>{body}</p>
    {retry && <a className="button" href="/">다시 열기</a>}
    <form action="/auth/signout" method="post"><button className="plain">로그아웃</button></form>
  </Card>;
}
