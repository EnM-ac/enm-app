import type {NextConfig} from 'next';

const config: NextConfig = {
  turbopack: {root: process.cwd()},
  poweredByHeader: false,
  // next dev가 AGENTS.md를 고쳐 CLAUDE.md와 달라지는 것을 막는다.
  agentRules: false,
  // 아이콘과 설치 정보가 늦게 붙지 않고 처음부터 head에 있게 한다. 휴대폰은 이것으로 홈 화면 아이콘을 정한다.
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      {source: '/:path*', headers: [
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
        {key: 'X-Frame-Options', value: 'DENY'},
      ]},
      {source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate'}]},
    ];
  },
};
export default config;
