import { Author, Block, Category, ImageRef, Post } from '../src/app/core/models/content';

/**
 * Sample content loaded into Supabase by scripts/seed.mts (pnpm seed). Same shapes as the app.
 * Images are placeholders from picsum.photos (the Stitch mockup images need a Google sign-in).
 */

const img = (seed: string, alt: string, extra: Partial<ImageRef> = {}): ImageRef => ({
  src: `https://picsum.photos/seed/fib-${seed}/1600/900`,
  alt,
  width: 1600,
  height: 900,
  ...extra,
});

const avatar = (seed: string, alt: string): ImageRef => ({
  src: `https://picsum.photos/seed/fib-avatar-${seed}/160/160`,
  alt,
  width: 160,
  height: 160,
});

export const CATEGORIES: Category[] = [
  {
    slug: 'diy-repairs',
    name: 'DIY & Repairs',
    tone: 'diy',
    description: 'Step-by-step fixes for the things that break around the house — lamps, taps, appliances and more.',
    cover: img('cat-diy', 'Hand tools laid out on a workbench'),
  },
  {
    slug: 'home-improvement',
    name: 'Home Improvement',
    tone: 'home',
    description: 'Upgrades that make a home work better: flooring, insulation, storage and finishing touches.',
    cover: img('cat-home', 'Freshly laid oak floorboards'),
  },
  {
    slug: 'tech-fixes',
    name: 'Tech Fixes',
    tone: 'tech',
    description: 'Laptop, phone and console repairs you can do yourself with a driver kit and patience.',
    cover: img('cat-tech', 'Open laptop with exposed motherboard'),
  },
  {
    slug: 'tools-reviews',
    name: 'Tools & Reviews',
    tone: 'tools',
    description: 'Honest, long-term tests of the tools worth buying — and the ones that are not.',
    cover: img('cat-tools', 'Cordless power tools on a shelf'),
  },
  {
    slug: 'build-projects',
    name: 'Build Projects',
    tone: 'build',
    description: 'Weekend builds and heirloom furniture projects with full cut lists and plans.',
    cover: img('cat-build', 'Walnut sideboard in a workshop'),
  },
  {
    slug: 'guides',
    name: 'Guides',
    tone: 'guides',
    description: 'Fundamentals explained: materials, finishes, fasteners and shop safety.',
    cover: img('cat-guides', 'Workshop blueprints and calipers'),
  },
];

export const AUTHORS: Author[] = [
  {
    slug: 'samira-vance',
    name: 'Samira Vance',
    role: 'Senior workshop editor',
    bio: 'Samira has restored furniture for fifteen years and writes about hand tools, finishes and the patience it takes to do a job once.',
    avatar: avatar('samira', 'Samira Vance'),
    social: { instagram: 'https://instagram.com', x: 'https://x.com' },
  },
  {
    slug: 'marcus-chen',
    name: 'Marcus Chen',
    role: 'Repairs editor',
    bio: 'Licensed electrician turned writer. Marcus covers household repairs with a focus on doing them safely.',
    avatar: avatar('marcus', 'Marcus Chen'),
    social: { youtube: 'https://youtube.com', facebook: 'https://facebook.com' },
  },
  {
    slug: 'elena-rostova',
    name: 'Elena Rostova',
    role: 'Tools editor',
    bio: 'Elena runs our long-term tool tests: every review is at least three months of real shop use.',
    avatar: avatar('elena', 'Elena Rostova'),
    social: { linkedin: 'https://linkedin.com' },
  },
  {
    slug: 'devon-brooks',
    name: 'Devon Brooks',
    role: 'Tech writer',
    bio: 'Devon has opened more laptops than is reasonable and believes almost anything with screws can be fixed.',
    avatar: avatar('devon', 'Devon Brooks'),
    social: { x: 'https://x.com' },
  },
];

/** The showcase article: uses every block type so the renderer can be checked end to end. */
const lampBlocks: Block[] = [
  {
    type: 'paragraph',
    dropCap: true,
    text: 'Flea-market brass lamps are built to outlast modern plastic fixtures by decades, yet almost every vintage piece hides a dry-rotted cord inside its stem. Fortunately, rewiring a single-socket table lamp is one of the safest, most satisfying half-hour electrical repairs you can learn at home.',
  },
  {
    type: 'keyTakeaways',
    items: [
      'Use **18/2 SPT-1** or twisted rayon cloth wire rated for 300V.',
      "Tie an **Underwriter's knot** inside the socket cap for strain relief.",
      'Match polarity: ribbed/white wire to the silver screw, smooth/black to the brass screw.',
    ],
  },
  { type: 'heading', level: 2, text: 'Inspecting the brass shell & socket' },
  {
    type: 'paragraph',
    text: 'Unplug the lamp and remove the shade, harp and bulb. Look for the stamped `PRESS` mark near the base of the brass shell; squeezing gently releases the outer sleeve from the cap. Never force a seized shell with pliers, which can ovalize the thin brass.',
  },
  {
    type: 'paragraph',
    text: 'Inside, check the cardboard insulator sleeve. If it is brittle or scorched, replace the full [UL-listed socket assembly](/posts/best-lamp-sockets) — a cheap swap that eliminates *arcing* risks.',
  },
  {
    type: 'paragraph',
    text: 'While the socket is apart, look down the stem with a torch. Burrs on the threaded nipple are what chew through old insulation, so file them smooth before the new cord goes in.',
  },
  { type: 'heading', level: 3, text: 'Fishing new wire through curved stems' },
  {
    type: 'image',
    image: img('lamp-bench', 'Workbench laid out for a lamp restoration', {
      caption: 'Keep small brass set-screws in a magnetic tray while pulling the new cord.',
    }),
  },
  {
    type: 'quote',
    text: "Tape the stripped copper of the new cord to the old wire before pulling it out — you'll never fight a snag inside a curved gooseneck.",
    cite: 'Marcus Chen',
  },
  { type: 'callout', variant: 'tip', text: 'Rub a drop of dish soap on the cloth jacket if the stem has a tight 90-degree elbow.' },
  {
    type: 'callout',
    variant: 'warning',
    text: 'Always use a **polarized plug** when wiring a switched socket so the hot wire reaches the centre tab.',
  },
  {
    type: 'callout',
    variant: 'danger',
    text: 'Never test continuity or touch exposed copper while the lamp is plugged into a wall outlet.',
  },
  {
    type: 'callout',
    variant: 'note',
    text: 'Older European brass lamps may use 10mm metric threaded nipples rather than 1/8-IP pipe.',
  },
  {
    type: 'image',
    layout: 'wide',
    image: img('lamp-wide', 'Precision workshop tools laid out on a bench', {
      caption: 'A clean bench keeps insulation scraps away from brass threads.',
      credit: 'Fix It & Build Studio',
    }),
  },
  {
    type: 'gallery',
    caption: 'Socket, fittings and the finished wiring.',
    images: [
      img('lamp-g1', 'Close-up of a brass lamp socket'),
      img('lamp-g2', 'Assorted brass lamp fittings'),
      img('lamp-g3', 'Hand-drawn wiring diagram'),
    ],
  },
  {
    type: 'video',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: "Tying the Underwriter's knot and seating the brass cap",
    poster: img('lamp-video', 'Video thumbnail: hands tying a knot in lamp cord'),
    duration: '06:18',
    caption: "Video: tying the Underwriter's knot and seating the brass cap.",
  },
  {
    type: 'steps',
    title: 'Step-by-step rewiring',
    steps: [
      {
        title: 'Strip 5/8 inch of copper and tie the knot',
        text: "Split the two conductors 3 inches back, tie a snug Underwriter's knot, and strip 5/8 inch from each tip.",
        image: img('lamp-step1', 'Stripping the end of a lamp cord'),
      },
      {
        title: 'Wrap clockwise around the terminal screws',
        text: 'Ribbed/white wire to the **silver** screw; smooth/black wire to the **brass** screw. Tighten firmly.',
      },
      {
        title: 'Snap the sleeve and brass shell home',
        text: 'Check the insulator sits flush before clicking the brass shell into the cap.',
      },
    ],
  },
  {
    type: 'list',
    style: 'bullet',
    title: 'Common mistakes',
    items: ['Wrapping copper counter-clockwise', 'Skipping the strain-relief knot', 'Leaving stray copper strands'],
  },
  {
    type: 'list',
    style: 'numbered',
    title: 'Final safety checks',
    items: ['Tug-test the cord at the base', 'Check continuity with a multimeter', 'Make sure the switch clicks cleanly'],
  },
  {
    type: 'checklist',
    title: 'Tools & materials needed',
    items: [
      '8 ft 18/2 cloth-covered lamp cord',
      'UL-listed brass turn-knob socket',
      'Wire strippers and a flathead driver',
      'Polarized snap-on plug',
    ],
  },
  { type: 'heading', level: 2, text: 'Lamp cord types compared' },
  {
    type: 'paragraph',
    text: 'Not every cord suits every lamp. Here is how the three common types compare for restoration work.',
  },
  {
    type: 'table',
    headers: ['Cord type', 'Gauge', 'Best for'],
    rows: [
      ['Twisted rayon cloth', '18/2', 'Pre-1950s brass and ceramic lamps'],
      ['SPT-1 parallel', '18/2', 'Tight stems and mid-century bases'],
      ['SVT round jacket', '18/3', 'Grounded metal floor lamps'],
    ],
  },
  {
    type: 'prosCons',
    prosTitle: 'Pros of cloth-covered wire',
    consTitle: 'Cons to watch for',
    pros: ['Period-accurate texture and drape', 'Abrasion-resistant braided jacket'],
    cons: ['Slightly thicker outer diameter', 'Frays if not taped before cutting'],
  },
  {
    type: 'code',
    filename: 'polarity-checklist.txt',
    code: 'NEUTRAL (Ribbed / White)  -> Silver screw -> Wide plug blade\nHOT     (Smooth / Black)  -> Brass screw  -> Narrow plug blade',
  },
  {
    type: 'product',
    label: "Editor's pick · Affiliate",
    name: 'Precision wire stripper, 10–18 AWG',
    url: 'https://example.com/wire-stripper',
    image: img('lamp-product', 'Red-handled wire stripper'),
    rating: 4.8,
    price: '$24.95',
    cta: 'Check price',
  },
  {
    type: 'faq',
    items: [
      {
        question: 'Do vintage brass lamps need a 3-prong ground wire?',
        answer:
          'Table lamps with intact socket insulators and cord bushings are double-insulated, so a standard 2-prong **polarized** plug is code-compliant.',
      },
      {
        question: 'What wattage LED bulb is safe in an enclosed brass shell?',
        answer: 'Most new UL-listed sockets are rated up to 250W, so any 9–15W LED bulb runs cool and well within safe limits.',
      },
    ],
  },
];

/** Short generic body for the other sample posts. */
const body = (topic: string): Block[] => [
  {
    type: 'paragraph',
    dropCap: true,
    text: `${topic} looks intimidating the first time, but it breaks down into a handful of careful steps. This guide walks through each one, with the tools we actually reach for in the shop.`,
  },
  { type: 'heading', level: 2, text: 'Before you start' },
  {
    type: 'paragraph',
    text: 'Clear a work surface, gather your tools and give yourself more time than you think you need. Most mistakes happen when a job is rushed.',
  },
  {
    type: 'paragraph',
    text: 'Read every step once before picking up a tool. Knowing where the job ends makes the middle far less stressful.',
  },
  { type: 'callout', variant: 'tip', text: 'Photograph each stage as you take things apart — it is the best reassembly manual there is.' },
  {
    type: 'paragraph',
    text: 'Work slowly through the first pass. Speed comes with repetition, and **accuracy** matters far more than pace here.',
  },
  { type: 'heading', level: 2, text: 'Doing the work' },
  {
    type: 'paragraph',
    text: 'Follow the sequence below, checking your progress against the photos at each stage.',
  },
  {
    type: 'list',
    style: 'numbered',
    items: ['Prepare and protect the area', 'Remove the old part carefully', 'Fit and test the new part', 'Clean up and do a final check'],
  },
  {
    type: 'paragraph',
    text: 'Once everything is back together, test it properly before calling the job done. A five-minute check now saves an afternoon later.',
  },
];

interface Seed {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: string;
  author: string;
  date: string;
  tags: string[];
  imgAlt: string;
  featured?: boolean;
  video?: string;
  sponsor?: string;
}

const seeds: Seed[] = [
  {
    slug: 'hand-tuned-workbench',
    title: 'Why a hand-tuned bench still outlasts every shop gadget',
    subtitle: 'Six months flattening a laminated white oak top taught us more about accuracy than any new tool.',
    excerpt:
      'We spent six months flattening a laminated white oak top, fitting a twin-screw vise, and testing how a dead-flat reference surface transforms every repair.',
    category: 'build-projects',
    author: 'samira-vance',
    date: '2026-12-08T09:00:00Z',
    tags: ['workbench', 'hand-planes', 'joinery'],
    imgAlt: 'Sunlit oak workbench with brass calipers and a hand plane',
    featured: true,
  },
  {
    slug: 'laptop-fan-repaste',
    title: 'Drop laptop fan noise by 11 dB with a 20-minute repaste',
    subtitle: 'Dried thermal paste is the most common cause of a loud laptop — and the cheapest to fix.',
    excerpt: 'Dried thermal paste makes fans scream. A careful clean and repaste brought our test laptop back to near silence.',
    category: 'tech-fixes',
    author: 'devon-brooks',
    date: '2026-12-07T09:00:00Z',
    tags: ['thermal-paste', 'laptops'],
    imgAlt: 'Open laptop with the cooling fan exposed',
  },
  {
    slug: 'cordless-track-saws-tested',
    title: 'Six cordless track saws tested on 40 sheets of birch ply',
    subtitle: 'Bevel accuracy, dust capture and battery runtime across six shop saws.',
    excerpt: 'Bevel accuracy, dust capture and battery runtime across six shop saws.',
    category: 'tools-reviews',
    author: 'elena-rostova',
    date: '2026-12-06T09:00:00Z',
    tags: ['cordless', 'track-saws'],
    imgAlt: 'Cordless plunge track saw cutting plywood',
  },
  {
    slug: 'brushless-drill-sponsored',
    title: 'What a brushless motor actually changes in a drill',
    subtitle: 'Torque curves, runtime and heat, measured on the bench.',
    excerpt: 'We measured torque, runtime and heat to see where brushless motors earn their price.',
    category: 'tools-reviews',
    author: 'elena-rostova',
    date: '2026-12-05T09:00:00Z',
    tags: ['cordless', 'drills'],
    imgAlt: 'Brushless cordless drill on a workbench',
    sponsor: 'Northbench Tools',
  },
  {
    slug: 'oak-floor-squeaks',
    title: 'Silence squeaky oak floorboards without lifting them',
    subtitle: 'Three fixes, from talc to countersunk screws, for every kind of squeak.',
    excerpt: 'Three fixes, from talc to countersunk trim screws, that silence floors without lifting a board.',
    category: 'home-improvement',
    author: 'marcus-chen',
    date: '2026-12-04T09:00:00Z',
    tags: ['flooring', 'oak'],
    imgAlt: 'Oak floorboards with a brass countersink bit',
  },
  {
    slug: 'espresso-boiler-descale',
    title: 'Descale and reseal an espresso machine boiler',
    subtitle: 'Bring back pressure and temperature stability with a gasket kit and an afternoon.',
    excerpt: 'Restore pressure and temperature stability with a gasket kit, citric acid and an afternoon.',
    category: 'diy-repairs',
    author: 'marcus-chen',
    date: '2026-12-03T09:00:00Z',
    tags: ['appliances', 'espresso'],
    imgAlt: 'Espresso machine with its brass boiler exposed',
    video: '12:40',
  },
  {
    slug: 'walnut-sideboard-build',
    title: 'Build a mid-century walnut sideboard',
    subtitle: 'Full cut list, joinery plan and finishing schedule for a weekend-and-a-half build.',
    excerpt: 'Full cut list, joinery plan and finishing schedule for a weekend-and-a-half build.',
    category: 'build-projects',
    author: 'samira-vance',
    date: '2026-12-02T09:00:00Z',
    tags: ['joinery', 'walnut', 'furniture'],
    imgAlt: 'Handcrafted walnut sideboard cabinet',
    video: '18:05',
  },
  {
    slug: 'router-dado-jig',
    title: 'Cut perfect dados with a shop-made router jig',
    subtitle: 'A two-fence jig that sizes itself to the shelf you are fitting.',
    excerpt: 'A two-fence jig that sizes itself to the shelf you are fitting — no measuring required.',
    category: 'guides',
    author: 'samira-vance',
    date: '2026-12-01T09:00:00Z',
    tags: ['router', 'jigs', 'joinery'],
    imgAlt: 'Plunge router cutting a dado groove',
    video: '09:12',
  },
  {
    slug: 'miter-saw-calibration',
    title: 'Calibrate a miter saw in 10 minutes',
    subtitle: 'The five-cut method, explained with a cheap square and a sheet of MDF.',
    excerpt: 'The five-cut method, explained with a cheap square and a sheet of MDF.',
    category: 'guides',
    author: 'elena-rostova',
    date: '2026-11-29T09:00:00Z',
    tags: ['calibration', 'miter-saw'],
    imgAlt: 'Miter saw blade next to an engineer square',
  },
  {
    slug: 'oil-finishes-white-oak',
    title: 'The best oil finishes for white oak',
    subtitle: 'Six finishes, six boards, one year of sunlight and spilled coffee.',
    excerpt: 'Six finishes, six boards, one year of sunlight and spilled coffee.',
    category: 'guides',
    author: 'samira-vance',
    date: '2026-11-27T09:00:00Z',
    tags: ['finishing', 'oak'],
    imgAlt: 'Oak sample boards with different oil finishes',
  },
  {
    slug: 'slow-drain-popup',
    title: 'Fix a slow-draining brass pop-up',
    subtitle: 'Clear the hair trap and adjust the linkage in fifteen minutes.',
    excerpt: 'Clear the hair trap and adjust the pivot linkage in fifteen minutes, no plumber needed.',
    category: 'diy-repairs',
    author: 'marcus-chen',
    date: '2026-11-25T09:00:00Z',
    tags: ['plumbing', 'bathroom'],
    imgAlt: 'Brass basin pop-up waste removed from a sink',
  },
  {
    slug: 'usb-c-soldering-irons',
    title: 'USB-C soldering irons compared',
    subtitle: 'Five pocket irons tested on through-hole and surface-mount work.',
    excerpt: 'Five pocket irons tested on through-hole and surface-mount work.',
    category: 'tools-reviews',
    author: 'devon-brooks',
    date: '2026-11-22T09:00:00Z',
    tags: ['soldering', 'electronics'],
    imgAlt: 'USB-C soldering iron on a silicone mat',
  },
  {
    slug: 'loft-insulation-weekend',
    title: 'Insulate a loft in a weekend',
    subtitle: 'Materials, depths and the ventilation gap most people forget.',
    excerpt: 'Materials, depths and the ventilation gap most people forget.',
    category: 'home-improvement',
    author: 'marcus-chen',
    date: '2026-11-20T09:00:00Z',
    tags: ['insulation', 'energy'],
    imgAlt: 'Rolls of mineral wool insulation in a loft',
  },
  {
    slug: 'cracked-phone-screen',
    title: 'Replace a cracked phone screen at your kitchen table',
    subtitle: 'Heat, suction and a lot of patience: the full walkthrough.',
    excerpt: 'Heat, suction and a lot of patience: the full walkthrough for a common repair.',
    category: 'tech-fixes',
    author: 'devon-brooks',
    date: '2026-11-18T09:00:00Z',
    tags: ['phones', 'screens'],
    imgAlt: 'Phone with a cracked screen next to repair tools',
  },
];

const lampPost: Post = {
  id: 'p-lamp',
  slug: 'rewire-vintage-brass-lamp',
  title: 'How to rewire a vintage brass table lamp in 30 minutes',
  subtitle:
    'Brittle, cracking lamp cords are a quiet fire hazard. Replacing them with UL-listed cloth wire takes three basic hand tools and restores heirloom lighting safely.',
  excerpt: 'Swap brittle rubber insulation for woven cloth cord and a polarized plug — a safe, 30-minute repair.',
  categorySlug: 'diy-repairs',
  tags: ['wiring', 'lamps', 'electrical'],
  authorSlug: 'marcus-chen',
  publishedAt: '2026-12-08T07:00:00Z',
  updatedAt: '2026-12-09T07:00:00Z',
  hero: img('lamp-hero', 'Vintage brass table lamp socket and braided cloth cord on a birch workbench', {
    caption: '18-gauge twisted rayon-covered lamp cord paired with a solid turned-brass socket.',
    credit: 'Fix It & Build Studio',
  }),
  blocks: lampBlocks,
  seo: {
    title: 'Rewire a vintage brass lamp in 30 minutes (safe, step by step)',
    description:
      'Replace a brittle lamp cord with UL-listed cloth wire: tools, polarity, the Underwriter’s knot and safety checks, step by step.',
    schemaType: 'HowTo',
  },
};

export const POSTS: Post[] = [
  lampPost,
  ...seeds.map(
    (s, i): Post => ({
      id: `p-${i + 1}`,
      slug: s.slug,
      title: s.title,
      subtitle: s.subtitle,
      excerpt: s.excerpt,
      categorySlug: s.category,
      tags: s.tags,
      authorSlug: s.author,
      publishedAt: s.date,
      updatedAt: s.date,
      hero: img(s.slug, s.imgAlt),
      blocks: body(s.title),
      featured: s.featured,
      video: s.video ? { duration: s.video } : undefined,
      sponsor: s.sponsor ? { name: s.sponsor, url: 'https://example.com' } : undefined,
    }),
  ),
].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
