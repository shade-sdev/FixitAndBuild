# Post content format (for AI output)

Every post is one JSON object. The AI writes it, the backoffice imports it (Phase 4), Supabase stores it and
the site renders it. TypeScript source of truth: `src/app/core/models/content.ts`.

## Post

```jsonc
{
  "title": "How to rewire a vintage brass table lamp in 30 minutes",   // H1, ≤ 70 chars
  "subtitle": "One or two sentences shown under the headline.",
  "excerpt": "Card text and fallback meta description, ≤ 160 chars.",
  "category": "diy-repairs",                                         // category slug
  "tags": ["wiring", "lamps"],                                       // tag slugs, lowercase-hyphenated
  "hero": { "ref": "hero", "alt": "Describe the image for screen readers" },
  "seo": {
    "title": "≤ 60 chars, keyword first",
    "description": "≤ 160 chars",
    "schemaType": "HowTo"                                            // BlogPosting | HowTo | Review
  },
  "blocks": [ /* see below */ ]
}
```

### Images

The AI doesn't know final URLs, so images are placeholders: `{ "ref": "step-1", "alt": "…", "caption": "…" }`.
On import each `ref` is matched to an uploaded image (photos you attached keep the refs AI Writer gave them; photos the AI asks for are matched by file name or chosen from the library)
and replaced with `src`, `width` and `height`. `alt` is always required.

### Inline text

Text fields marked *inline* accept only: `**bold**`, `*italic*`, `` `code` ``, `[link text](https://…)` or
`[link text](/posts/slug)`. No HTML — it is shown as plain text.

## Blocks

| type | fields | notes |
|---|---|---|
| `paragraph` | `text` (inline), `dropCap?` | Set `dropCap: true` on the first paragraph only. |
| `heading` | `level` (2 or 3), `text`, `id?` | Builds the table of contents. Don't skip levels. |
| `keyTakeaways` | `items[]` (inline), `title?` | Put near the top. |
| `image` | `image`, `layout?` (`content` \| `wide`) | |
| `gallery` | `images[]`, `caption?` | 2–6 images. |
| `video` | `url` (YouTube or file), `title`, `poster?`, `caption?`, `duration?` | |
| `quote` | `text`, `cite?` | Pull quote. |
| `callout` | `variant` (`tip` \| `warning` \| `danger` \| `note`), `text` (inline), `title?` | |
| `list` | `style` (`bullet` \| `numbered`), `items[]` (inline), `title?` | |
| `checklist` | `title`, `items[]` (inline) | Tools & materials. Feeds HowTo `tool`. |
| `steps` | `title?`, `steps[]`: `{ title, text (inline), image? }` | Feeds HowTo structured data. |
| `table` | `headers[]`, `rows[][]`, `title?` | First column is the row header. |
| `prosCons` | `pros[]`, `cons[]`, `prosTitle?`, `consTitle?` | |
| `code` | `code`, `filename?`, `language?` | |
| `product` | `name`, `url`, `image?`, `rating?` (0–5), `price?`, `store?`, `label?`, `cta?` | Affiliate links get `rel="sponsored"`; `store` shows as “$89 at Amazon”. |
| `faq` | `items[]`: `{ question, answer (inline) }`, `title?` | Put last. Feeds FAQPage structured data. |
| `divider` | — | |
| `ad` | — | Optional. Without any, ads are placed automatically (after paragraph 3, then mid-article). |

## Photo placements

When photos are attached, answers add `"placements"`: one `{ "ref", "reason", "confidence": "high" | "medium" | "low" }`
per photo, shown next to each photo so the editor can check or move it. `seo.focusKeyword` is optional.

## Prompt template for the AI

The backoffice copies the full, current prompts from `src/app/core/content/ai-prompts.ts` (with the person's notes, photo list and the site's category slugs). The short version:

> Write a blog post for "Fix It & Build" (practical repairs, tool reviews and weekend builds; calm, expert,
> encouraging tone; sentence case headlines). Return **only** JSON matching this format: {paste this file}.
> Rules: start with a drop-cap paragraph, then `keyTakeaways`; use H2 sections with H3 sub-sections;
> include `steps` and a `checklist` for how-to topics; end with a `faq` of 3–5 questions people actually
> search for. Use image placeholders (`ref`) wherever a photo would help, with descriptive `alt` text.
> Keep `seo.title` ≤ 60 and `seo.description` ≤ 160 characters.
