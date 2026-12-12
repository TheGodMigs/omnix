import { existsSync, readFileSync } from 'node:fs';

// Loads .env.local (written by `pnpm env:local` and scripts/set-stripe-key.ps1).
if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match && process.env[match[1]!] === undefined) process.env[match[1]!] = match[2]!.trim();
  }
}
