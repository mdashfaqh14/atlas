// Pulls your public GitHub contribution calendar once and saves it as data/contributions.json.
// Run on your own machine: npm run data. Needs GITHUB_TOKEN and GITHUB_LOGIN in .env.
// The token only needs read access to your public profile; it never ships with the site.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const env = { ...process.env };
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !env[m[1]]) env[m[1]] = m[2];
  }
}
const { GITHUB_TOKEN: token, GITHUB_LOGIN: login } = env;
if (!token || !login) {
  console.error('Set GITHUB_TOKEN and GITHUB_LOGIN in .env (see .env.example).');
  process.exit(1);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'atlas-build' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}

const { user } = await gql('query($login:String!){ user(login:$login){ createdAt } }', { login });
if (!user) throw new Error(`No GitHub user called ${login}`);

const CAL = `query($login:String!,$from:DateTime!,$to:DateTime!){
  user(login:$login){ contributionsCollection(from:$from,to:$to){
    contributionCalendar{ weeks{ contributionDays{ date contributionCount } } } } } }`;

// The API returns at most one year per request, so walk year by year.
const days = [];
let from = new Date(user.createdAt);
const now = new Date();
while (from < now) {
  const to = new Date(Math.min(now.getTime(), new Date(from).setFullYear(from.getFullYear() + 1) - 1));
  const data = await gql(CAL, { login, from: from.toISOString(), to: to.toISOString() });
  for (const w of data.user.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays) days.push({ date: d.date, count: d.contributionCount });
  from = new Date(to.getTime() + 1);
}

const unique = [...new Map(days.map((d) => [d.date, d])).values()].sort((a, b) => a.date.localeCompare(b.date));
const out = {
  login,
  from: unique[0]?.date ?? null,
  to: unique.at(-1)?.date ?? null,
  total: unique.reduce((s, d) => s + d.count, 0),
  days: unique,
};
mkdirSync('data', { recursive: true });
writeFileSync('data/contributions.json', JSON.stringify(out));
console.log(`Saved ${unique.length} days, ${out.total} contributions, ${out.from} to ${out.to}.`);
