import fs from 'node:fs';
const [prompt, secs, out, loop] = process.argv.slice(2);
const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST',
  headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: prompt, duration_seconds: Number(secs), prompt_influence: 0.6, loop: loop === 'loop', model_id: 'eleven_text_to_sound_v2' }) });
if (!r.ok) { console.log(r.status, (await r.text()).slice(0, 600)); process.exit(1); }
fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())); console.log('ok', out);
