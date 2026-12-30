// 설치용 아이콘 12개를 lib/logo.ts의 도형과 색으로 다시 만든다: npx tsx scripts/icons.mts
import sharp from 'sharp';
import {iconPath, letters, logos, type LogoKind} from '../lib/logo';

const files = [['180', 180, 1], ['192', 192, 1], ['512', 512, 1], ['maskable-512', 512, 0.85]] as const;
for (const kind of Object.keys(logos) as LogoKind[]) for (const [name, size, scale] of files) {
  // maskable은 휴대폰이 가장자리를 둥글게 자르므로 글자를 줄여 가운데 80% 원 안에 넣는다.
  const move = 500 * (1 - scale), {back, ink} = logos[kind];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="${size}" height="${size}">
    <rect width="1000" height="1000" fill="${back}"/>
    <g fill="${ink}" transform="translate(${move} ${move}) scale(${scale})">${letters.map(d => `<path d="${d}"/>`).join('')}</g></svg>`;
  await sharp(Buffer.from(svg)).removeAlpha().png({compressionLevel: 9}).toFile('public' + iconPath(kind, name));
}
