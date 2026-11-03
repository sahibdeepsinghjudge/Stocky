// Mixes voiceover, looped music (ducked under the voice) and the app's own UI sounds onto the rendered video.
// Usage: node mix.mjs <video.mp4> <vo.wav> <music.mp3> <render.log> <out.mp4>
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [video, vo, music, log, out] = process.argv.slice(2);
const { dur, cues } = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').at(-1));
const snd = f => `../../assets/sounds/${f}.wav`;
const inputs = ['-i', video, '-i', vo, '-stream_loop', '3', '-i', music, ...cues.flatMap(c => ['-i', snd(c.f)])];
const sfx = cues.map((c, i) => `[${i + 3}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${c.v},adelay=${Math.round(c.t * 1000)}:all=1[s${i}]`);
const f = [
  `[1:a]aresample=44100,aformat=channel_layouts=stereo,highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=1.6,apad=whole_dur=${dur},asplit=2[vo][key]`,
  `[2:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${dur},volume=0.5,afade=t=in:d=0.4,afade=t=out:st=${(dur - 2.2).toFixed(2)}:d=2.2[mus]`,
  `[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[duck]`,
  ...sfx,
  `[vo][duck]${cues.map((_, i) => `[s${i}]`).join('')}amix=inputs=${cues.length + 2}:normalize=0,atrim=0:${dur},loudnorm=I=-14:TP=-1.5:LRA=11[a]`,
].join(';');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', f, '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log('wrote', out);
