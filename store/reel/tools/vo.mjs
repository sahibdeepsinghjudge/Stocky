import fs from 'node:fs';
const model = process.argv[2];
const lines = JSON.parse(fs.readFileSync('lines.json', 'utf8'));
const body = { text: lines.join(' '), model_id: model,
  voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.1 } };
const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${process.env.VOICE}/with-timestamps?output_format=mp3_44100_128`,
  { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
if (!r.ok) { console.log(r.status, (await r.text()).slice(0, 500)); process.exit(1); }
const d = await r.json();
fs.writeFileSync(`vo_${model}.mp3`, Buffer.from(d.audio_base64, 'base64'));
fs.writeFileSync(`align_${model}.json`, JSON.stringify(d.alignment));
console.log('ok', model);
