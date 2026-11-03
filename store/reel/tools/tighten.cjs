// Shrinks long pauses in the VO and remaps word timings to the tightened audio.
const fs = require('fs'), { execSync } = require('child_process');
const words = require('./words.cjs');
const lines = require('./lines.json');
const log = execSync(`ffmpeg -hide_banner -i vo_eleven_v3.mp3 -af silencedetect=n=-42dB:d=0.3 -f null - 2>&1`).toString();
const sil = [...log.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map(m => [+m[1], +m[2]]);
const cuts = [];
for (const [s, e] of sil) {
  const keep = (s > 12 && e < 14) ? 0.8 : 0.42; // a beat before "Meet Stocky"
  if (e - s > keep + 0.05) cuts.push([s + keep / 2, e - keep / 2]);
}
const map = t => t - cuts.reduce((acc, [a, b]) => acc + (t >= b ? b - a : t > a ? t - a : 0), 0);
const keeps = []; let p = 0; for (const [a, b] of cuts) { keeps.push([p, a]); p = b; } keeps.push([p, null]);
const f = keeps.map(([a, b], i) => `[0:a]atrim=start=${a}${b ? `:end=${b}` : ''},asetpts=PTS-STARTPTS[k${i}]`).join(';') +
  ';' + keeps.map((_, i) => `[k${i}]`).join('') + `concat=n=${keeps.length}:v=0:a=1[out]`;
execSync(`ffmpeg -y -loglevel error -i vo_eleven_v3.mp3 -filter_complex "${f}" -map "[out]" vo_tight.wav`);
// spoken words only (drop [tags]), with the line they belong to
const spoken = words.filter(([w]) => !/^\[.*\]$/.test(w)).map(([w, s, e]) => ({ w, s: +map(s).toFixed(3), e: +map(e).toFixed(3) }));
const lineWords = lines.map(l => l.replace(/\[[^\]]+\]\s*/g, '').split(/\s+/).filter(Boolean).length);
let i = 0; const out = lineWords.map(n => spoken.slice(i, (i += n)));
fs.writeFileSync('timeline.json', JSON.stringify(out));
console.log(out.map((l, k) => `${k + 1}: ${l[0].s.toFixed(2)}–${l.at(-1).e.toFixed(2)}  ${l.map(x => x.w).join(' ')}`).join('\n'));
