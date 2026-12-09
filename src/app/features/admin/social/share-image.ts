import { ImageRef } from '../../../core/models/content';

export type ShareSize = 'og' | 'square' | 'story';

export const SHARE_SIZES: Record<
  ShareSize,
  { width: number; height: number; label: string; use: string }
> = {
  og: {
    width: 1200,
    height: 630,
    label: 'Link preview',
    use: 'Facebook, X and LinkedIn link cards',
  },
  square: { width: 1080, height: 1080, label: 'Square', use: 'Instagram and Facebook feed posts' },
  story: {
    width: 1080,
    height: 1920,
    label: 'Story',
    use: 'Instagram and Facebook stories, Pinterest pins',
  },
};

export interface ShareImageData {
  title: string;
  category: string;
  siteName: string;
  hero: ImageRef | null;
}

/** Brand colour (always the light-theme one, so images look the same whoever makes them) and the site's fonts. */
export interface ShareTheme {
  primary: string;
  onPrimary: string;
  headline: string;
  body: string;
}

export function readTheme(doc: Document): ShareTheme {
  const css = getComputedStyle(doc.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    primary: '#c2410c',
    onPrimary: '#ffffff',
    headline: v('--font-headline', 'Georgia, serif'),
    body: v('--font-body', 'system-ui, sans-serif'),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // without CORS the canvas couldn't be exported
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The hero image couldn’t be loaded.'));
    img.src = src;
  });
}

/** Draws `img` to fill the box, cropping around the focal point (like object-fit: cover). */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  focal = { x: 50, y: 50 },
): void {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = Math.min(
    Math.max(0, (img.naturalWidth * focal.x) / 100 - sw / 2),
    img.naturalWidth - sw,
  );
  const sy = Math.min(
    Math.max(0, (img.naturalHeight * focal.y) / 100 - sh / 2),
    img.naturalHeight - sh,
  );
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
}

/** Breaks text into lines that fit; the last allowed line ends with "…" if text is left over. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = words[i]!;
    if (lines.length === maxLines) {
      let last = lines[maxLines - 1]!;
      while (last && ctx.measureText(`${last}…`).width > maxWidth)
        last = last.replace(/\s*\S+$/, '');
      lines[maxLines - 1] = `${last}…`;
      return lines;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Renders one share image. Throws if the hero image can't be used (e.g. no CORS on its host). */
export async function renderShareImage(
  size: ShareSize,
  data: ShareImageData,
  theme: ShareTheme,
  doc: Document,
): Promise<Blob> {
  const { width: w, height: h } = SHARE_SIZES[size];
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const titleSize = { og: 64, square: 80, story: 96 }[size];
  const pad = { og: 64, square: 80, story: 96 }[size];
  await Promise.all([
    doc.fonts.load(`600 ${titleSize}px ${theme.headline}`),
    doc.fonts.load(`600 28px ${theme.body}`),
  ]).catch(() => undefined);

  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, w, h);
  if (data.hero?.src) drawCover(ctx, await loadImage(data.hero.src), w, h, data.hero.focal);

  // Darken the lower part so white text stays readable on any photo.
  const fade = ctx.createLinearGradient(0, h * (size === 'og' ? 0.15 : 0.35), 0, h);
  fade.addColorStop(0, 'rgba(12,10,9,0)');
  fade.addColorStop(0.55, 'rgba(12,10,9,0.72)');
  fade.addColorStop(1, 'rgba(12,10,9,0.92)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);

  // From the bottom up: site name, title, category.
  const maxWidth = w - pad * 2;
  let y = h - pad;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${Math.round(titleSize * 0.42)}px ${theme.body}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(data.siteName.toUpperCase(), pad, y);
  ctx.fillStyle = theme.primary;
  ctx.fillRect(pad, y - titleSize * 0.42 - 22, 56, 5);
  y -= titleSize * 0.42 + 56;

  ctx.font = `600 ${titleSize}px ${theme.headline}`;
  ctx.fillStyle = '#ffffff';
  const lines = wrap(ctx, data.title, maxWidth, size === 'og' ? 3 : 5);
  const lineHeight = Math.round(titleSize * 1.12);
  for (let i = lines.length - 1; i >= 0; i--) {
    ctx.fillText(lines[i]!, pad, y);
    y -= lineHeight;
  }

  if (data.category) {
    const label = data.category.toUpperCase();
    const fs = Math.round(titleSize * 0.36);
    ctx.font = `700 ${fs}px ${theme.body}`;
    const tw = ctx.measureText(label).width;
    const ph = fs * 1.9;
    const top = y - ph + fs * 0.35;
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.roundRect(pad, top, tw + fs * 1.6, ph, ph / 2);
    ctx.fill();
    ctx.fillStyle = theme.onPrimary;
    ctx.fillText(label, pad + fs * 0.8, top + ph / 2 + fs * 0.36);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image couldn’t be created.'))),
      // JPEG: Instagram takes nothing else, and it keeps photos small.
      'image/jpeg',
      0.92,
    ),
  );
}
