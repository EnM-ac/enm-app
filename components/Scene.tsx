/** 저학년 숙제 목록의 풍경과 연필 캐릭터. 풍경의 낮·밤 색은 globals.css의 .scene 변수가 정한다. */
export const Scene = () => <svg className="scene" viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <rect width="390" height="250" fill="var(--sky)"/>
  <circle cx="322" cy="58" r="26" fill="var(--sun)"/>
  <g fill="var(--cloud)"><ellipse cx="82" cy="62" rx="38" ry="15"/><ellipse cx="104" cy="52" rx="24" ry="15"/><ellipse cx="238" cy="38" rx="28" ry="10"/></g>
  <path d="M0 190Q100 128 210 178T390 158V250H0z" fill="var(--hill)"/>
  <path d="M0 216Q130 172 250 210T390 200V250H0z" fill="var(--grass)"/>
  <ellipse cx="196" cy="219" rx="46" ry="7" fill="var(--shade)"/>
  <g transform="rotate(-5 196 150)">
    <rect x="166" y="88" width="60" height="104" fill="#ffc93c"/><rect x="206" y="88" width="20" height="104" fill="#f0b020"/>
    <path d="M166 90V76q0-22 30-22t30 22v14z" fill="#ff8f8f"/><rect x="164" y="84" width="64" height="11" rx="3" fill="#c9d3dc"/>
    <path d="M166 191l30 29 30-29z" fill="#f6dcb4"/><path d="M185 209l11 11 11-11q-11-6-22 0z" fill="#3b3b3b"/>
    <circle cx="183" cy="128" r="5.5" fill="#2b2b2b"/><circle cx="209" cy="128" r="5.5" fill="#2b2b2b"/>
    <path d="M186 142q10 11 20 0" fill="none" stroke="#2b2b2b" strokeWidth="4" strokeLinecap="round"/>
    <path d="M166 150q-22-4-26-24M226 150q20-8 26-28" fill="none" stroke="#f0b020" strokeWidth="8" strokeLinecap="round"/>
  </g>
</svg>;
