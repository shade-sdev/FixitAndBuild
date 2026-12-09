import { Crumb } from '../../shared/components/breadcrumbs/breadcrumbs';
import { PostDetail, PostSummary } from '../models/content';
import { SiteSettings } from '../models/settings';
import { stripInline } from './inline-markdown';

/** schema.org JSON-LD builders. `abs` turns a root-relative path into an absolute URL. */
type Abs = (path: string) => string;

export function organizationLd(abs: Abs, site: SiteSettings): object {
  return {
    '@type': 'Organization',
    '@id': abs('/#organization'),
    name: site.name,
    url: abs('/'),
    logo: { '@type': 'ImageObject', url: abs(site.logo) },
    sameAs: site.social.map((s) => s.url),
  };
}

export function websiteLd(abs: Abs, site: SiteSettings): object {
  return {
    '@type': 'WebSite',
    '@id': abs('/#website'),
    name: site.name,
    url: abs('/'),
    publisher: { '@id': abs('/#organization') },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: abs('/search?q={search_term_string}') },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function breadcrumbLd(abs: Abs, crumbs: Crumb[], currentPath: string): object {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      item: abs(c.link ?? currentPath),
    })),
  };
}

export function itemListLd(abs: Abs, posts: PostSummary[]): object {
  return {
    '@type': 'ItemList',
    itemListElement: posts.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/posts/${p.slug}`) })),
  };
}

/** BlogPosting for every post, plus HowTo when the post has steps, plus FAQPage when it has an FAQ. */
export function articleLd(abs: Abs, post: PostDetail): object[] {
  const url = abs(`/posts/${post.slug}`);
  const image = abs(post.seo?.ogImage ?? post.hero.src);
  const author = {
    '@type': 'Person',
    name: post.author.name,
    url: abs(`/author/${post.author.slug}`),
  };

  const graph: object[] = [
    {
      '@type': 'BlogPosting',
      '@id': `${url}#article`,
      mainEntityOfPage: url,
      headline: post.title,
      description: post.seo?.description ?? post.excerpt,
      image: [image],
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
      author,
      publisher: { '@id': abs('/#organization') },
      articleSection: post.category.name,
      keywords: post.tags.map((t) => t.name).join(', '),
    },
  ];

  const steps = post.blocks.find((b) => b.type === 'steps');
  if (steps && post.seo?.schemaType === 'HowTo') {
    const tools = post.blocks.find((b) => b.type === 'checklist');
    graph.push({
      '@type': 'HowTo',
      name: post.title,
      description: post.excerpt,
      image,
      totalTime: `PT${post.readMinutes}M`,
      ...(tools ? { tool: tools.items.map((t) => ({ '@type': 'HowToTool', name: stripInline(t) })) } : {}),
      step: steps.steps.map((s, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        name: s.title,
        text: stripInline(s.text),
        url: `${url}#steps`,
        ...(s.image ? { image: abs(s.image.src) } : {}),
      })),
    });
  }

  const faq = post.blocks.find((b) => b.type === 'faq');
  if (faq?.items.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faq.items.map((q) => ({
        '@type': 'Question',
        name: q.question,
        acceptedAnswer: { '@type': 'Answer', text: stripInline(q.answer) },
      })),
    });
  }

  return graph;
}
