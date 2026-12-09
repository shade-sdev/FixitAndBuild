import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  AdCampaign,
  AdReport,
  Advertiser,
  AdvertiserInput,
  AdminAuthorInput,
  CampaignInput,
  Redirect,
  RedirectInput,
  RobotsRules,
  SeoAudit,
  ShareInput,
  ShareItem,
  SocialStatus,
  AdminAuthor,
  AdminCategory,
  AdminPost,
  AdminPostList,
  AdminTag,
  AdminUserRow,
  BulkAction,
  BulkResult,
  DashboardData,
  LinkPreview,
  LinkPreviewImage,
  MediaDetail,
  MediaItem,
  MediaList,
  MediaRegister,
  MediaUpdate,
  StaffUser,
  TempPassword,
  UploadTicket,
  UserInput,
} from '../models/admin';
import { CategoryTone, ImageRef } from '../models/content';
import { AdminSettings, SettingsInput } from '../models/settings';

const BASE = '/api/admin';

type Query = Record<string, string | number | boolean | null | undefined>;

function params(query: Query): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== null && v !== undefined && v !== '' && v !== false) p = p.set(k, v === true ? '1' : String(v));
  }
  return p;
}

export interface CategoryInput {
  name: string;
  slug: string;
  description: string;
  tone: CategoryTone;
  cover: ImageRef | null;
}

/** Backoffice API client. The staff token is added by adminAuthInterceptor. */
@Service()
export class AdminApi {
  private readonly http = inject(HttpClient);

  me(): Observable<StaffUser> {
    return this.http.get<StaffUser>(`${BASE}/me`);
  }
  changePassword(current: string, next: string): Observable<unknown> {
    return this.http.post(`${BASE}/me/password`, { current, next });
  }

  dashboard(): Observable<DashboardData> {
    return this.http.get<DashboardData>(`${BASE}/dashboard`);
  }

  // Posts
  posts(query: Query): Observable<AdminPostList> {
    return this.http.get<AdminPostList>(`${BASE}/posts`, { params: params(query) });
  }
  post(id: string): Observable<AdminPost> {
    return this.http.get<AdminPost>(`${BASE}/posts/${encodeURIComponent(id)}`);
  }
  savePost(post: AdminPost): Observable<AdminPost> {
    return post.id
      ? this.http.put<AdminPost>(`${BASE}/posts/${encodeURIComponent(post.id)}`, post)
      : this.http.post<AdminPost>(`${BASE}/posts`, post);
  }
  bulkPosts(ids: string[], action: BulkAction, categorySlug?: string): Observable<BulkResult> {
    return this.http.post<BulkResult>(`${BASE}/posts/bulk`, { ids, action, categorySlug });
  }

  // Taxonomy
  categories(): Observable<AdminCategory[]> {
    return this.http.get<AdminCategory[]>(`${BASE}/categories`);
  }
  saveCategory(id: string | null, input: CategoryInput): Observable<AdminCategory[]> {
    return id
      ? this.http.put<AdminCategory[]>(`${BASE}/categories/${id}`, input)
      : this.http.post<AdminCategory[]>(`${BASE}/categories`, input);
  }
  deleteCategory(id: string): Observable<AdminCategory[]> {
    return this.http.delete<AdminCategory[]>(`${BASE}/categories/${id}`);
  }
  reorderCategories(ids: string[]): Observable<AdminCategory[]> {
    return this.http.post<AdminCategory[]>(`${BASE}/categories/reorder`, { ids });
  }
  tags(): Observable<AdminTag[]> {
    return this.http.get<AdminTag[]>(`${BASE}/tags`);
  }
  saveTag(id: string | null, input: { name: string; slug: string }): Observable<AdminTag[]> {
    return id ? this.http.put<AdminTag[]>(`${BASE}/tags/${id}`, input) : this.http.post<AdminTag[]>(`${BASE}/tags`, input);
  }
  deleteTags(ids: string[]): Observable<AdminTag[]> {
    return this.http.post<AdminTag[]>(`${BASE}/tags/delete`, { ids });
  }
  mergeTags(ids: string[], into: string): Observable<AdminTag[]> {
    return this.http.post<AdminTag[]>(`${BASE}/tags/merge`, { ids, into });
  }
  authors(): Observable<AdminAuthor[]> {
    return this.http.get<AdminAuthor[]>(`${BASE}/authors`);
  }
  saveAuthor(id: string | null, input: AdminAuthorInput): Observable<AdminAuthor[]> {
    return id
      ? this.http.put<AdminAuthor[]>(`${BASE}/authors/${encodeURIComponent(id)}`, input)
      : this.http.post<AdminAuthor[]>(`${BASE}/authors`, input);
  }
  deleteAuthor(id: string): Observable<AdminAuthor[]> {
    return this.http.delete<AdminAuthor[]>(`${BASE}/authors/${encodeURIComponent(id)}`);
  }

  // Users
  users(): Observable<AdminUserRow[]> {
    return this.http.get<AdminUserRow[]>(`${BASE}/users`);
  }
  createUser(input: UserInput): Observable<TempPassword> {
    return this.http.post<TempPassword>(`${BASE}/users`, input);
  }
  updateUser(id: string, input: UserInput): Observable<AdminUserRow> {
    return this.http.put<AdminUserRow>(`${BASE}/users/${id}`, input);
  }
  resetPassword(id: string): Observable<TempPassword> {
    return this.http.post<TempPassword>(`${BASE}/users/${id}/reset-password`, {});
  }
  deleteUser(id: string): Observable<unknown> {
    return this.http.delete(`${BASE}/users/${id}`);
  }

  // Product links
  linkPreview(url: string): Observable<LinkPreview> {
    return this.http.post<LinkPreview>(`${BASE}/link-preview`, { url });
  }
  linkPreviewImage(url: string): Observable<LinkPreviewImage> {
    return this.http.post<LinkPreviewImage>(`${BASE}/link-preview/image`, { url });
  }

  // Media
  media(query: Query): Observable<MediaList> {
    return this.http.get<MediaList>(`${BASE}/media`, { params: params(query) });
  }
  mediaItem(id: string): Observable<MediaDetail> {
    return this.http.get<MediaDetail>(`${BASE}/media/${id}`);
  }
  uploadTicket(file: { filename: string; mime: string; size: number }): Observable<UploadTicket> {
    return this.http.post<UploadTicket>(`${BASE}/media/upload-url`, file);
  }
  registerMedia(input: MediaRegister): Observable<MediaItem> {
    return this.http.post<MediaItem>(`${BASE}/media`, input);
  }
  updateMedia(id: string, input: MediaUpdate): Observable<MediaDetail> {
    return this.http.put<MediaDetail>(`${BASE}/media/${id}`, input);
  }
  deleteMedia(id: string): Observable<unknown> {
    return this.http.delete(`${BASE}/media/${id}`);
  }

  // Settings
  settings(): Observable<AdminSettings> {
    return this.http.get<AdminSettings>(`${BASE}/settings`);
  }
  saveSettings(input: SettingsInput): Observable<AdminSettings> {
    return this.http.put<AdminSettings>(`${BASE}/settings`, input);
  }

  // Ads
  advertisers(): Observable<Advertiser[]> {
    return this.http.get<Advertiser[]>(`${BASE}/ads/advertisers`);
  }
  saveAdvertiser(id: string | null, input: AdvertiserInput): Observable<Advertiser[]> {
    return id
      ? this.http.put<Advertiser[]>(`${BASE}/ads/advertisers/${id}`, input)
      : this.http.post<Advertiser[]>(`${BASE}/ads/advertisers`, input);
  }
  deleteAdvertiser(id: string): Observable<Advertiser[]> {
    return this.http.delete<Advertiser[]>(`${BASE}/ads/advertisers/${id}`);
  }
  campaigns(): Observable<AdCampaign[]> {
    return this.http.get<AdCampaign[]>(`${BASE}/ads/campaigns`);
  }
  saveCampaign(id: string | null, input: CampaignInput): Observable<AdCampaign[]> {
    return id
      ? this.http.put<AdCampaign[]>(`${BASE}/ads/campaigns/${id}`, input)
      : this.http.post<AdCampaign[]>(`${BASE}/ads/campaigns`, input);
  }
  deleteCampaign(id: string): Observable<AdCampaign[]> {
    return this.http.delete<AdCampaign[]>(`${BASE}/ads/campaigns/${id}`);
  }
  adReport(days: number, advertiser: string | null): Observable<AdReport> {
    return this.http.get<AdReport>(`${BASE}/ads/report`, { params: params({ days, advertiser: advertiser ?? undefined }) });
  }

  // SEO center
  seoAudit(): Observable<SeoAudit> {
    return this.http.get<SeoAudit>(`${BASE}/seo/audit`);
  }
  redirects(): Observable<Redirect[]> {
    return this.http.get<Redirect[]>(`${BASE}/seo/redirects`);
  }
  saveRedirect(id: string | null, input: RedirectInput): Observable<Redirect[]> {
    return id
      ? this.http.put<Redirect[]>(`${BASE}/seo/redirects/${id}`, input)
      : this.http.post<Redirect[]>(`${BASE}/seo/redirects`, input);
  }
  deleteRedirect(id: string): Observable<Redirect[]> {
    return this.http.delete<Redirect[]>(`${BASE}/seo/redirects/${id}`);
  }
  robots(): Observable<RobotsRules> {
    return this.http.get<RobotsRules>(`${BASE}/seo/robots`);
  }
  saveRobots(input: RobotsRules): Observable<RobotsRules> {
    return this.http.put<RobotsRules>(`${BASE}/seo/robots`, input);
  }

  // Social
  socialStatus(): Observable<SocialStatus> {
    return this.http.get<SocialStatus>(`${BASE}/social/status`);
  }
  shares(): Observable<ShareItem[]> {
    return this.http.get<ShareItem[]>(`${BASE}/social`);
  }
  addShares(input: ShareInput): Observable<ShareItem[]> {
    return this.http.post<ShareItem[]>(`${BASE}/social`, input);
  }
  updateShare(id: string, input: Record<string, unknown>): Observable<ShareItem[]> {
    return this.http.put<ShareItem[]>(`${BASE}/social/${id}`, input);
  }
  sendShare(id: string): Observable<ShareItem[]> {
    return this.http.post<ShareItem[]>(`${BASE}/social/${id}/send`, {});
  }
  deleteShare(id: string): Observable<ShareItem[]> {
    return this.http.delete<ShareItem[]>(`${BASE}/social/${id}`);
  }
}

/** The API's readable message, or a fallback. */
export function adminError(err: unknown, fallback = 'Something went wrong. Try again in a moment.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Can’t reach the server. Check your connection and try again.';
    const message = (err.error as { error?: unknown } | null)?.error;
    if (typeof message === 'string' && message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function isConflict(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 409 && (err.error as { code?: string } | null)?.code === 'conflict';
}
