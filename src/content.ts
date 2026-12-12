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
  /** Live link. Leave empty to hide the button. */
  link: string;
  /** Screenshot or video files in public/work/<slug>/. Empty shows labelled placeholder frames. */
  media: { src: string; alt: string }[];
  /** Placeholder frames to show until media is added. */
  mediaSlots: number;
  /** Day the project shipped (YYYY-MM-DD). Its peak rises at that point in the flight. Empty spreads peaks evenly. */
  date: string;
}

export const person = {
  name: 'Md Ashfaq',
  statement: '[One line about you, in your own words]',
  firstRepo: { name: '[first repository name]', date: '[month and year]' },
  bio: [
    '[Bio, paragraph one: who you are, that you are based in Lucknow, and what you build.]',
    '[Bio, paragraph two: studying data analysis, what you are learning now, and what you want to work on next. Keep both paragraphs to 80 to 120 words together.]',
  ],
  photo: { src: '', alt: '[Describe your photo for screen readers]' },
  tools: ['[Tool]', '[Tool]', '[Tool]', '[Tool]'],
  links: {
    email: '[your email]',
    github: 'https://github.com/mdashfaqh14',
    x: 'https://x.com/mdashfaqh07',
  },
  colophon: '[Fonts you pick], Three.js, GSAP, Lenis, Vite. Landscape drawn from public GitHub contributions.',
};

const caseText = {
  problem: '[What problem the project solves and who it is for, in two or three sentences.]',
  built: '[What you built and the most interesting decision you made, in three or four sentences.]',
  learned: '[One or two sentences on what you learned or would do differently.]',
};

export const projects: Project[] = [
  {
    slug: 'trivionix',
    title: 'TRIVIONIX',
    year: '[year]',
    role: '[Your role]',
    summary: '[One line: what TRIVIONIX is]',
    ...caseText,
    tools: ['[Tool]', '[Tool]', '[Tool]'],
    link: '',
    media: [],
    mediaSlots: 4,
    date: '',
  },
  {
    slug: 'site-director',
    title: 'Site Director',
    year: '[year]',
    role: '[Your role]',
    summary: '[One line: what Site Director is]',
    ...caseText,
    tools: ['[Tool]', '[Tool]', '[Tool]'],
    link: '',
    media: [],
    mediaSlots: 4,
    date: '',
  },
  {
    slug: 'tuckii-open',
    title: 'Tuckii Open',
    year: '[year]',
    role: '[Your role]',
    summary: '[One line: what Tuckii Open is]',
    ...caseText,
    tools: ['[Tool]', '[Tool]', '[Tool]'],
    link: '',
    media: [],
    mediaSlots: 3,
    date: '',
  },
  {
    slug: 'template-collection',
    title: 'Template collection',
    year: '[year]',
    role: '[Your role]',
    summary: '[One line: what the template collection is]',
    ...caseText,
    tools: ['[Tool]', '[Tool]', '[Tool]'],
    link: '',
    media: [],
    mediaSlots: 3,
    date: '',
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
  walk({ person, projects }, '');
  if (left.length) console.info(`Atlas: ${left.length} placeholders left in src/content.ts`, left);
}
