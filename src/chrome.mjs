// Opens your normal Chrome with a separate, empty profile, only for this tool.
// You log in there yourself; the tool never sees your password.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 9333;
const ENDPOINT = `http://127.0.0.1:${PORT}`;
const wsl = process.platform === 'linux' && /microsoft/i.test(os.release());

function findChrome() {
  const windows = ['Program Files', 'Program Files (x86)'].map((d) => `${d}/Google/Chrome/Application/chrome.exe`);
  const options = {
    win32: windows.map((p) => `C:/${p}`),
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: [...(wsl ? windows.map((p) => `/mnt/c/${p}`) : []), '/usr/bin/google-chrome', '/opt/google/chrome/chrome'],
  }[process.platform] ?? [];
  const found = options.find((p) => fs.existsSync(p));
  if (!found) throw new Error('Google Chrome not found. Install it from https://www.google.com/chrome');
  return found;
}

function profileDir(chrome) {
  if (chrome.startsWith('/mnt/')) {
    // Windows Chrome started from WSL needs a Windows folder.
    const base = execFileSync('/mnt/c/Windows/System32/cmd.exe', ['/c', 'echo %LOCALAPPDATA%'], { encoding: 'utf8', cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return `${base}\\gmaps-organizer\\chrome-profile`;
  }
  return path.resolve('browser-profile');
}

const running = () => fetch(`${ENDPOINT}/json/version`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

export async function openChrome(url = 'https://www.google.com/maps?hl=en') {
  if (!await running()) {
    const chrome = findChrome();
    spawn(chrome, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir(chrome)}`, '--no-first-run', '--no-default-browser-check', '--lang=en-US', url],
      { detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 40 && !await running(); i++) await new Promise((r) => setTimeout(r, 500));
    if (!await running()) throw new Error(`Chrome opened, but the tool cannot reach it on port ${PORT}.`);
  }
  const browser = await chromium.connectOverCDP(ENDPOINT);
  return { browser, ctx: browser.contexts()[0] };
}

export async function isLoggedIn(ctx) {
  return (await ctx.cookies('https://www.google.com')).some((c) => c.name === 'SID');
}

// Keeps the computer (and screen) awake until this script ends. Changes no settings.
export function keepAwake() {
  let child;
  if (wsl || process.platform === 'win32') {
    const script = `$t = Add-Type -PassThru -Name Power -Namespace Awake -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
      if ($t::SetThreadExecutionState([uint32]2147483651) -eq 0) { 'failed' } else { 'awake' }
      [void][Console]::In.ReadLine()`; // ends when this script ends and its input closes
    child = spawn(wsl ? '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe' : 'powershell.exe',
      ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { stdio: ['pipe', 'pipe', 'ignore'] });
  } else if (process.platform === 'darwin') {
    child = spawn('caffeinate', ['-di', '-w', String(process.pid)], { stdio: ['pipe', 'pipe', 'ignore'] });
  }
  child?.on('error', () => console.log('Could not keep the computer awake. Turn off sleep mode yourself.'));
  return child;
}

export const connectionLost = (page, e) => page.isClosed() || /has been closed|ECONNREFUSED|Target closed/.test(e.message);
