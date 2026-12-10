// Boost-X Dec 10 entry program (boost-x-daily-20261210-2000).
// Node 22, standard library only.
//
// The entry is four quote posts on X: each quotes a different newest
// @makefunai post at or above the floor post 2130517402744131860, posted by
// the one public account @riskiPadilah0, each carrying make.fun / @makefunai
// and the entrant's play code, with a like on each answered make.fun post.
// The house reads POSTS.json from the repo and the posts themselves, so this
// program only validates the list and hands it over: it checks every
// address, then copies POSTS.json byte-identical to /output/POSTS.json and
// exits 0.
//
// Local run:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// The pool starts at the floor post the bounty names. X ids grow past
// Number.MAX_SAFE_INTEGER, so compare them as BigInt.
const FLOOR_ID = 2130517402744131860n;

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function reject(reason: string): never {
  console.error(`POSTS.json rejected: ${reason}`);
  process.exit(1);
}

// Split one list item into its handle (null for the /i/web/status/ form,
// which carries no handle) and its numeric status id. Anything else throws
// a descriptive error, so the caller can report every bad item at once
// instead of stopping at the first one. The house reads the same address
// in its www. / mobile. forms, so those are accepted here too.
function parsePostAddress(entry: string, index: number): { handle: string | null; id: string } {
  let url: URL;
  try {
    url = new URL(entry);
  } catch {
    throw new Error(`posts[${index}] is not a URL: ${entry}`);
  }
  if (url.protocol !== 'https:') {
    throw new Error(`posts[${index}] is not an https URL: ${entry}`);
  }
  const host = url.hostname.toLowerCase();
  const knownHosts = ['x.com', 'twitter.com', 'www.x.com', 'mobile.x.com', 'www.twitter.com', 'mobile.twitter.com'];
  if (!knownHosts.includes(host)) {
    throw new Error(`posts[${index}] is not an x.com / twitter.com URL: ${entry}`);
  }
  const parts = url.pathname.split('/').filter((part) => part.length > 0);
  const isHandleForm =
    parts.length === 3 && parts[1] === 'status' && /^[A-Za-z0-9_]+$/.test(parts[0]) && /^[0-9]+$/.test(parts[2]);
  if (isHandleForm) {
    return { handle: parts[0], id: parts[2] };
  }
  const isWebForm =
    parts.length === 4 && parts[0] === 'i' && parts[1] === 'web' && parts[2] === 'status' && /^[0-9]+$/.test(parts[3]);
  if (isWebForm) {
    return { handle: null, id: parts[3] };
  }
  throw new Error(`posts[${index}] is not an https://x.com/<handle>/status/<id> URL: ${entry}`);
}

const sourcePath = join(botDir, 'POSTS.json');
const sourceBytes = readFileSync(sourcePath);
const raw = sourceBytes.toString('utf8');

let parsed: unknown;
try {
  parsed = JSON.parse(raw);
} catch {
  reject('not valid JSON');
}
if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
  reject('must be a JSON object with a "posts" array');
}
const posts = (parsed as { posts?: unknown }).posts;
if (!Array.isArray(posts)) {
  reject('must have a "posts" array');
}
if (posts.length < 1 || posts.length > 4) {
  reject(`must name 1 to 4 posts, got ${posts.length}`);
}

const handles = new Set<string>();
const seenIds = new Set<string>();
const seenUrls = new Set<string>();
const errors: string[] = [];
posts.forEach((entry, i) => {
  try {
    if (typeof entry !== 'string' || entry.length === 0) {
      throw new Error(`posts[${i}] is not a non-empty string`);
    }
    if (entry !== entry.trim()) {
      throw new Error(`posts[${i}] has surrounding whitespace`);
    }
    if (seenUrls.has(entry)) {
      throw new Error(`posts[${i}] repeats an earlier URL`);
    }
    seenUrls.add(entry);
    const { handle, id } = parsePostAddress(entry, i);
    if (handle !== null) {
      handles.add(handle.toLowerCase());
    }
    if (seenIds.has(id)) {
      throw new Error(`posts[${i}] repeats status id ${id}`);
    }
    seenIds.add(id);
    if (BigInt(id) < FLOOR_ID) {
      throw new Error(`posts[${i}] status id ${id} is below the pool floor ${FLOOR_ID}`);
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
});
if (handles.size > 1) {
  errors.push(`all posts must be from one account, found ${handles.size} handles`);
}
if (errors.length > 0) {
  console.error(`POSTS.json rejected (${errors.length} problem${errors.length === 1 ? '' : 's'}):`);
  errors.forEach((message) => console.error(`  - ${message}`));
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });
const targetPath = join(outputDir, 'POSTS.json');
writeFileSync(targetPath, sourceBytes);
if (!readFileSync(targetPath).equals(sourceBytes)) {
  reject('copy to /output/POSTS.json is not byte-identical to the source');
}

const handle = [...handles][0] ?? 'unknown';
[...seenIds].forEach((id, i) => {
  console.log(`post ${i + 1}/${posts.length}: @${handle} status ${id} — valid`);
});
console.log(`OK: ${posts.length} post(s) from @${handle} copied to ${targetPath}`);
