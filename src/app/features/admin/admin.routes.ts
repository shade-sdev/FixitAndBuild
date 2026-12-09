import { Routes } from '@angular/router';

import { capabilityGuard, guestGuard, staffGuard, unsavedChangesGuard } from '../../core/guards/admin.guards';
import { AdminRoot } from './admin-root';

export const adminRoutes: Routes = [
  {
    path: '',
    component: AdminRoot,
    children: [
      {
        path: 'login',
        title: 'Sign in · Fix It & Build Studio',
        canActivate: [guestGuard],
        loadComponent: () => import('./login/login').then((m) => m.Login),
      },
      {
        path: '',
        canActivate: [staffGuard],
        loadComponent: () => import('./layout/admin-layout').then((m) => m.AdminLayout),
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Dashboard · Fix It & Build Studio',
            loadComponent: () => import('./dashboard/dashboard').then((m) => m.Dashboard),
          },
          {
            path: 'posts',
            title: 'Posts · Fix It & Build Studio',
            loadComponent: () => import('./posts/post-list').then((m) => m.PostList),
          },
          {
            path: 'posts/new',
            title: 'New post · Fix It & Build Studio',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./post-editor/post-editor').then((m) => m.PostEditor),
          },
          {
            path: 'posts/:id',
            title: 'Edit post · Fix It & Build Studio',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () => import('./post-editor/post-editor').then((m) => m.PostEditor),
          },
          {
            path: 'ai',
            title: 'AI Writer · Fix It & Build Studio',
            loadComponent: () => import('./ai/ai-writer').then((m) => m.AiWriter),
          },
          // Old addresses of the two pages AI Writer replaced.
          { path: 'import', redirectTo: 'ai' },
          { path: 'compose', redirectTo: 'ai' },
          {
            path: 'media',
            title: 'Media library · Fix It & Build Studio',
            loadComponent: () => import('./media/media-library').then((m) => m.MediaLibrary),
          },
          {
            path: 'taxonomy',
            title: 'Categories & tags · Fix It & Build Studio',
            canActivate: [capabilityGuard('taxonomy.manage')],
            loadComponent: () => import('./taxonomy/taxonomy').then((m) => m.Taxonomy),
          },
          {
            path: 'authors',
            title: 'Authors · Fix It & Build Studio',
            canActivate: [capabilityGuard('taxonomy.manage')],
            loadComponent: () => import('./authors/authors').then((m) => m.Authors),
          },
          {
            path: 'users',
            title: 'Users & roles · Fix It & Build Studio',
            canActivate: [capabilityGuard('users.manage')],
            loadComponent: () => import('./users/users').then((m) => m.Users),
          },
          {
            path: 'social',
            title: 'Social · Fix It & Build Studio',
            canActivate: [capabilityGuard('social.manage')],
            loadComponent: () => import('./social/social').then((m) => m.Social),
          },
          {
            path: 'ads',
            title: 'Ads · Fix It & Build Studio',
            canActivate: [capabilityGuard('ads.manage')],
            loadComponent: () => import('./ads/ads-manager').then((m) => m.AdsManager),
          },
          {
            path: 'seo',
            title: 'SEO center · Fix It & Build Studio',
            canActivate: [capabilityGuard('seo.manage')],
            loadComponent: () => import('./seo/seo-center').then((m) => m.SeoCenter),
          },
          {
            path: 'settings',
            title: 'Settings · Fix It & Build Studio',
            canActivate: [capabilityGuard('settings.manage')],
            loadComponent: () => import('./settings/settings').then((m) => m.Settings),
          },
          {
            path: 'account',
            title: 'Your account · Fix It & Build Studio',
            loadComponent: () => import('./account/account').then((m) => m.Account),
          },
          { path: '**', redirectTo: '' },
        ],
      },
    ],
  },
];
