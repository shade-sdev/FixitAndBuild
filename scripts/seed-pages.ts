import { Block } from '../src/app/core/models/content';

/**
 * Starter content for the information pages. Loaded by scripts/seed.mts and edited later in the
 * backoffice. The legal pages are a sensible starting point, not legal advice: have them reviewed
 * before launch.
 */
export interface SeedPage {
  slug: string;
  title: string;
  eyebrow: string;
  intro: string;
  description: string;
  blocks: Block[];
}

export const PAGES: SeedPage[] = [
  {
    slug: 'about',
    eyebrow: 'Our mission',
    title: 'Make fixing and building feel calm, approachable and worth doing',
    intro:
      'We publish tested repair guides, independent tool reviews and honest build plans, written by people who actually hold the wrench.',
    description: 'Who we are, how we test, and why Fix It & Build exists.',
    blocks: [
      { type: 'heading', level: 2, text: 'Why we started' },
      {
        type: 'paragraph',
        dropCap: true,
        text: 'Too many repair guides bury one screw size under two thousand words and a wall of pop-ups. We wanted the opposite: clear steps, real photos, the exact parts, and the safety notes that matter — in a page that loads fast and reads calmly.',
      },
      { type: 'heading', level: 2, text: 'What we stand for' },
      {
        type: 'keyTakeaways',
        title: 'Our principles',
        items: [
          '**Tested, never guessed.** Every repair and review is done and photographed in a real workshop.',
          '**Right to repair.** Fixing what you already own is the simplest environmental win.',
          '**Honest reviews.** Sponsors never see a review before it is published, and sponsored posts are always labelled.',
          '**Safety first.** If a job needs a licensed professional, we say so plainly.',
        ],
      },
      { type: 'heading', level: 2, text: 'How we make money' },
      {
        type: 'paragraph',
        text: 'Fix It & Build is free to read. It is funded by clearly marked advertising and occasional sponsored posts. Ads sit in fixed boxes so they never push the text around, and you choose which cookies we use in [cookie settings](/cookies).',
      },
      {
        type: 'callout',
        variant: 'tip',
        title: 'Got a repair you want covered?',
        text: 'Send it through the [contact page](/contact) — many of our best guides started as a reader question.',
      },
    ],
  },
  {
    slug: 'contact',
    eyebrow: 'Get in touch',
    title: 'Contact us',
    intro: 'Have a repair tip, a correction, a tool to test or a partnership idea? Send us a note and an editor will reply.',
    description: 'Send the Fix It & Build editors a correction, a guide idea or a partnership enquiry.',
    blocks: [
      {
        type: 'list',
        style: 'bullet',
        title: 'Before you write',
        items: [
          '**Corrections:** include the article link and what needs fixing — we update guides quickly and note the change.',
          '**Repair questions:** a photo description and the model number help us answer faster.',
          '**Advertising:** see [advertise with us](/advertise) for formats and the media kit.',
        ],
      },
    ],
  },
  {
    slug: 'advertise',
    eyebrow: 'Partner with Fix It & Build',
    title: 'Reach builders, makers and fixers',
    intro:
      'Put your tools, materials and workshop gear in front of homeowners, woodworkers and repair enthusiasts — in calm, uncluttered pages readers trust.',
    description: 'Advertising formats, sponsored posts and how to work with Fix It & Build.',
    blocks: [
      { type: 'heading', level: 2, text: 'Ad formats built for zero layout shift' },
      {
        type: 'paragraph',
        text: 'Every placement has a fixed, reserved box and a clear “Advertisement” or “Sponsored” label, so pages never jump while reading and your brand sits in a trustworthy context.',
      },
      {
        type: 'table',
        title: 'Placements',
        headers: ['Format', 'Size', 'Where it appears'],
        rows: [
          ['Leaderboard', '728×90 · 320×100 mobile', 'Top of home, article and category pages'],
          ['Sidebar rectangle', '300×250', 'Top of the sidebar on every page'],
          ['Half page', '300×600', 'Sidebar, sticky on long articles'],
          ['In-article', 'Full width × 120', 'Between sections of an article'],
          ['In-feed', 'Full width × 120', 'Between posts on home, category and tag pages'],
        ],
      },
      { type: 'heading', level: 2, text: 'Sponsored posts' },
      {
        type: 'paragraph',
        text: 'We write sponsored guides and reviews in our own voice, test the product ourselves, and label them “Sponsored by” at the top. Links are marked as sponsored for search engines.',
      },
      {
        type: 'checklist',
        title: 'Every campaign includes',
        items: [
          'Placement and date targeting by category',
          'Frequency capping',
          'Impression and click reporting',
          'Creative review within two working days',
        ],
      },
    ],
  },
  {
    slug: 'privacy',
    eyebrow: 'Legal',
    title: 'Privacy policy',
    intro: 'What we collect, why, and the choices you have.',
    description: 'How Fix It & Build collects, uses and protects personal data.',
    blocks: [
      { type: 'heading', level: 2, text: 'Information we collect' },
      {
        type: 'paragraph',
        text: 'We collect only what you choose to share — your email address when you subscribe to the newsletter, and your name, email and message when you contact us — plus basic, aggregated usage data such as page views.',
      },
      { type: 'heading', level: 2, text: 'Cookies and advertising' },
      {
        type: 'paragraph',
        text: 'Essential cookies keep the site working. Analytics and advertising cookies, including those set by Google AdSense, are used only if you allow them. Third-party vendors, including Google, may use cookies to serve ads based on your visits to this and other sites. You can change your choice at any time in [cookie settings](/cookies).',
      },
      { type: 'heading', level: 2, text: 'Newsletter data' },
      {
        type: 'paragraph',
        text: 'Your email address is used only to send the newsletter. Every issue has a one-click unsubscribe link, and we never sell or rent the list.',
      },
      { type: 'heading', level: 2, text: 'Your rights' },
      {
        type: 'list',
        style: 'bullet',
        items: [
          'Access the personal data we hold about you',
          'Ask us to correct or delete it',
          'Withdraw consent for cookies or the newsletter at any time',
          'Complain to your local data protection authority',
        ],
      },
      { type: 'heading', level: 2, text: 'Contact' },
      { type: 'paragraph', text: 'For any privacy request, write to us through the [contact page](/contact).' },
    ],
  },
  {
    slug: 'terms',
    eyebrow: 'Legal',
    title: 'Terms of use',
    intro: 'The rules for using Fix It & Build and the content we publish.',
    description: 'Terms of use for the Fix It & Build website.',
    blocks: [
      { type: 'heading', level: 2, text: 'Using our guides' },
      {
        type: 'paragraph',
        text: 'Our guides are for general information. Repairs involving mains electricity, gas or structural work can be dangerous; follow local regulations and use a qualified professional when in doubt. You carry out any work at your own risk.',
      },
      { type: 'heading', level: 2, text: 'Content and copyright' },
      {
        type: 'paragraph',
        text: 'Text, photos and videos on this site belong to Fix It & Build or its contributors. You may share links and short quotes with credit; please ask before republishing anything else.',
      },
      { type: 'heading', level: 2, text: 'Affiliate and sponsored links' },
      {
        type: 'paragraph',
        text: 'Some links earn us a commission or are paid placements. They are labelled, and they never change our verdicts.',
      },
      { type: 'heading', level: 2, text: 'Changes' },
      { type: 'paragraph', text: 'We may update these terms; the date at the top shows the latest version.' },
    ],
  },
  {
    slug: 'cookies',
    eyebrow: 'Legal',
    title: 'Cookie policy',
    intro: 'Which cookies we use and how to change your choice.',
    description: 'The cookies Fix It & Build uses and how to manage them.',
    blocks: [
      {
        type: 'table',
        title: 'Cookie categories',
        headers: ['Category', 'Purpose', 'Default'],
        rows: [
          ['Essential', 'Remember your theme and cookie choices; keep the site secure', 'Always on'],
          ['Analytics', 'Count visits and popular articles, in aggregate', 'Off until you allow it'],
          ['Advertising', 'Show and measure ads, including Google AdSense', 'Off until you allow it'],
        ],
      },
      { type: 'heading', level: 2, text: 'Changing your choice' },
      {
        type: 'paragraph',
        text: 'Use the **Cookie settings** button in the footer at any time. Turning a category off stops new cookies from being set; you can also clear existing cookies in your browser settings.',
      },
    ],
  },
];
