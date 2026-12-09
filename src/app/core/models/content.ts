/**
 * Content model for posts.
 *
 * A post body is an ordered list of typed blocks. This is the single format used everywhere:
 * the AI produces it (see docs/content-format.md), the backoffice editor edits it, Supabase
 * stores it as JSON, and the public article page renders it block by block.
 *
 * Text fields marked "inline" accept a tiny, safe subset of Markdown:
 *   **bold**, *italic*, `code`, [link text](https://url)
 * Nothing else is interpreted, and HTML is never rendered.
 */

export type CategoryTone = 'diy' | 'home' | 'tech' | 'tools' | 'build' | 'guides';

export interface Category {
  slug: string;
  name: string;
  description: string;
  /** Chip colour family from the design system. */
  tone: CategoryTone;
  cover?: ImageRef;
}

export interface Author {
  slug: string;
  name: string;
  role: string;
  bio: string;
  avatar: ImageRef;
  social?: Partial<Record<'x' | 'facebook' | 'instagram' | 'linkedin' | 'youtube' | 'website', string>>;
}

export interface ImageRef {
  /** Absolute URL or storage path. */
  src: string;
  /** Required: describes the image for screen readers and search engines. */
  alt: string;
  caption?: string;
  credit?: string;
  width?: number;
  height?: number;
  /** Point of interest in % (0–100), kept in view when the image is cropped. Default centre. */
  focal?: { x: number; y: number };
}

/** Inline-formatted text (see file header). */
export type InlineText = string;

export interface ParagraphBlock {
  type: 'paragraph';
  text: InlineText;
  /** Large first letter; used on the opening paragraph. */
  dropCap?: boolean;
}

export interface HeadingBlock {
  type: 'heading';
  level: 2 | 3;
  text: string;
  /** Anchor id; generated from the text when missing. */
  id?: string;
}

export interface ImageBlock {
  type: 'image';
  image: ImageRef;
  /** content = reading column, wide = breaks out of it. */
  layout?: 'content' | 'wide';
}

export interface GalleryBlock {
  type: 'gallery';
  images: ImageRef[];
  caption?: string;
}

export interface VideoBlock {
  type: 'video';
  /** YouTube watch/share URL, or a direct video file URL. */
  url: string;
  title: string;
  poster?: ImageRef;
  caption?: string;
  /** "06:18" */
  duration?: string;
}

export interface QuoteBlock {
  type: 'quote';
  text: string;
  cite?: string;
}

export type CalloutVariant = 'tip' | 'warning' | 'danger' | 'note';

export interface CalloutBlock {
  type: 'callout';
  variant: CalloutVariant;
  text: InlineText;
  title?: string;
}

export interface ListBlock {
  type: 'list';
  style: 'bullet' | 'numbered';
  items: InlineText[];
  title?: string;
}

export interface ChecklistBlock {
  type: 'checklist';
  title: string;
  items: InlineText[];
}

export interface KeyTakeawaysBlock {
  type: 'keyTakeaways';
  title?: string;
  items: InlineText[];
}

export interface StepsBlock {
  type: 'steps';
  title?: string;
  steps: { title: string; text: InlineText; image?: ImageRef }[];
}

export interface TableBlock {
  type: 'table';
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface ProsConsBlock {
  type: 'prosCons';
  prosTitle?: string;
  consTitle?: string;
  pros: string[];
  cons: string[];
}

export interface CodeBlock {
  type: 'code';
  code: string;
  filename?: string;
  language?: string;
}

export interface FaqBlock {
  type: 'faq';
  title?: string;
  items: { question: string; answer: InlineText }[];
}

export interface ProductBlock {
  type: 'product';
  name: string;
  url: string;
  image?: ImageRef;
  /** 0–5 */
  rating?: number;
  price?: string;
  label?: string;
  cta?: string;
  /** Shop name shown with the price ("at Amazon"); filled in from the link. */
  store?: string;
}

export interface DividerBlock {
  type: 'divider';
}

/** Explicit in-article ad position. When a post has none, ads are placed automatically. */
export interface AdBlock {
  type: 'ad';
}

export type Block =
  | ParagraphBlock
  | HeadingBlock
  | ImageBlock
  | GalleryBlock
  | VideoBlock
  | QuoteBlock
  | CalloutBlock
  | ListBlock
  | ChecklistBlock
  | KeyTakeawaysBlock
  | StepsBlock
  | TableBlock
  | ProsConsBlock
  | CodeBlock
  | FaqBlock
  | ProductBlock
  | DividerBlock
  | AdBlock;

export type BlockType = Block['type'];

export interface PostSeo {
  /** Overrides the title in search results (≤ 60 chars). */
  title?: string;
  /** Meta description (≤ 160 chars); falls back to the excerpt. */
  description?: string;
  /** Social share image; falls back to the hero image. */
  ogImage?: string;
  /** The search phrase this post targets; drives the editor's SEO checklist. Not published. */
  focusKeyword?: string;
  /** Structured data type; HowTo is emitted when the post has steps. */
  schemaType?: 'BlogPosting' | 'HowTo' | 'Review';
}

export interface PostAds {
  /** Turn off every ad on this post (e.g. sensitive topics). */
  disabled?: boolean;
  /** Max automatic in-article ads (default 2). */
  inArticle?: number;
}

export interface Sponsor {
  name: string;
  url: string;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  /** Standfirst shown under the headline. */
  subtitle: string;
  /** Card / meta description text. */
  excerpt: string;
  categorySlug: string;
  tags: string[];
  authorSlug: string;
  /** ISO 8601 */
  publishedAt: string;
  updatedAt: string;
  hero: ImageRef;
  blocks: Block[];
  featured?: boolean;
  /** Marks the post as a video post (shown in the Watch section). */
  video?: { duration: string };
  sponsor?: Sponsor;
  seo?: PostSeo;
  ads?: PostAds;
}

/** A post with its relations resolved, as list pages need it. */
export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  hero: ImageRef;
  category: Category;
  author: Author;
  publishedAt: string;
  readMinutes: number;
  video?: { duration: string };
  sponsor?: Sponsor;
}

export interface PostDetail extends PostSummary {
  subtitle: string;
  tags: Tag[];
  updatedAt: string;
  blocks: Block[];
  seo?: PostSeo;
  ads?: PostAds;
}

export interface Tag {
  slug: string;
  name: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageCount: number;
  total: number;
}
