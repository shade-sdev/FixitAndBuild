import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, throwError } from 'rxjs';

import {
  ArticleData,
  AuthorData,
  CategoryData,
  ContactRequest,
  HomeData,
  InfoPage,
  SearchData,
  SidebarData,
  TagData,
} from '../models/api';
import { Category } from '../models/content';

const BASE = '/api/blog';

/** A 404 from the API means "no such page": callers get null and show the not-found view. */
function nullOn404<T>(source: Observable<T>): Observable<T | null> {
  return source.pipe(
    catchError((err: unknown) => (err instanceof HttpErrorResponse && err.status === 404 ? of(null) : throwError(() => err))),
  );
}

const pageParams = (page: number) => new HttpParams().set('page', page);

/**
 * Client for the public blog API (api/blog.ts, Supabase behind it).
 *
 * During server rendering the requests go to the same server, and the responses are embedded in
 * the page (HTTP transfer cache), so the browser doesn't fetch them again while hydrating.
 */
@Service()
export class BlogApi {
  private readonly http = inject(HttpClient);

  // Header, footer and sidebar all need these; one request per page load is enough.
  private readonly categories$ = this.http.get<Category[]>(`${BASE}/categories`).pipe(
    catchError(() => of<Category[]>([])),
    shareReplay({ bufferSize: 1, refCount: false }),
  );
  private sidebar$?: Observable<SidebarData | null>;

  home(page = 1): Observable<HomeData | null> {
    return nullOn404(this.http.get<HomeData>(`${BASE}/home`, { params: pageParams(page) }));
  }

  /** Popular posts, categories and tags. Null if unavailable — the sidebar just leaves them out. */
  sidebar(): Observable<SidebarData | null> {
    this.sidebar$ ??= this.http.get<SidebarData>(`${BASE}/sidebar`).pipe(
      catchError(() => of(null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.sidebar$;
  }

  categories(): Observable<Category[]> {
    return this.categories$;
  }

  article(slug: string): Observable<ArticleData | null> {
    return nullOn404(this.http.get<ArticleData>(`${BASE}/posts/${encodeURIComponent(slug)}`));
  }

  category(slug: string, page = 1): Observable<CategoryData | null> {
    return nullOn404(this.http.get<CategoryData>(`${BASE}/category/${encodeURIComponent(slug)}`, { params: pageParams(page) }));
  }

  tag(slug: string, page = 1): Observable<TagData | null> {
    return nullOn404(this.http.get<TagData>(`${BASE}/tag/${encodeURIComponent(slug)}`, { params: pageParams(page) }));
  }

  author(slug: string, page = 1): Observable<AuthorData | null> {
    return nullOn404(this.http.get<AuthorData>(`${BASE}/author/${encodeURIComponent(slug)}`, { params: pageParams(page) }));
  }

  search(query: string, category: string | null, page = 1): Observable<SearchData | null> {
    let params = pageParams(page).set('q', query);
    if (category) params = params.set('category', category);
    return nullOn404(this.http.get<SearchData>(`${BASE}/search`, { params }));
  }

  page(slug: string): Observable<InfoPage | null> {
    return nullOn404(this.http.get<InfoPage>(`${BASE}/pages/${encodeURIComponent(slug)}`));
  }

  // ── Writes ─────────────────────────────────────────────────────────────────

  subscribe(email: string, source: string): Observable<void> {
    return this.post('newsletter', { email, source });
  }

  contact(request: ContactRequest): Observable<void> {
    return this.post('contact', request);
  }

  helpful(slug: string, helpful: boolean): Observable<void> {
    return this.post('helpful', { slug, helpful });
  }

  view(slug: string): Observable<void> {
    return this.post('view', { slug });
  }

  private post(resource: string, body: unknown): Observable<void> {
    return this.http.post<{ ok: true }>(`${BASE}/${resource}`, body).pipe(map(() => undefined));
  }
}

/** The message the API sent with an error, or a generic one. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof HttpErrorResponse && err.status >= 400 && err.status < 500) {
    const message = (err.error as { error?: unknown } | null)?.error;
    if (typeof message === 'string') return message;
  }
  return fallback;
}
