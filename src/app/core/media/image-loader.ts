import { IMAGE_LOADER, ImageLoaderConfig } from '@angular/common';
import { Provider } from '@angular/core';

const OBJECT_PATH = '/storage/v1/object/public/';
const RENDER_PATH = '/storage/v1/render/image/public/';

/**
 * Responsive images from the Supabase "media" bucket.
 *
 * Supabase can resize on the fly (Pro plan: Storage → Image transformations). With it on, every
 * NgOptimizedImage gets a srcset of resized WebP copies; other hosts are passed through untouched.
 */
export function supabaseImageLoader(config: ImageLoaderConfig): string {
  const { src, width } = config;
  if (!width || !src.includes(OBJECT_PATH)) return src;
  const url = new URL(src.replace(OBJECT_PATH, RENDER_PATH));
  url.searchParams.set('width', String(width));
  url.searchParams.set('quality', '75');
  url.searchParams.set('resize', 'contain');
  return url.toString();
}

/** Off until image transformations are enabled on the Supabase project. */
export const IMAGE_TRANSFORMS_ENABLED = false;

export function provideImageLoader(): Provider[] {
  return IMAGE_TRANSFORMS_ENABLED ? [{ provide: IMAGE_LOADER, useValue: supabaseImageLoader }] : [];
}
