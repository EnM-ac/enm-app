/** 로그인·안내 화면이 함께 쓰는 가운데 카드. */
export default function Card({title, children}: {title: string; children: React.ReactNode}) {
  return <main className="center"><section className="card">
    <img src="/icon-192.png" width={56} height={56} alt=""/>
    <h1>{title}</h1>
    {children}
  </section></main>;
}
