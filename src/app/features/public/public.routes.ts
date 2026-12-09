import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, ResolveFn, Routes } from '@angular/router';
import { of } from 'rxjs';

import { ArticleData, AuthorData, CategoryData, HomeData, InfoPage, SearchData, TagData } from '../../core/models/api';
import { BlogApi } from '../../core/services/blog-api.service';
import { PageStatus, orUnavailable } from '../../core/services/page-status.service';

const pageParam = (route: ActivatedRouteSnapshot): number => Math.max(1, Number(route.queryParamMap.get('page')) || 1);
const slug = (route: ActivatedRouteSnapshot): string => route.paramMap.get('slug') ?? '';

// Resolvers load data before the page activates, so server rendering waits for it and
// crawlers get complete HTML. A null result means "not found" (or "unavailable" when the API
// failed — see PageStatus); the page renders the not-found view, which tells the two apart.
const homeResolver: ResolveFn<HomeData | null> = (route) => orUnavailable(inject(BlogApi).home(pageParam(route)));
const articleResolver: ResolveFn<ArticleData | null> = (route) => orUnavailable(inject(BlogApi).article(slug(route)));
const categoryResolver: ResolveFn<CategoryData | null> = (route) => orUnavailable(inject(BlogApi).category(slug(route), pageParam(route)));
const tagResolver: ResolveFn<TagData | null> = (route) => orUnavailable(inject(BlogApi).tag(slug(route), pageParam(route)));
const authorResolver: ResolveFn<AuthorData | null> = (route) => orUnavailable(inject(BlogApi).author(slug(route), pageParam(route)));
/** Info pages name their slug in the route data (about, contact, …). */
const pageResolver: ResolveFn<InfoPage | null> = (route) => orUnavailable(inject(BlogApi).page(route.data['slug'] as string));
/** No query yet: the page shows the search box and suggestions. */
const searchResolver: ResolveFn<SearchData | null> = (route) => {
  const q = route.queryParamMap.get('q')?.trim().slice(0, 100);
  return q ? orUnavailable(inject(BlogApi).search(q, route.queryParamMap.get('category'), pageParam(route))) : resetStatus();
};
/** Routes without data still clear an "unavailable" flag left by an earlier failed page. */
const resetStatus = () => {
  inject(PageStatus).unavailable.set(false);
  return of(null);
};

const infoPage = (path: string, layout: 'default' | 'legal' | 'contact' | 'advertise' = 'default') => ({
  path,
  data: { slug: path, layout },
  resolve: { page: pageResolver },
  loadComponent: () => import('./info-page/info-page').then((m) => m.InfoPageView),
});

export const publicRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/public-layout').then((m) => m.PublicLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        resolve: { data: homeResolver },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () => import('./home/home').then((m) => m.Home),
      },
      {
        path: 'posts/:slug',
        resolve: { data: articleResolver },
        loadComponent: () => import('./article/article').then((m) => m.Article),
      },
      {
        path: 'category/:slug',
        resolve: { data: categoryResolver },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () => import('./category/category').then((m) => m.CategoryPage),
      },
      {
        path: 'tag/:slug',
        resolve: { data: tagResolver },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () => import('./tag/tag').then((m) => m.TagPage),
      },
      {
        path: 'author/:slug',
        resolve: { data: authorResolver },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () => import('./author/author').then((m) => m.AuthorPage),
      },
      {
        path: 'search',
        resolve: { data: searchResolver },
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () => import('./search/search').then((m) => m.SearchPage),
      },
      {
        path: 'newsletter/confirmed',
        resolve: { _: resetStatus },
        loadComponent: () => import('./newsletter-confirmed/newsletter-confirmed').then((m) => m.NewsletterConfirmed),
      },
      infoPage('about'),
      infoPage('contact', 'contact'),
      infoPage('advertise', 'advertise'),
      infoPage('privacy', 'legal'),
      infoPage('terms', 'legal'),
      infoPage('cookies', 'legal'),
      {
        path: '**',
        resolve: { _: resetStatus },
        loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
