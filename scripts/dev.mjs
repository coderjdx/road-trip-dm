import { spawn } from 'node:child_process';

const processes = [
  spawn('npm', ['run', 'dev', '-w', '@road-trip-dm/server'], { stdio: 'inherit', shell: true }),
  spawn('npm', ['run', 'dev', '-w', '@road-trip-dm/web'], { stdio: 'inherit', shell: true }),
];

function shutdown(signal) {
  for (const child of processes) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
