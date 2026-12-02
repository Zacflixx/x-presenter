// Downloads the small English speech model used by Follow along (Vosk, Apache-2.0, about 40 MB)
// and repacks it as resources/vosk/model.tar.gz. Does nothing if it is already there.
const { existsSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

const dir = join(__dirname, '..', 'resources', 'vosk');
const target = join(dir, 'model.tar.gz');
const NAME = 'vosk-model-small-en-us-0.15';

async function main() {
  if (existsSync(target)) {
    console.log('Speech model already present.');
    return;
  }
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, 'model.zip');
  console.log('Downloading the speech model (about 40 MB)...');
  const res = await fetch(`https://alphacephei.com/vosk/models/${NAME}.zip`);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}' -Force`], { stdio: 'inherit' });
  execFileSync('tar', ['-czf', target, '-C', dir, NAME], { stdio: 'inherit' });
  rmSync(zip, { force: true });
  rmSync(join(dir, NAME), { recursive: true, force: true });
  console.log('Speech model ready.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
