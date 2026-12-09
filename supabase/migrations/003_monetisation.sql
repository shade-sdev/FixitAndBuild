-- Fix It & Build — monetisation & distribution (Phase 5).
-- Run once in Supabase → SQL Editor, after 002_backoffice.sql. Safe to re-run.
--
-- Same access model as 001/002: RLS on, no policies; only the server (service-role key) reads or writes.

-- ── Site settings (one row) ──────────────────────────────────────────────────
-- `data` holds what the public site may read (name, tagline, logo, social links, AdSense ids…).
-- `secrets` holds integration tokens (Facebook Page token). The API never sends it to a browser.

create table if not exists site_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  secrets    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into site_settings (id) values (1) on conflict (id) do nothing;

drop trigger if exists site_settings_touch on site_settings;
create trigger site_settings_touch before update on site_settings for each row execute function touch_updated_at();

-- ── Redirects ────────────────────────────────────────────────────────────────

create table if not exists redirects (
  id          uuid primary key default gen_random_uuid(),
  from_path   text not null check (from_path ~ '^/[^?#\s]*$'),
  to_path     text not null check (length(to_path) between 1 and 2000),
  status      int  not null default 301 check (status in (301, 302)),
  hits        int  not null default 0,
  last_hit_at timestamptz,
  created_at  timestamptz not null default now()
);
create unique index if not exists redirects_from_idx on redirects (lower(from_path));

create or replace function record_redirect_hit(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update redirects set hits = hits + 1, last_hit_at = now() where id = p_id;
$$;
revoke execute on function record_redirect_hit(uuid) from public, anon, authenticated;

-- ── Advertisers and direct campaigns ─────────────────────────────────────────

create table if not exists advertisers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 1 and 120),
  contact_name  text not null default '',
  contact_email text not null default '',
  website       text not null default '',
  notes         text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists advertisers_touch on advertisers;
create trigger advertisers_touch before update on advertisers for each row execute function touch_updated_at();

-- A campaign books one creative into one or more placements (ad formats) between two dates.
--   categories: category slugs it shows on (empty = everywhere)
--   freq_cap:   most times one reader sees it per day (0 = no cap; counted in the reader's browser)
--   weight:     share of the slot when several campaigns compete for it
create table if not exists ad_campaigns (
  id            uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references advertisers(id) on delete cascade,
  name          text not null check (length(name) between 1 and 120),
  status        text not null default 'active' check (status in ('active','paused')),
  starts_on     date not null default (now() at time zone 'utc')::date,
  ends_on       date,
  placements    text[] not null default '{}',
  categories    text[] not null default '{}',
  freq_cap      int  not null default 0 check (freq_cap between 0 and 100),
  weight        int  not null default 1 check (weight between 1 and 100),
  creative      jsonb not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists ad_campaigns_advertiser_idx on ad_campaigns (advertiser_id);
drop trigger if exists ad_campaigns_touch on ad_campaigns;
create trigger ad_campaigns_touch before update on ad_campaigns for each row execute function touch_updated_at();

create table if not exists ad_stats_daily (
  campaign_id uuid not null references ad_campaigns(id) on delete cascade,
  day         date not null,
  placement   text not null,
  impressions int  not null default 0,
  clicks      int  not null default 0,
  primary key (campaign_id, day, placement)
);
create index if not exists ad_stats_daily_day_idx on ad_stats_daily (day);

-- Counts only campaigns that are live today in a placement they booked.
create or replace function record_ad_event(p_campaign uuid, p_placement text, p_click boolean) returns void
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'utc')::date;
begin
  if not exists (
    select 1 from ad_campaigns
     where id = p_campaign and status = 'active' and p_placement = any(placements)
       and starts_on <= today and (ends_on is null or ends_on >= today)
  ) then return; end if;
  insert into ad_stats_daily (campaign_id, day, placement, impressions, clicks)
  values (p_campaign, today, p_placement, case when p_click then 0 else 1 end, case when p_click then 1 else 0 end)
  on conflict (campaign_id, day, placement) do update
    set impressions = ad_stats_daily.impressions + excluded.impressions,
        clicks      = ad_stats_daily.clicks + excluded.clicks;
end $$;
revoke execute on function record_ad_event(uuid, text, boolean) from public, anon, authenticated;

-- ── Social share queue ───────────────────────────────────────────────────────
--   facebook: posted to the Page by the server (needs a Page token in Settings)
--   x, pinterest, linkedin: no posting API here; the queue reminds you and opens their share page
--   sending: claimed by one server while it posts, so an item can't go out twice

create table if not exists social_posts (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references posts(id) on delete cascade,
  network      text not null check (network in ('facebook','x','pinterest','linkedin')),
  message      text not null default '' check (length(message) <= 5000),
  image_url    text,
  scheduled_at timestamptz not null default now(),
  status       text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  sent_at      timestamptz,
  external_url text,
  error        text,
  created_by   uuid references staff_users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists social_posts_due_idx on social_posts (status, scheduled_at);

-- ── Row Level Security: server-only access ───────────────────────────────────

alter table site_settings  enable row level security;
alter table redirects      enable row level security;
alter table advertisers    enable row level security;
alter table ad_campaigns   enable row level security;
alter table ad_stats_daily enable row level security;
alter table social_posts   enable row level security;
