import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const webDir = resolve(backendDir, '..', 'web');
const publicDir = resolve(backendDir, 'public');

if (!existsSync(webDir)) {
  throw new Error(`Static web directory not found: ${webDir}`);
}

rmSync(publicDir, { recursive: true, force: true });
cpSync(webDir, publicDir, {
  recursive: true,
  filter: (sourcePath) => {
    const pathFromWeb = relative(webDir, sourcePath);
    if (!pathFromWeb) return true;
    return !pathFromWeb.split(sep).some((part) =>
      part === '.git' || part === 'node_modules' || part === '.env' || part.startsWith('.env.')
    );
  }
});

console.log(`Copied static site assets from ${webDir} to ${publicDir}`);
