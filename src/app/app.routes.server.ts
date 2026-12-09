import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // The backoffice needs the signed-in user's token, which only the browser has: serve the app shell
  // and render there. (vercel.json also sends X-Robots-Tag: noindex for /admin.)
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  {
    // Every public page is rendered on request so new posts, ads and meta tags are live immediately
    // and crawlers (Google, Facebook, LinkedIn) always receive complete HTML.
    path: '**',
    renderMode: RenderMode.Server,
  },
];
