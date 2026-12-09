-- Fix It & Build: Instagram in the social share queue. Run after 003_monetisation.sql. Safe to re-run.

alter table social_posts drop constraint if exists social_posts_network_check;
alter table social_posts
  add constraint social_posts_network_check
  check (network in ('facebook','instagram','x','pinterest','linkedin'));
