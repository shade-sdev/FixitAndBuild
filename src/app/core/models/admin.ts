/**
 * Backoffice types shared by the admin API (api/) and the admin app.
 * No runtime imports: the API loads this file directly.
 */
import type { ImageRef, PostAds, PostSeo, Sponsor, Block, CategoryTone } from './content.js';
import type { AdCreative, AdFormat } from './settings.js';

// ── Roles & permissions ──────────────────────────────────────────────────────

export type StaffRole = 'admin' | 'editor' | 'author';
export const STAFF_ROLES: readonly StaffRole[] = ['admin', 'editor', 'author'];

export const ROLE_LABELS: Record<StaffRole, string> = { admin: 'Admin', editor: 'Editor', author: 'Author' };

export type Capability =
  /** Publish, schedule and unpublish any post. */
  | 'posts.publish'
  /** Edit any post, including published ones and other people's. */
  | 'posts.editAny'
  /** Trash, restore and permanently delete any post. */
  | 'posts.deleteAny'
  /** Manage categories, tags and author profiles. */
  | 'taxonomy.manage'
  /** Edit and delete any file in the media library (everyone can upload). */
  | 'media.manageAny'
  /** Create, edit, block and delete backoffice accounts. */
  | 'users.manage'
  /** Share images and the social share queue. */
  | 'social.manage'
  /** SEO center: site-wide issues, redirects, robots.txt. */
  | 'seo.manage'
  /** Advertisers, campaigns and their reports. */
  | 'ads.manage'
  /** Site settings and integrations (AdSense, Facebook). */
  | 'settings.manage';

const CAPABILITIES: Record<StaffRole, readonly Capability[]> = {
  admin: [
    'posts.publish',
    'posts.editAny',
    'posts.deleteAny',
    'taxonomy.manage',
    'media.manageAny',
    'users.manage',
    'social.manage',
    'seo.manage',
    'ads.manage',
    'settings.manage',
  ],
  editor: ['posts.publish', 'posts.editAny', 'posts.deleteAny', 'taxonomy.manage', 'media.manageAny', 'social.manage', 'seo.manage'],
  author: [],
};

export function can(role: StaffRole | null | undefined, capability: Capability): boolean {
  return !!role && CAPABILITIES[role].includes(capability);
}

/** Rows of the permissions table on the Users page. */
export const PERMISSION_MATRIX: { label: string; roles: Record<StaffRole, boolean> }[] = [
  { label: 'Write drafts and submit them for review', roles: { admin: true, editor: true, author: true } },
  { label: 'Upload media and edit their own files', roles: { admin: true, editor: true, author: true } },
  { label: 'Publish, schedule and unpublish any post', roles: { admin: true, editor: true, author: false } },
  { label: 'Edit or trash anyone’s posts', roles: { admin: true, editor: true, author: false } },
  { label: 'Manage categories, tags, authors and all media', roles: { admin: true, editor: true, author: false } },
  { label: 'Share posts on social media, SEO center and redirects', roles: { admin: true, editor: true, author: false } },
  { label: 'Ads, advertisers and their reports', roles: { admin: true, editor: false, author: false } },
  { label: 'Manage users and roles', roles: { admin: true, editor: false, author: false } },
  { label: 'Site settings and integrations', roles: { admin: true, editor: false, author: false } },
];

// ── Session ──────────────────────────────────────────────────────────────────

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  /** Slug of the public byline this person writes as (authors must have one to create posts). */
  authorSlug: string | null;
}

export interface LoginResponse {
  token: string;
  user: StaffUser;
}

// ── Posts ────────────────────────────────────────────────────────────────────

/** Stored status. "Scheduled" is published with a future date. */
export type PostStatus = 'draft' | 'review' | 'published' | 'archived' | 'trash';
/** Status as shown in lists and filters. */
export type PostState = 'draft' | 'review' | 'scheduled' | 'published' | 'archived' | 'trash';

export const POST_STATE_LABELS: Record<PostState, string> = {
  draft: 'Draft',
  review: 'Needs review',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
  trash: 'Trash',
};

export function postState(status: PostStatus, publishedAt: string | null, now = Date.now()): PostState {
  if (status === 'published' && publishedAt && Date.parse(publishedAt) > now) return 'scheduled';
  return status;
}

export type PostListFilter = 'all' | 'published' | 'scheduled' | 'draft' | 'review' | 'trash';
export type PostSort = 'newest' | 'updated' | 'views' | 'seo';

export interface AdminPostRow {
  id: string;
  slug: string;
  title: string;
  hero: ImageRef | null;
  category: { slug: string; name: string; tone: CategoryTone } | null;
  author: { slug: string; name: string } | null;
  status: PostStatus;
  state: PostState;
  publishedAt: string | null;
  updatedAt: string;
  views: number;
  seoScore: number | null;
  video: boolean;
}

export interface AdminPostList {
  items: AdminPostRow[];
  page: number;
  pageCount: number;
  total: number;
  counts: Record<PostListFilter, number>;
}

/** The full editable post, as the editor loads and saves it. */
export interface AdminPost {
  id: string | null;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  categorySlug: string;
  authorSlug: string;
  /** Tag names; unknown ones are created on save. */
  tags: string[];
  status: PostStatus;
  publishedAt: string | null;
  hero: ImageRef | null;
  blocks: Block[];
  featured: boolean;
  editorsPick: boolean;
  /** "06:18" when this is a video post (shown in the Watch section). */
  videoDuration: string;
  sponsor: Sponsor | null;
  seo: PostSeo;
  ads: PostAds;
  /** Server value at load time; sent back on save so concurrent edits are detected. */
  updatedAt: string | null;
  views: number;
}

/** A blank post, as the editor and AI tools start one. */
export function emptyAdminPost(): AdminPost {
  return {
    id: null,
    slug: '',
    title: '',
    subtitle: '',
    excerpt: '',
    categorySlug: '',
    authorSlug: '',
    tags: [],
    status: 'draft',
    publishedAt: null,
    hero: null,
    blocks: [],
    featured: false,
    editorsPick: false,
    videoDuration: '',
    sponsor: null,
    seo: {},
    ads: {},
    updatedAt: null,
    views: 0,
  };
}

export type BulkAction = 'publish' | 'draft' | 'trash' | 'restore' | 'delete' | 'category';

export interface BulkResult {
  done: number;
  skipped: { id: string; title: string; reason: string }[];
}

// ── Taxonomy ─────────────────────────────────────────────────────────────────

export interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  tone: CategoryTone;
  cover: ImageRef | null;
  sortOrder: number;
  posts: number;
}

export interface AdminTag {
  id: string;
  slug: string;
  name: string;
  posts: number;
}

export interface AdminAuthor {
  id: string;
  slug: string;
  name: string;
  role: string;
  bio: string;
  avatar: ImageRef | null;
  social: AuthorSocial;
  posts: number;
}

export type AuthorNetwork = 'x' | 'facebook' | 'instagram' | 'linkedin' | 'youtube' | 'website';
export type AuthorSocial = Partial<Record<AuthorNetwork, string>>;

export interface AdminAuthorInput {
  slug: string;
  name: string;
  role: string;
  bio: string;
  avatar: ImageRef | null;
  social: AuthorSocial;
}

// ── Users ────────────────────────────────────────────────────────────────────

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  authorSlug: string | null;
  authorName: string | null;
  isBlocked: boolean;
  lastActiveAt: string | null;
  posts: number;
}

export interface UserInput {
  email: string;
  name: string;
  role: StaffRole;
  authorSlug: string | null;
  isBlocked: boolean;
}

/** Returned once when an account is created or its password reset: shown to the admin to pass on. */
export interface TempPassword {
  user: AdminUserRow;
  password: string;
}

// ── Media ────────────────────────────────────────────────────────────────────

export type MediaKind = 'image' | 'video';
export type MediaSort = 'newest' | 'largest' | 'used';

export interface MediaItem {
  id: string;
  url: string;
  kind: MediaKind;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  filename: string;
  alt: string;
  caption: string;
  credit: string;
  focal: { x: number; y: number };
  uploadedBy: string | null;
  createdAt: string;
  uses: number;
}

export interface MediaDetail extends MediaItem {
  usedIn: { id: string; title: string; slug: string }[];
}

export interface MediaList {
  items: MediaItem[];
  page: number;
  pageCount: number;
  total: number;
}

export interface UploadTicket {
  path: string;
  signedUrl: string;
}

export interface MediaRegister {
  path: string;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  alt: string;
}

export interface MediaUpdate {
  alt: string;
  caption: string;
  credit: string;
  focal: { x: number; y: number };
}

export const MEDIA_MIME: Record<string, MediaKind> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/avif': 'image',
  'image/gif': 'image',
  'video/mp4': 'video',
  'video/webm': 'video',
};
/** Matches the bucket limit in 002_backoffice.sql (Supabase's free plan caps files at 50 MB). */
export const MEDIA_MAX_BYTES = 100 * 1024 * 1024;

// ── Product links ────────────────────────────────────────────────────────────

/** What a pasted shop link says about the product (POST /api/admin/link-preview). */
export interface LinkPreview {
  /** The link as pasted (kept: short links carry the affiliate ID). */
  url: string;
  /** Where it ended up after redirects. */
  finalUrl: string;
  store: { id: string; name: string; tagged: boolean | null; tagHelp?: string } | null;
  title: string;
  description: string;
  image: string | null;
  price: string | null;
  rating: number | null;
  siteName: string | null;
}

/** A product photo fetched by the server, for the browser to upload to the media library. */
export interface LinkPreviewImage {
  mime: string;
  /** Base64 */
  data: string;
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardData {
  viewsToday: number;
  viewsYesterday: number;
  views30d: number;
  viewsAllTime: number;
  traffic: { day: string; views: number }[];
  published: number;
  subscribers: number;
  subscribers30d: number;
  unreadMessages: number;
  topPosts: { id: string; slug: string; title: string; views: number; helpful: number | null }[];
  queue: { id: string; title: string; state: PostState; date: string; author: string | null }[];
  seoIssues: { id: string; title: string; score: number; issue: string }[];
  messages: { id: string; name: string; topic: string; message: string; createdAt: string }[];
}

// ── Ads (Phase 5) ────────────────────────────────────────────────────────────

/** running: live today · scheduled: starts later · paused: switched off · ended: past its end date. */
export type CampaignState = 'running' | 'scheduled' | 'paused' | 'ended';

export const CAMPAIGN_STATE_LABELS: Record<CampaignState, string> = {
  running: 'Running',
  scheduled: 'Scheduled',
  paused: 'Paused',
  ended: 'Ended',
};

export interface Advertiser {
  id: string;
  name: string;
  contactName: string;
  contactEmail: string;
  website: string;
  notes: string;
  campaigns: number;
  /** Campaigns live today. */
  running: number;
  createdAt: string;
}

export type AdvertiserInput = Pick<Advertiser, 'name' | 'contactName' | 'contactEmail' | 'website' | 'notes'>;

export interface AdCampaign {
  id: string;
  advertiserId: string;
  advertiser: string;
  name: string;
  status: 'active' | 'paused';
  state: CampaignState;
  /** yyyy-mm-dd, UTC. */
  startsOn: string;
  endsOn: string | null;
  placements: AdFormat[];
  categories: string[];
  freqCap: number;
  weight: number;
  creative: AdCreative;
  /** Last 30 days. */
  impressions: number;
  clicks: number;
}

export type CampaignInput = Pick<
  AdCampaign,
  'advertiserId' | 'name' | 'status' | 'startsOn' | 'endsOn' | 'placements' | 'categories' | 'freqCap' | 'weight' | 'creative'
>;

export interface AdCounts {
  impressions: number;
  clicks: number;
}

export interface AdReport {
  days: number;
  from: string;
  to: string;
  totals: AdCounts;
  byDay: (AdCounts & { day: string })[];
  byCampaign: (AdCounts & { id: string; name: string; advertiser: string })[];
  byPlacement: (AdCounts & { placement: AdFormat })[];
}

// ── SEO center ───────────────────────────────────────────────────────────────

export interface Redirect {
  id: string;
  from: string;
  to: string;
  status: 301 | 302;
  hits: number;
  lastHitAt: string | null;
  createdAt: string;
}

export type RedirectInput = Pick<Redirect, 'from' | 'to' | 'status'>;

export interface RobotsRules {
  /** Extra rules added to robots.txt. */
  robots: string;
  blockAiCrawlers: boolean;
}

export type SeoIssueLevel = 'error' | 'warning' | 'notice';

export interface SeoIssue {
  /** Stable kind, e.g. "broken-link"; groups the list. */
  kind: string;
  level: SeoIssueLevel;
  message: string;
  /** The post it concerns (opens in the editor), or null for site-wide issues. */
  post: { id: string; title: string; slug: string } | null;
  /** Where to fix a site-wide issue, e.g. "/admin/settings". */
  fixLink?: string;
}

export interface SeoAudit {
  checkedAt: string;
  posts: number;
  issues: SeoIssue[];
}

// ── Social ───────────────────────────────────────────────────────────────────

export type ShareNetwork = 'facebook' | 'instagram' | 'x' | 'pinterest' | 'linkedin';

export const SHARE_NETWORKS: readonly ShareNetwork[] = ['facebook', 'instagram', 'x', 'pinterest', 'linkedin'];

/** Networks the site posts to by itself (through the Facebook Page connection). */
export const AUTO_NETWORKS: readonly ShareNetwork[] = ['facebook', 'instagram'];

/** What the server can post: Facebook with a Page id and token; Instagram when that Page has a linked professional account. */
export interface SocialStatus {
  facebookConnected: boolean;
  instagramConnected: boolean;
  instagramUsername: string | null;
  /** Why Instagram isn't connected, when Facebook is. */
  instagramProblem: string | null;
}

/** Instagram only takes JPEG images (by URL). */
export const isJpegUrl = (url: string | null): boolean => !!url && /\.jpe?g(\?.*)?$/i.test(url);

/** sending: being posted right now (claimed by one server so it can't go out twice). */
export type ShareStatus = 'queued' | 'sending' | 'sent' | 'failed';

export interface ShareItem {
  id: string;
  post: { id: string; title: string; slug: string };
  network: ShareNetwork;
  message: string;
  imageUrl: string | null;
  scheduledAt: string;
  status: ShareStatus;
  sentAt: string | null;
  externalUrl: string | null;
  error: string | null;
  createdBy: string | null;
}

export interface ShareInput {
  postId: string;
  networks: ShareNetwork[];
  message: string;
  imageUrl: string | null;
  /** ISO time; omitted or past = as soon as possible. */
  scheduledAt: string | null;
}
