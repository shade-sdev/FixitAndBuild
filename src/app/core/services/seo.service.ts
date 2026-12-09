import { DOCUMENT } from '@angular/common';
import { REQUEST, Service, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

import { SiteSettingsService } from './site-settings.service';

export interface PageSeo {
  /** Page title without the brand suffix. Omit on the home page. */
  title?: string;
  description?: string;
  /** Root-relative path (plus query when it identifies the page) for the canonical URL. */
  path: string;
  image?: { src: string; alt: string; width?: number; height?: number } | null;
  type?: 'website' | 'article';
  /** Keep the page out of search results (404s, search results, backoffice). */
  noindex?: boolean;
  article?: {
    publishedTime: string;
    modifiedTime: string;
    section: string;
    tags: string[];
    author: string;
  };
  /** schema.org structured data, rendered as one JSON-LD script. */
  jsonLd?: object[] | null;
  /** rel=prev / rel=next for paginated lists. */
  prev?: string | null;
  next?: string | null;
}

const ARTICLE_TAGS = ['article:published_time', 'article:modified_time', 'article:section', 'article:author'];

/**
 * Keeps the head tags search engines and link previews read in step with the current page.
 * Runs during server rendering too, so crawlers that don't execute JavaScript (Facebook,
 * LinkedIn, WhatsApp) get complete Open Graph tags.
 */
@Service()
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly meta = inject(Meta);
  private readonly titleService = inject(Title);
  /** Current site settings (name, tagline, share image…). */
  readonly site = inject(SiteSettingsService).settings;

  get origin(): string {
    if (this.request) return new URL(this.request.url).origin;
    return this.document.location?.origin ?? '';
  }

  absolute(pathOrUrl: string): string {
    return new URL(pathOrUrl, this.origin + '/').href;
  }

  set(page: PageSeo): void {
    const SITE = this.site();
    const title = page.title ? `${page.title} — ${SITE.name}` : `${SITE.name} — ${SITE.tagline}`;
    const description = page.description?.trim() || SITE.description;
    const url = this.absolute(page.path);
    const image = page.image ?? { src: SITE.defaultShareImage, alt: SITE.name, width: 1200, height: 630 };

    this.titleService.setTitle(title);
    this.tag('name', 'description', description);
    this.tag('name', 'robots', page.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large');

    this.tag('property', 'og:site_name', SITE.name);
    this.tag('property', 'og:locale', 'en_US');
    this.tag('property', 'og:title', page.title ?? SITE.name);
    this.tag('property', 'og:description', description);
    this.tag('property', 'og:type', page.type ?? 'website');
    this.tag('property', 'og:url', url);
    this.tag('property', 'og:image', this.absolute(image.src));
    this.tag('property', 'og:image:alt', image.alt);
    this.optionalTag('property', 'og:image:width', image.width?.toString());
    this.optionalTag('property', 'og:image:height', image.height?.toString());

    this.tag('name', 'twitter:card', 'summary_large_image');
    this.tag('name', 'twitter:title', page.title ?? SITE.name);
    this.tag('name', 'twitter:description', description);
    this.tag('name', 'twitter:image', this.absolute(image.src));

    this.articleTags(page.article);
    this.link('canonical', page.noindex ? null : url);
    this.link('prev', page.prev ? this.absolute(page.prev) : null);
    this.link('next', page.next ? this.absolute(page.next) : null);
    this.jsonLd(page.noindex ? null : (page.jsonLd ?? null));
  }

  private articleTags(article: PageSeo['article']): void {
    ARTICLE_TAGS.forEach((key) => this.meta.removeTag(`property="${key}"`));
    this.meta.getTags('property="article:tag"').forEach((el) => el.remove());
    if (!article) return;
    this.tag('property', 'article:published_time', article.publishedTime);
    this.tag('property', 'article:modified_time', article.modifiedTime);
    this.tag('property', 'article:section', article.section);
    this.tag('property', 'article:author', article.author);
    article.tags.forEach((t) => this.meta.addTag({ property: 'article:tag', content: t }));
  }

  private tag(attr: 'name' | 'property', key: string, content: string): void {
    this.meta.updateTag({ [attr]: key, content }, `${attr}="${key}"`);
  }

  private optionalTag(attr: 'name' | 'property', key: string, content: string | undefined): void {
    if (content) this.tag(attr, key, content);
    else this.meta.removeTag(`${attr}="${key}"`);
  }

  private link(rel: 'canonical' | 'prev' | 'next', href: string | null): void {
    let link = this.document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', rel);
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private jsonLd(data: object[] | null): void {
    const id = 'seo-jsonld';
    let script = this.document.getElementById(id);
    if (!data?.length) {
      script?.remove();
      return;
    }
    if (!script) {
      script = this.document.createElement('script');
      script.id = id;
      script.setAttribute('type', 'application/ld+json');
      this.document.head.appendChild(script);
    }
    const graph = { '@context': 'https://schema.org', '@graph': data };
    // "<" escaped so post text can never close the script element.
    script.textContent = JSON.stringify(graph).replace(/</g, '\\u003c');
  }
}
