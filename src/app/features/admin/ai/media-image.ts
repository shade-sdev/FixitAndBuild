import { MediaItem } from '../../../core/models/admin';
import { ImageRef } from '../../../core/models/content';
import { MEDIA_ACCEPT } from '../../../core/services/media-upload.service';

/** Image types the media library takes. */
export const IMAGE_ACCEPT = MEDIA_ACCEPT.split(',')
  .filter((t) => t.startsWith('image/'))
  .join(',');

/** A library file as a post image (alt, caption, credit and focal point carried over). */
export function imageFromMedia(item: MediaItem): ImageRef {
  const image: ImageRef = { src: item.url, alt: item.alt };
  if (item.width && item.height) {
    image.width = item.width;
    image.height = item.height;
  }
  if (item.caption) image.caption = item.caption;
  if (item.credit) image.credit = item.credit;
  if (item.focal.x !== 50 || item.focal.y !== 50) image.focal = item.focal;
  return image;
}
