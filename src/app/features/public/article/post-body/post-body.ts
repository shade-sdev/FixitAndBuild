import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { Block, PostAds } from '../../../../core/models/content';
import { TocEntry, placeAds } from '../../../../core/content/post-layout';
import { isAffiliateLink } from '../../../../core/content/stores';
import { AdSlot } from '../../../../shared/components/ad-slot/ad-slot';
import { Icon } from '../../../../shared/components/icon/icon';
import { InlineText } from '../../../../shared/components/inline-text/inline-text';
import { CalloutBlock } from '../blocks/callout-block';
import { CodeBlock } from '../blocks/code-block';
import { GalleryBlock } from '../blocks/gallery-block';
import { VideoBlock } from '../blocks/video-block';
import { TableOfContents } from '../table-of-contents/table-of-contents';
import { ObjectPositionPipe } from '../../../../shared/pipes/object-position.pipe';

/**
 * Renders a post's blocks in order. Expects headings to already carry ids (withHeadingIds).
 * In-article ads are placed here (placeAds) so every renderer — site, preview, editor — agrees.
 */
@Component({
  selector: 'app-post-body',
  imports: [ObjectPositionPipe, NgOptimizedImage, AdSlot, Icon, InlineText, CalloutBlock, CodeBlock, GalleryBlock, VideoBlock, TableOfContents],
  templateUrl: './post-body.html',
  host: { class: 'flex flex-col gap-gutter-lg text-body-article' },
})
export class PostBody {
  readonly blocks = input.required<Block[]>();
  readonly ads = input<PostAds>();
  /** When given (and it has 2+ entries), a collapsible table of contents is shown before the first heading. */
  readonly toc = input<TocEntry[]>([]);

  protected readonly items = computed(() => {
    let adIndex = 0;
    // Block titles (list, table, checklist…) sit one level below the section they're in:
    // h2 before the first heading, h3 under an h2, h4 under an h3. Keeps the outline valid.
    let level = 2;
    return placeAds(this.blocks(), this.ads()).map((block) => {
      if (block.type === 'heading') level = block.level + 1;
      return { block, level, adPosition: block.type === 'ad' ? adIndex++ : 0 };
    });
  });

  protected readonly tocIndex = computed(() =>
    this.toc().length > 1 ? this.items().findIndex((i) => i.block.type === 'heading') : -1,
  );

  /** Product cards, or shop/affiliate links in the text: show the disclosure (FTC, ASA, Amazon Associates). */
  protected readonly hasAffiliateLinks = computed(() => {
    const blocks = this.blocks();
    if (blocks.some((b) => b.type === 'product')) return true;
    const links = JSON.stringify(blocks).matchAll(/\]\((https?:\/\/[^)\s"]+)\)/g);
    return [...links].some((m) => isAffiliateLink(m[1]!));
  });

  protected stars(rating: number): boolean[] {
    return Array.from({ length: 5 }, (_, i) => i < Math.round(rating));
  }
}
