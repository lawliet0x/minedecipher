import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
const config = JSON.parse(await readFile('devvit.json', 'utf8'));
assert.equal(config.permissions.redis, true);
assert.ok(!config.permissions.http, 'Reddit build must not request external HTTP');
assert.ok(!config.settings, 'Reddit build must not contain Supabase app settings');
const server = await readFile('src/server/index.ts', 'utf8');
assert.ok(!server.includes('@supabase/supabase-js'));
assert.ok(server.includes('/api/online'));
const client = await readFile('src/online/supabase.ts', 'utf8');
assert.ok(client.includes("fetch('/api/online'"));
async function files(dir) {
 const result = [];
 for (const ent of await readdir(dir, {withFileTypes: true})) {
  const path = join(dir, ent.name);
  if (ent.isDirectory()) result.push(...await files(path));
  else result.push(path);
 }
 return result;
}
for (const path of await files('dist')) {
 if (!/\.(?:html|js|cjs|css|json)$/.test(path)) continue;
 const text = await readFile(path, 'utf8');
 assert.ok(!text.includes('fbntwghktkruclwesdst.supabase.co'), 'Rejected domain remains in ' + path);
 assert.ok(!text.includes('sb_publishable_'), 'Supabase publishable key remains in ' + path);
}
const bundle = await readFile(join(config.server.dir, config.server.entry), 'utf8');
assert.ok(!/https?:\/\/[^'"\s]*supabase\.co/.test(bundle), 'Server contains Supabase URL');
console.log('PASS: Reddit config, API route, and built files contain no rejected domain/key.');
