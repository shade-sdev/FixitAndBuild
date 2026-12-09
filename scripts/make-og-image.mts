/**
 * Renders public/og-default.png (1200×630): the share image used when a page has none of its own.
 *
 *   pnpm og-image
 *
 * Uses installed system fonts (Georgia / Segoe UI on Windows, their usual fallbacks elsewhere).
 */
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';

const W = 1200;
const H = 630;

// Lucide "hammer", the same mark as the favicon.
const hammer = `
  <path d="m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9"/>
  <path d="m18 15 4-4"/>
  <path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M48 0H0V48" fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="#0E0F11"/>
  <rect width="${W}" height="${H}" fill="url(#grid)"/>
  <rect x="0" y="0" width="16" height="${H}" fill="#C2410C"/>

  <g transform="translate(96 96)">
    <rect width="88" height="88" rx="16" fill="#C2410C"/>
    <g transform="translate(20 20) scale(2)" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${hammer}</g>
  </g>

  <text x="96" y="330" font-family="Georgia, 'Times New Roman', serif" font-size="104" font-weight="700" fill="#FAFAF7">Fix It &amp; Build</text>
  <text x="96" y="404" font-family="'Segoe UI', Inter, Arial, sans-serif" font-size="34" fill="#C9CCD1">Practical repairs, honest tool reviews</text>
  <text x="96" y="450" font-family="'Segoe UI', Inter, Arial, sans-serif" font-size="34" fill="#C9CCD1">and thoughtful weekend builds.</text>

  <rect x="96" y="508" width="300" height="2" fill="#C2410C"/>
  <text x="96" y="552" font-family="Consolas, 'JetBrains Mono', monospace" font-size="22" letter-spacing="3" fill="#F97316">REPAIRS · REVIEWS · BUILDS</text>
</svg>`;

const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Georgia' } }).render().asPng();
writeFileSync(new URL('../public/og-default.png', import.meta.url), png);
console.log(`public/og-default.png written (${png.length} bytes)`);
