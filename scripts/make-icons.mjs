/*
 * Draws the app icons from Friday's orb (same colours and face as
 * src/components/ui/FridayOrb.tsx) and saves them in public/. Uses the Chrome
 * installed on this computer. Only needed when the orb changes:
 *   node scripts/make-icons.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('public/icons');
const BG = '#0D0F1E';

/** orb = share of the icon the orb fills; solid = dark background (false = transparent). */
function svg(size, { orb, solid, glow }) {
  const r = (512 * orb) / 2;
  const face = r * 2 * 0.6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="o" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#FFB37F"/><stop offset="0.93" stop-color="#FF6B3D"/></radialGradient>
    <radialGradient id="g"><stop offset="0.45" stop-color="#FF6B3D" stop-opacity="0.55"/><stop offset="1" stop-color="#FF6B3D" stop-opacity="0"/></radialGradient>
  </defs>
  ${solid ? `<rect width="512" height="512" fill="${BG}"/>` : ''}
  ${glow ? `<circle cx="256" cy="256" r="${Math.min(256, r * 1.6)}" fill="url(#g)"/>` : ''}
  <circle cx="256" cy="256" r="${r * 1.05}" fill="#FFB37F" fill-opacity="0.28"/>
  <circle cx="256" cy="256" r="${r}" fill="url(#o)"/>
  <svg x="${256 - face / 2}" y="${256 - face / 2}" width="${face}" height="${face}" viewBox="0 0 44 44">
    <ellipse cx="15" cy="19" rx="3.6" ry="4.4" fill="#1A1030"/><ellipse cx="29" cy="19" rx="3.6" ry="4.4" fill="#1A1030"/>
    <circle cx="16.3" cy="17.4" r="1.3" fill="#fff"/><circle cx="30.3" cy="17.4" r="1.3" fill="#fff"/>
    <path d="M15 28c4 3.5 10 3.5 14 0" stroke="#1A1030" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>
</svg>`;
}

const ICONS = [
  ['icon-192.png', 192, { orb: 0.68, solid: true, glow: true }],
  ['icon-512.png', 512, { orb: 0.68, solid: true, glow: true }],
  // "maskable": Android may crop to a circle, so the orb stays inside the middle 80 %.
  ['maskable-192.png', 192, { orb: 0.56, solid: true, glow: true }],
  ['maskable-512.png', 512, { orb: 0.56, solid: true, glow: true }],
  ['apple-touch-icon.png', 180, { orb: 0.7, solid: true, glow: true }], // iPhone: no transparency
  ['favicon-48.png', 48, { orb: 0.92, solid: false, glow: false }],
  ['favicon-32.png', 32, { orb: 0.94, solid: false, glow: false }],
];

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dr-icons-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--remote-debugging-port=9344', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    try {
      page = (await (await fetch('http://127.0.0.1:9344/json/list')).json()).find((t) => t.type === 'page');
    } catch {
      await sleep(200);
    }
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waiting.get(d.id)?.(d);
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      waiting.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  await send('Page.enable');
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, size, style] of ICONS) {
    await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    const html = `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg(size, style)}`;
    await send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
    await sleep(500);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.result.data, 'base64'));
    console.log('made', name);
  }
  ws.close();
} finally {
  chrome.kill();
}

// favicon.ico = a small header around the 48 px PNG.
const png = fs.readFileSync(path.join(OUT, 'favicon-48.png'));
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); // type: icon
head.writeUInt16LE(1, 4); // one image
head.writeUInt8(48, 6);
head.writeUInt8(48, 7);
head.writeUInt16LE(1, 10); // colour planes
head.writeUInt16LE(32, 12); // bits per pixel
head.writeUInt32LE(png.length, 14);
head.writeUInt32LE(22, 18); // where the PNG starts
fs.writeFileSync(path.resolve('public/favicon.ico'), Buffer.concat([head, png]));
console.log('made favicon.ico');
