/**
 * Everything a visitor reads on Atlas lives in this one file.
 *
 * PLACEHOLDERS: every string in [square brackets] is a placeholder to replace
 * with your own words before launch. In `npm run dev` the browser console
 * lists how many are left. The project names below are candidates from the
 * plan; swap in the three or four you choose.
 */

export interface Project {
  slug: string;
  title: string;
  year: string;
  role: string;
  /** One line for the peak label and the work list. */
  summary: string;
  problem: string;
  built: string;
  learned: string;
  tools: string[];
  /** Live link or repository. Leave empty to hide the button. */
  link: string;
  /** Words on the button. */
  linkLabel?: string;
  /** Colour of the project's generated cover and its peak on the map. */
  accent: string;
  /** Screenshot or video files in public/work/<slug>/. Empty shows the generated cover instead. */
  media: { src: string; alt: string }[];
  /** A smaller picture for the work list and the hover preview. Empty uses the first picture in media. */
  cover?: string;
  /** Day the project shipped (YYYY-MM-DD). Its peak rises at that point in the flight. Empty spreads peaks evenly. */
  date: string;
  /**
   * Three steps drawn as small diagrams on the project page, for projects with
   * no screenshots yet. Once real pictures go in media, the pictures win.
   */
  steps?: { word: string; line: string; mark: StepMark }[];
}

export type StepMark = 'save' | 'sort' | 'return' | 'collect' | 'connect' | 'build';

/*
 * DRAFT COPY: the words below are a first draft written from what you have
 * said about each project. Read every line and change anything that isn't how
 * you would say it. Strings in [square brackets] are still placeholders.
 */
export const person = {
  name: 'Md Ashfaq',
  statement: 'I build websites that move, and the tools that help other people build them.',
  /** Your first public repository. Leave the name empty to hide that line. */
  firstRepo: { name: '', date: '' },
  bio: [
    'I am a developer in Lucknow who builds interactive websites: type that reacts, pictures that bend under your hand, and transitions that carry you from one idea to the next. Most of what I make starts as a sketch and ends as an open repository.',
    'I am also studying to become a data analyst, which is why this site is drawn from data. Every square in my name at the top is one day of my own code. Next I want to work with teams who care about how things feel as much as how they work.',
  ],
  photo: { src: '', alt: 'Portrait of Md Ashfaq' },
  tools: ['TypeScript', 'Three.js', 'GSAP', 'React', 'Vite', 'SwiftUI', 'Claude Code'],
  links: {
    /** Leave empty to hide. */
    email: '',
    github: 'https://github.com/mdashfaqh14',
    x: 'https://x.com/mdashfaqh07',
  },
  colophon: 'Set in Inter Tight, Instrument Serif and JetBrains Mono. Built with GSAP, Lenis and Vite. The name is drawn from public GitHub contributions.',
};

export const projects: Project[] = [
  {
    slug: 'trivionix',
    title: 'TRIVIONIX',
    year: '2026',
    role: 'Design and build',
    summary: 'A studio site in red, blue and white, made of playable sections.',
    problem: 'Most studio sites tell you they are creative. TRIVIONIX had to show it in the first second, with a site where every section can be touched and played with.',
    built: 'A from-scratch site with a wave-text hero, sections that hand over to each other instead of stacking, and a glowing dome footer. The team page pairs a masked portrait of me with a portrait of Claude drawn entirely from the word "claude". I planned it step by step and signed off each stage before the next.',
    learned: 'Knowing when to stop. After many hero prototypes I kept the first wave-text version, because it was already the strongest.',
    tools: ['TypeScript', 'GSAP', 'Three.js'],
    link: 'https://mdashfaqh14.github.io/trivionix1/',
    linkLabel: 'Visit the live site',
    accent: '#e5493f',
    cover: 'work/trivionix/cover.jpg',
    media: [
      { src: 'work/trivionix/hero.jpg', alt: 'The TRIVIONIX home page, with both of our cursors on the wordmark' },
      { src: 'work/trivionix/layers.jpg', alt: 'Seven words, seven layers: the services as a stack' },
      { src: 'work/trivionix/team.jpg', alt: 'Two of us, one studio: the team section' },
      { src: 'work/trivionix/polish.jpg', alt: 'The invisible polish, as a timeline' },
    ],
    date: '',
  },
  {
    slug: 'site-director',
    title: 'Site Director',
    year: '2026',
    role: 'Creator',
    summary: 'An open-source skill that makes AI models build premium websites, not templates.',
    problem: 'AI tools can make a website in minutes, but the results look the same and feel cheap. Site Director asks a few questions first, then directs the model like a creative lead would.',
    built: 'A Claude Code skill that interviews you about the site, picks a direction, and builds it with real motion, transitions and 3D. Two demo sites, Tidewright and KALK Studio, were made with it and published as their own repositories.',
    learned: 'Good results come from good constraints. The questions the skill asks matter more than the code it writes.',
    tools: ['Claude Code', 'Three.js', 'GSAP'],
    link: 'https://mdashfaqh14.github.io/site-director/',
    linkLabel: 'Visit the live site',
    accent: '#f2b36b',
    cover: 'work/site-director/cover.jpg',
    media: [
      { src: 'work/site-director/hero.jpg', alt: 'The Site Director home page' },
      { src: 'work/site-director/tidewright.jpg', alt: 'Tidewright, a demo made with the skill' },
      { src: 'work/site-director/kalk.jpg', alt: 'KALK Studio, a second demo made with the skill' },
      { src: 'work/site-director/demos.jpg', alt: 'Same skill, five different worlds' },
    ],
    date: '',
  },
  {
    slug: 'atodly',
    title: 'Atodly',
    year: '2026',
    role: 'Design and build',
    summary: 'A save-it-for-later app that sorts your links from Instagram and Threads on its own.',
    problem: 'Saved posts disappear into a pile you never open again. Atodly sorts each saved link for you and brings it back when you have time.',
    built: 'A web app first, so anyone can help build it: inbox, focus mode, collections and tags, with saved links described and sorted automatically. Each theme changes everything, from card size and shadows to how buttons move.',
    learned: 'Starting on the web instead of waiting for the perfect native setup got it into people’s hands far sooner.',
    tools: ['React', 'Vite', 'PWA'],
    link: '',
    accent: '#b9a4ff',
    media: [],
    date: '',
    steps: [
      { word: 'Save', line: 'Save a post from Instagram or Threads the moment you see it.', mark: 'save' },
      { word: 'Sort', line: 'Each saved link is described and sorted on its own, into collections and tags.', mark: 'sort' },
      { word: 'Return', line: 'It comes back when you have time, in your inbox or in focus mode.', mark: 'return' },
    ],
  },
  {
    slug: 'template-collection',
    title: 'Template collection',
    year: 'In progress',
    role: 'Creator',
    summary: 'A large, easy library of website templates that AI models can learn from.',
    problem: 'People starting out can tell when a site looks amateur, but not how to fix it. A good template is the fastest teacher.',
    built: 'A growing collection of templates of every kind, with an MCP server and skills so AI models can use them to build better sites. It launches free first.',
    learned: 'Still being written. This peak is still rising.',
    tools: ['TypeScript', 'MCP', 'Claude Code'],
    link: '',
    accent: '#5fd0c0',
    media: [],
    date: '',
    steps: [
      { word: 'Collect', line: 'Templates of every kind, gathered into one large, easy library.', mark: 'collect' },
      { word: 'Connect', line: 'An MCP server and skills let AI models reach the whole collection.', mark: 'connect' },
      { word: 'Build', line: 'The models learn from good templates and build better sites.', mark: 'build' },
    ],
  },
];

/**
 * The lab: smaller sites, each a live page on GitHub Pages. The pictures are
 * screenshots of those pages, kept in public/work/lab/.
 */
export interface LabItem { title: string; kind: string; note: string; year: string; src: string; link: string }

export const lab: LabItem[] = [
  {
    title: 'Trivionix Next', kind: 'Studio site', year: '2026',
    note: 'A red retro TV in the hero flips through my other builds, channel by channel.',
    src: 'work/lab/trivionix-next.jpg', link: 'https://mdashfaqh14.github.io/trivionix-next/',
  },
  {
    title: 'Trivionix Studio', kind: 'Studio site', year: '2026',
    note: 'A pixel-art meadow, a desk monitor and one question: what does your business need?',
    src: 'work/lab/trivionix-studio.jpg', link: 'https://mdashfaqh14.github.io/trivionix-studio/',
  },
  {
    title: 'Trivionix Digital', kind: 'Agency site', year: '2026',
    note: 'The quiet version: dark, serif, one green accent and a beam of light.',
    src: 'work/lab/trivionix-digital.jpg', link: 'https://mdashfaqh14.github.io/trivionix-site/',
  },
  {
    title: 'Tidewright', kind: 'Made with Site Director', year: '2026',
    note: 'A campaign site for a made-up writers’ residency, built by the skill from a short brief.',
    src: 'work/lab/tidewright.jpg', link: 'https://mdashfaqh14.github.io/tidewright/',
  },
  {
    title: 'KALK Studio', kind: 'Made with Site Director', year: '2026',
    note: 'A made-up type and identity studio, the skill’s second test.',
    src: 'work/lab/kalk.jpg', link: 'https://mdashfaqh14.github.io/kalk-studio/',
  },
];

/** In development, lists how many placeholders are still in this file. */
export function reportPlaceholders(): void {
  if (!import.meta.env.DEV) return;
  const left: string[] = [];
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') { if (v.includes('[')) left.push(path); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk({ person, projects, lab }, '');
  if (left.length) console.info(`Atlas: ${left.length} placeholders left in src/content.ts`, left);
}
