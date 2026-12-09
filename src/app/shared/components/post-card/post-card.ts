import { DatePipe, NgOptimizedImage } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PostSummary } from '../../../core/models/content';
import { ReadTimePipe } from '../../pipes/read-time.pipe';
import { CategoryChip } from '../category-chip/category-chip';
import { Icon } from '../icon/icon';
import { ObjectPositionPipe } from '../../pipes/object-position.pipe';

/**
 * Post teaser. The headline link stretches over the whole card (one tab stop, whole card clickable)
 * while the category chip stays its own link above it.
 *
 * - `grid`: image on top (latest posts, related posts)
 * - `list`: image on the left (tag archive, search results)
 */
@Component({
  selector: 'app-post-card',
  imports: [ObjectPositionPipe, NgOptimizedImage, RouterLink, DatePipe, ReadTimePipe, CategoryChip, Icon],
  templateUrl: './post-card.html',
  host: { class: 'block h-full' },
})
export class PostCard {
  readonly post = input.required<PostSummary>();
  readonly layout = input<'grid' | 'list'>('grid');
  /** Heading level for the title, so the page outline stays correct. */
  readonly headingLevel = input<2 | 3>(3);
  /** Load the image eagerly with high priority (first card above the fold). */
  readonly priority = input(false);
}
