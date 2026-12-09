import { Pipe, PipeTransform } from '@angular/core';

import { ImageRef } from '../../core/models/content';

/** An image's focal point (set in the media library) as CSS object-position, so crops keep the subject. */
@Pipe({ name: 'objectPosition' })
export class ObjectPositionPipe implements PipeTransform {
  transform(image: Pick<ImageRef, 'focal'> | null | undefined): string | null {
    const f = image?.focal;
    return f ? `${f.x}% ${f.y}%` : null;
  }
}
