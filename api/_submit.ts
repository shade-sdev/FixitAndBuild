// The few writes the public site makes: newsletter signups, contact messages, helpful votes, views.
import type { ContactRequest, ContactTopic } from '../src/app/core/models/api.js';
import { HttpError, str } from './_http.js';
import { db } from './_supabase.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TOPICS: ContactTopic[] = ['general', 'correction', 'pitch', 'advertising', 'press'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function body(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function email(value: unknown): string {
  const v = str(value, 254)?.toLowerCase();
  if (!v || !EMAIL.test(v)) throw new HttpError(400, 'Enter a valid email address.');
  return v;
}

function slug(value: unknown): string {
  const v = str(value, 120);
  if (!v || !SLUG.test(v)) throw new HttpError(400, 'Unknown post.');
  return v;
}

export async function subscribe(raw: unknown): Promise<void> {
  const b = body(raw);
  if (str(b['website'])) return; // honeypot: bots fill every field; pretend it worked
  const row = { email: email(b['email']), status: 'active', source: str(b['source'], 40) ?? '', unsubscribed_at: null };
  // Re-subscribing someone who left is fine; it never reveals whether an address was already on the list.
  const { error } = await db().from('newsletter_subscribers').upsert(row, { onConflict: 'email' });
  if (error) throw error;
}

export async function contact(raw: unknown): Promise<void> {
  const b = body(raw) as Partial<Record<keyof ContactRequest, unknown>>;
  if (str(b.website)) return;
  const name = str(b.name, 120);
  const message = str(b.message, 5000);
  if (!name) throw new HttpError(400, 'Enter your name.');
  if (!message || message.length < 10) throw new HttpError(400, 'Write a message of at least 10 characters.');
  const topic = TOPICS.includes(b.topic as ContactTopic) ? (b.topic as ContactTopic) : 'general';
  const { error } = await db()
    .from('contact_messages')
    .insert({ name, email: email(b.email), topic, company: str(b.company, 120) ?? '', message });
  if (error) throw error;
}

export async function helpful(raw: unknown): Promise<void> {
  const b = body(raw);
  if (typeof b['helpful'] !== 'boolean') throw new HttpError(400, 'Missing vote.');
  const { error } = await db().rpc('record_helpful', { p_slug: slug(b['slug']), p_helpful: b['helpful'] });
  if (error) throw error;
}

export async function view(raw: unknown): Promise<void> {
  const { error } = await db().rpc('record_post_view', { p_slug: slug(body(raw)['slug']) });
  if (error) throw error;
}
