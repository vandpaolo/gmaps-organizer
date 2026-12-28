// Refuse files that look like personal data. This repo is public.
// Default: check every tracked file. With --staged: check what is about to be committed.
import { execFileSync } from 'node:child_process';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const staged = process.argv.includes('--staged');
const files = (staged ? git('diff', '--cached', '--name-only', '--diff-filter=d', '-z') : git('ls-files', '-z')).split('\0').filter(Boolean);

const badPath = /(^|\/)(takeout|backup|data|browser-profile)\/|\.(csv|jsonl|zip)$|Zone\.Identifier$|(^|\/)\.env/i;
const example = /^test\/fixtures\//;
const badText = [
  ['Google place ID', /0x[0-9a-f]{8,}:0x[0-9a-f]{8,}/i],
  ['email address', /[\w.+-]+@(?!users\.noreply\.github\.com)[\w-]+\.[a-z]{2,}\b/i],
  ['home folder path', /(\/home\/|\/Users\/|C:\\Users\\)\w+/],
];

const problems = [];
for (const f of files) {
  if (badPath.test(f) && !example.test(f)) problems.push(`${f}: personal data file`);
  const text = git('show', `:${f}`);
  for (const [what, re] of badText) {
    if (what === 'Google place ID' && example.test(f)) continue;
    if (re.test(text)) problems.push(`${f}: contains a ${what}`);
  }
}
if (problems.length) {
  console.error(`Blocked, this looks like personal data:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Privacy check: ${files.length} files OK`);
