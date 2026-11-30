import { execFileSync } from 'node:child_process';
execFileSync(
  process.execPath,
  ['--experimental-strip-types', 'scripts/export-maisonette-layout.mjs'],
  { stdio: 'inherit' },
);
execFileSync(process.env.AIKO_PYTHON ?? 'python', ['../scripts/export_room_icons.py'], {
  stdio: 'inherit',
});
execFileSync(
  process.env.AIKO_PYTHON ?? 'python',
  ['../scripts/export_room_contracts.py'],
  { stdio: 'inherit' },
);
