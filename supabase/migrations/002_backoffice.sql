-- Fix It & Build — backoffice (Phase 3).
-- Run once in Supabase → SQL Editor, after 001_blog_schema.sql. Safe to re-run.
--
-- Same access model as 001: RLS on, no policies; only the server (service-role key) reads or writes.

-- ── Staff accounts ───────────────────────────────────────────────────────────
-- Roles (mirrors src/app/core/models/admin.ts):
--   admin  — everything, including users
--   editor — publish/schedule any post, categories & tags, all media
--   author — writes drafts and submits them for review; edits only their own unpublished posts

create table if not exists staff_users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name           text not null,
  password_hash  text not null,              -- pbkdf2 "salt:hash" (api/_auth.ts)
  role           text not null default 'author' check (role in ('admin','editor','author')),
  author_id      uuid references authors(id) on delete set null,   -- public byline this person writes as
  is_blocked     boolean not null default false,
  last_active_at timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists staff_users_email_idx on staff_users (lower(email));

drop trigger if exists staff_users_touch on staff_users;
create trigger staff_users_touch before update on staff_users for each row execute function touch_updated_at();

-- ── Posts: review queue, trash, stored SEO score ─────────────────────────────

alter table posts drop constraint if exists posts_status_check;
alter table posts add constraint posts_status_check
  check (status in ('draft','review','published','archived','trash'));

-- Drafts may not have a hero yet; publishing requires one (enforced by the API).
alter table posts alter column hero drop not null;

alter table posts add column if not exists seo_score  int;           -- 0–100, computed by the API on save
alter table posts add column if not exists trashed_at timestamptz;
alter table posts add column if not exists created_by uuid references staff_users(id) on delete set null;

create index if not exists posts_status_idx on posts (status, updated_at desc);

-- ── Daily views (dashboard traffic chart) ────────────────────────────────────

create table if not exists post_views_daily (
  post_id uuid not null references posts(id) on delete cascade,
  day     date not null,
  views   int  not null default 0,
  primary key (post_id, day)
);
create index if not exists post_views_daily_day_idx on post_views_daily (day);

create or replace function record_post_view(p_slug text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update posts set views = views + 1
   where slug = p_slug and status = 'published' and published_at <= now()
  returning id into v_id;
  if v_id is not null then
    insert into post_views_daily (post_id, day, views) values (v_id, (now() at time zone 'utc')::date, 1)
    on conflict (post_id, day) do update set views = post_views_daily.views + 1;
  end if;
end $$;
revoke execute on function record_post_view(text) from public, anon, authenticated;

-- Views per day for the last p_days days (missing days are zero).
create or replace function views_by_day(p_days int) returns table (day date, views bigint)
language sql stable security definer set search_path = public as $$
  select d::date, coalesce(sum(v.views), 0)
    from generate_series((now() at time zone 'utc')::date - (p_days - 1), (now() at time zone 'utc')::date, interval '1 day') d
    left join post_views_daily v on v.day = d::date
   group by d order by d;
$$;
revoke execute on function views_by_day(int) from public, anon, authenticated;

-- ── Media library ────────────────────────────────────────────────────────────

create table if not exists media (
  id          uuid primary key default gen_random_uuid(),
  path        text not null unique,            -- object path in the "media" bucket
  url         text not null,                   -- public URL (what posts store in ImageRef.src)
  kind        text not null check (kind in ('image','video')),
  mime        text not null,
  size        bigint not null default 0,
  width       int,
  height      int,
  duration    numeric,                         -- seconds, videos only
  filename    text not null,
  alt         text not null default '',
  caption     text not null default '',
  credit      text not null default '',
  focal_x     numeric not null default 50 check (focal_x between 0 and 100),
  focal_y     numeric not null default 50 check (focal_y between 0 and 100),
  uploaded_by uuid references staff_users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists media_created_idx on media (created_at desc);

-- Where each file is used: post heroes and bodies (any block), category covers, author avatars.
-- Trashed posts don't count, so a file only they use can be cleaned up.
create or replace function media_usage() returns table (media_id uuid, post_ids uuid[], other_uses int)
language sql stable security definer set search_path = public as $$
  select m.id,
         coalesce(array_agg(p.id) filter (where p.id is not null), '{}'),
         (select count(*)::int from categories c where c.cover->>'src' = m.url)
       + (select count(*)::int from authors a where a.avatar->>'src' = m.url)
    from media m
    left join posts p
      on p.status <> 'trash'
     and (p.hero->>'src' = m.url or strpos(p.blocks::text, m.url) > 0 or strpos(coalesce(p.video::text, ''), m.url) > 0)
   group by m.id;
$$;
revoke execute on function media_usage() from public, anon, authenticated;

-- SVG can carry scripts; the bucket is public, so only raster images and video are accepted.
update storage.buckets
   set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm']
 where id = 'media';

-- ── Row Level Security: server-only access ───────────────────────────────────

alter table staff_users      enable row level security;
alter table post_views_daily enable row level security;
alter table media            enable row level security;
