-- Fix It & Build — blog schema (Phase 2).
-- Run once in Supabase → SQL Editor. Safe to re-run: everything is "if not exists" / "on conflict".
--
-- Access model (same as techbridge): Row Level Security is ON with no policies, so the anon/public
-- key can read nothing. Only the server (api/, service-role key) talks to these tables.

create extension if not exists pgcrypto;

-- ── Taxonomy & people ────────────────────────────────────────────────────────

create table if not exists categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  description text not null default '',
  tone        text not null default 'guides' check (tone in ('diy','home','tech','tools','build','guides')),
  cover       jsonb,                      -- ImageRef
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists authors (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null,
  role       text not null default '',
  bio        text not null default '',
  avatar     jsonb,                       -- ImageRef
  social     jsonb not null default '{}', -- { x, facebook, instagram, linkedin, youtube, website }
  created_at timestamptz not null default now()
);

create table if not exists tags (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null,
  created_at timestamptz not null default now()
);

-- ── Posts ────────────────────────────────────────────────────────────────────

create table if not exists posts (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null,
  subtitle     text not null default '',
  excerpt      text not null default '',
  category_id  uuid not null references categories(id) on delete restrict,
  author_id    uuid not null references authors(id) on delete restrict,
  -- draft → (scheduled) → published → archived. "scheduled" = published with a future published_at.
  status       text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  updated_at   timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  hero         jsonb not null,            -- ImageRef
  blocks       jsonb not null default '[]',  -- Block[] — see docs/content-format.md
  body_text    text not null default '',  -- plain text of blocks, kept by the API, feeds search
  read_minutes int  not null default 1,
  featured     boolean not null default false,
  editors_pick boolean not null default false,
  video        jsonb,                     -- { duration }
  sponsor      jsonb,                     -- { name, url }
  seo          jsonb,                     -- PostSeo
  ads          jsonb,                     -- PostAds
  views        bigint not null default 0,
  helpful_yes  int not null default 0,
  helpful_no   int not null default 0,
  search       tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(subtitle, '') || ' ' || coalesce(excerpt, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(body_text, '')), 'C')
  ) stored,
  constraint published_needs_date check (status <> 'published' or published_at is not null)
);

create index if not exists posts_published_idx on posts (published_at desc) where status = 'published';
create index if not exists posts_category_idx  on posts (category_id, published_at desc);
create index if not exists posts_author_idx    on posts (author_id, published_at desc);
create index if not exists posts_views_idx     on posts (views desc) where status = 'published';
create index if not exists posts_search_idx    on posts using gin (search);

create table if not exists post_tags (
  post_id uuid not null references posts(id) on delete cascade,
  tag_id  uuid not null references tags(id)  on delete cascade,
  primary key (post_id, tag_id)
);
create index if not exists post_tags_tag_idx on post_tags (tag_id);

-- Counters are bumped atomically so concurrent readers don't overwrite each other.
create or replace function record_post_view(p_slug text) returns void
language sql security definer set search_path = public as $$
  update posts set views = views + 1 where slug = p_slug and status = 'published';
$$;

create or replace function record_helpful(p_slug text, p_helpful boolean) returns void
language sql security definer set search_path = public as $$
  update posts
     set helpful_yes = helpful_yes + case when p_helpful then 1 else 0 end,
         helpful_no  = helpful_no  + case when p_helpful then 0 else 1 end
   where slug = p_slug and status = 'published';
$$;

revoke execute on function record_post_view(text) from public, anon, authenticated;
revoke execute on function record_helpful(text, boolean) from public, anon, authenticated;

-- ── Information pages (about, contact, advertise, legal) ─────────────────────

create table if not exists pages (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title       text not null,
  eyebrow     text not null default '',
  intro       text not null default '',
  description text not null default '',   -- meta description
  blocks      jsonb not null default '[]',
  status      text not null default 'published' check (status in ('draft','published')),
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

-- ── Reader submissions ───────────────────────────────────────────────────────

create table if not exists newsletter_subscribers (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status          text not null default 'active' check (status in ('active','unsubscribed')),
  source          text not null default '',
  created_at      timestamptz not null default now(),
  unsubscribed_at timestamptz
);

create table if not exists contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  topic      text not null default 'general',
  company    text not null default '',
  message    text not null,
  handled    boolean not null default false,
  created_at timestamptz not null default now()
);

-- ── updated_at maintenance ───────────────────────────────────────────────────

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  -- Counter bumps (views, helpful votes) are not content edits: keep updated_at as it was.
  if (to_jsonb(new) - array['views','helpful_yes','helpful_no','updated_at','search'])
     = (to_jsonb(old) - array['views','helpful_yes','helpful_no','updated_at','search']) then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists posts_touch on posts;
create trigger posts_touch before update on posts for each row execute function touch_updated_at();
drop trigger if exists pages_touch on pages;
create trigger pages_touch before update on pages for each row execute function touch_updated_at();

-- ── Row Level Security: server-only access ───────────────────────────────────

alter table categories             enable row level security;
alter table authors                enable row level security;
alter table tags                   enable row level security;
alter table posts                  enable row level security;
alter table post_tags              enable row level security;
alter table pages                  enable row level security;
alter table newsletter_subscribers enable row level security;
alter table contact_messages       enable row level security;

-- ── Storage: public bucket for post images and videos ────────────────────────
-- Public read (images are embedded in pages and shared on social media); uploads go through the
-- server with the service-role key (Phase 3 media library).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 104857600,
        array['image/jpeg','image/png','image/webp','image/avif','image/gif','image/svg+xml','video/mp4','video/webm'])
on conflict (id) do nothing;
