/**
 * Prompts the backoffice copies for an outside AI chat (ChatGPT, Claude, Gemini…). The site never
 * calls an AI itself: staff paste the prompt into their AI, add their details, and paste the answer
 * back. The JSON format here matches docs/content-format.md and is read by ai-import.ts.
 */

export interface PromptCategory {
  slug: string;
  name: string;
}

export interface PromptImage {
  ref: string;
  filename: string;
  alt: string;
}

const SITE = `"Fix It & Build" (practical home repairs, tool reviews and weekend builds; calm, expert, encouraging tone; sentence case headlines; US English)`;

/** The post format, written for an AI. */
export const CONTENT_FORMAT = `Return ONE JSON object and nothing else (no commentary, no Markdown around it):

{
  "title": "Headline, at most 70 characters",
  "subtitle": "One or two sentences shown under the headline",
  "excerpt": "Card text and fallback meta description, at most 160 characters",
  "category": "category-slug",
  "tags": ["lowercase-hyphenated", "tag-slugs"],
  "hero": { "ref": "hero", "alt": "What the image shows" },
  "seo": { "title": "At most 60 characters, keyword first", "description": "At most 160 characters", "focusKeyword": "the phrase people search for", "schemaType": "BlogPosting | HowTo | Review" },
  "blocks": [ ...blocks in reading order... ]
}

Block types (use only these fields):
- { "type": "paragraph", "text": INLINE, "dropCap": true }   (dropCap only on the very first paragraph)
- { "type": "heading", "level": 2 or 3, "text": "..." }   (H2 sections, H3 sub-sections; never skip a level)
- { "type": "keyTakeaways", "title": "...", "items": [INLINE, ...] }   (near the top)
- { "type": "image", "image": IMAGE, "layout": "content" or "wide" }
- { "type": "gallery", "images": [IMAGE, IMAGE, ...], "caption": "..." }   (2–6 images)
- { "type": "video", "url": "https://youtube.com/watch?v=...", "title": "...", "caption": "...", "duration": "06:18" }
- { "type": "quote", "text": "...", "cite": "..." }
- { "type": "callout", "variant": "tip" | "warning" | "danger" | "note", "title": "...", "text": INLINE }
- { "type": "list", "style": "bullet" | "numbered", "title": "...", "items": [INLINE, ...] }
- { "type": "checklist", "title": "Tools & materials", "items": [INLINE, ...] }
- { "type": "steps", "title": "...", "steps": [{ "title": "...", "text": INLINE, "image": IMAGE }, ...] }   (image optional)
- { "type": "table", "title": "...", "headers": ["...", "..."], "rows": [["...", "..."], ...] }   (first column is the row header)
- { "type": "prosCons", "pros": ["..."], "cons": ["..."] }
- { "type": "code", "code": "...", "filename": "...", "language": "..." }
- { "type": "product", "name": "...", "url": "https://...", "image": IMAGE, "rating": 4.5, "price": "$129", "store": "Amazon", "label": "Best overall", "cta": "Check price" }
- { "type": "faq", "title": "Frequently asked questions", "items": [{ "question": "...", "answer": INLINE }, ...] }   (last)
- { "type": "divider" }

IMAGE is a placeholder: { "ref": "short-name", "alt": "What the image shows, for screen readers", "caption": "optional" }.
Every IMAGE needs a different "ref" and a descriptive "alt".

INLINE text may use only **bold**, *italic*, \`code\` and [link text](https://...) or [link text](/posts/slug). No HTML, no headings, no line breaks.`;

function categoryList(categories: PromptCategory[]): string {
  return categories.length
    ? `Pick "category" from these slugs: ${categories.map((c) => `${c.slug} (${c.name})`).join(', ')}.`
    : 'Leave "category" empty.';
}

/**
 * AI Writer: the staff member's notes (a topic and facts, rough notes or a full draft) and photos, to be
 * written up and structured by the AI, which places the photos and may ask for more.
 */
export function writerPrompt(
  notes: string,
  images: PromptImage[],
  categories: PromptCategory[],
  suggestPhotos: boolean,
): string {
  const photoRules: string[] = [];
  if (images.length) {
    photoRules.push(
      `I have attached these photos (file names below). Look at each one and place it where it fits the text best: as the hero, as an image block right after the paragraph it illustrates, or as the image of the matching step. Use exactly these refs for them and don't use a photo twice. Leave out a photo that fits nowhere.
${images.map((i) => `- ref "${i.ref}": file ${i.filename}${i.alt ? ` (described as: ${i.alt})` : ''}`).join('\n')}`,
      'Write a specific "alt" for every photo you place, based on what you see.',
      'Add a "placements" list to the JSON object, one entry per attached photo: { "ref": "...", "reason": "one sentence on why it goes there", "confidence": "high" | "medium" | "low" }.',
    );
    photoRules.push(
      suggestPhotos
        ? 'Where another photo would really help (a step nobody can picture, a finished result), you may add up to 4 more IMAGE placeholders with new refs named after what the photo should show, e.g. "sanding-the-edge"; I will take those photos. If no attached photo suits the hero, add one for it too.'
        : "Don't add any other image placeholders. If no attached photo suits the hero, set \"hero\" to null.",
    );
  } else {
    photoRules.push(
      suggestPhotos
        ? 'I have no photos yet. Add an IMAGE placeholder wherever a photo would help (the hero always has one). Name each "ref" after what the photo should show, e.g. "sanding-the-edge"; I will take or upload photos for them.'
        : 'Don’t add any image placeholders: set "hero" to null and use no image, gallery, product image or step image.',
    );
  }
  return `You are writing and editing a blog post for ${SITE}.

${CONTENT_FORMAT}

Rules:
- My notes below are the source. If they're a full draft, keep my facts, steps, measurements and voice, and fix spelling and grammar. If they're notes or a topic, write the full post from them.
- Don't invent measurements, prices, test results or product details that aren't in my notes; where one would help, write it generally.
- Start with a drop-cap paragraph, then keyTakeaways. Use H2 sections with H3 sub-sections. Include steps and a checklist for how-to topics. Add callouts where safety or a common mistake matters.
- End with an faq of 3–5 questions people actually search for.
${photoRules.map((r) => `- ${r}`).join('\n')}
- ${categoryList(categories)}
- Keep seo.title at most 60 and seo.description at most 160 characters.

My notes:

${notes.trim()}
`;
}

export function altTextPrompt(filename: string, url: string, context = ''): string {
  return `Write alt text for the attached photo (${filename}${/^https:\/\//.test(url) ? `, also at ${url}` : ''}) for ${SITE}.
${context ? `It's used in: ${context}\n` : ''}Describe what matters in the photo in one sentence of at most 125 characters. Don't start with "Image of" or "Photo of". Reply with the alt text only.`;
}

export function metaDescriptionPrompt(post: {
  title: string;
  focusKeyword: string;
  text: string;
}): string {
  return `Write the meta description (the snippet under the link in Google) for this post on ${SITE}.
Rules: 120–155 characters, active voice, ${post.focusKeyword ? `include "${post.focusKeyword}" naturally, ` : ''}tell the reader what they'll learn or get, no quotation marks. Reply with the description only.

Title: ${post.title}

Post:
${post.text.slice(0, 6000)}`;
}
