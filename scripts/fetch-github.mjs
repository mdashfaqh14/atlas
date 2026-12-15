// Pulls the last year of your public GitHub contribution calendar and saves it as data/contributions.json.
// Runs in the deploy workflow on every build and once a day, so the squares stay current.
// To run it yourself: npm run data, with GITHUB_TOKEN and GITHUB_LOGIN in .env.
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

const CAL = `query($login:String!,$from:DateTime!,$to:DateTime!){
  user(login:$login){ contributionsCollection(from:$from,to:$to){
    contributionCalendar{ weeks{ contributionDays{ date contributionCount } } } } } }`;

// One year, like GitHub's own graph: today and the 364 days before it.
const to = new Date();
const from = new Date(to.getTime() - 364 * 86400000);
from.setUTCHours(0, 0, 0, 0);
const data = await gql(CAL, { login, from: from.toISOString(), to: to.toISOString() });
if (!data.user) throw new Error(`No GitHub user called ${login}`);
const days = [];
for (const w of data.user.contributionsCollection.contributionCalendar.weeks)
  for (const d of w.contributionDays) days.push({ date: d.date, count: d.contributionCount });
if (days.length < 300) throw new Error(`Only ${days.length} days came back; keeping the saved copy.`);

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
