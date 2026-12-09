/**
 * Response shapes of the blog API (/api/blog/*). Shared by the Angular app and the server
 * handlers in api/, so both sides always agree.
 */
import { Author, Block, Category, Page, PostSummary, PostDetail, Tag } from './content';

export const PAGE_SIZE = 9;

export interface CategoryCount extends Category {
  count: number;
}

export interface TagCount extends Tag {
  count: number;
}

export interface HomeData {
  featured: PostSummary | null;
  trending: PostSummary[];
  latest: Page<PostSummary>;
  editorsPicks: PostSummary[];
  videos: PostSummary[];
  categories: CategoryCount[];
}

export interface SidebarData {
  popular: PostSummary[];
  categories: CategoryCount[];
  tags: TagCount[];
}

export interface ArticleData {
  post: PostDetail;
  related: PostSummary[];
  previous: PostSummary | null;
  next: PostSummary | null;
}

export interface CategoryData {
  category: Category;
  posts: Page<PostSummary>;
}

export interface TagData {
  tag: Tag;
  posts: Page<PostSummary>;
  related: Tag[];
}

export interface AuthorData {
  author: Author;
  stats: { posts: number; reads: number };
  posts: Page<PostSummary>;
}

export interface SearchData {
  query: string;
  category: string | null;
  posts: Page<PostSummary>;
}

/** An information page: about, contact, advertise, legal. */
export interface InfoPage {
  slug: string;
  title: string;
  eyebrow: string;
  intro: string;
  description: string;
  blocks: Block[];
  updatedAt: string;
}

export type ContactTopic = 'general' | 'correction' | 'pitch' | 'advertising' | 'press';

export interface ContactRequest {
  name: string;
  email: string;
  topic: ContactTopic;
  company?: string;
  message: string;
  /** Honeypot: real people leave it empty. */
  website?: string;
}
