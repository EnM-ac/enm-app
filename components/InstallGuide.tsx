export default function InstallGuide({open, parent = false}: {open?: boolean; parent?: boolean}) {
  return <details className="install" open={open}>
    <summary>홈 화면에 앱으로 추가하기</summary>
    <p><b>아이폰</b> Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.{parent && ' 알림은 iOS 16.4 이상에서 받을 수 있어요.'}</p>
    <p><b>갤럭시 Chrome</b> 오른쪽 위 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요.</p>
    <p><b>갤럭시 삼성 인터넷</b> 아래 메뉴에서 ‘현재 페이지 추가’를 누르고 ‘홈 화면’을 선택하세요.</p>
    <p>추가한 뒤에는 홈 화면의 EnM을 여세요. 로그인 화면이 나오면 한 번 더 로그인해 주세요.</p>
    {parent && <p>숙제 제출 알림은 홈 화면에 추가한 앱을 열어야 켤 수 있어요.</p>}
  </details>;
}
