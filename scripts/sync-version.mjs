// Copies the version from package.json into the VERSION constant (sent in the
// User-Agent header). release-it runs this after bumping package.json.
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const file = new URL('../src/ucubix-client.ts', import.meta.url);
const source = readFileSync(file, 'utf8');
const pattern = /export const VERSION = '[^']*';/;

if (!pattern.test(source)) {
  console.error('VERSION constant not found in src/ucubix-client.ts');
  process.exit(1);
}

writeFileSync(file, source.replace(pattern, `export const VERSION = '${version}';`));
console.log(`VERSION set to ${version}`);
