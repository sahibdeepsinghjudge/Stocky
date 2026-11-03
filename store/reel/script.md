# Stocky reel: "Two packs of atta, zero milk"

Instagram Reel · 9:16 · 1080×1920 · 30 fps · 41 s · `stocky-reel.mp4`

- **Voice:** ElevenLabs "Jessica" (playful, bright, warm), model `eleven_v3`, speed 1.1. The Indian-English "Anika" voice is in the account's library, but library voices need a paid ElevenLabs plan. To switch, rerun with `VOICE=ecp3DWciuUyW7BYM7II1`.
- **Music:** ElevenLabs sound generation, a 22 s seamless acoustic-pop loop (ukulele, claps, light tabla), ducked under the voice. The full Music API needs a paid plan.
- **UI sounds:** Stocky's own `assets/sounds` (pop, tick, chirp, sad, yay), timed to on-screen taps.
- **Captions:** burned in word by word, because most reels are watched on mute.

| # | Voiceover | On screen |
|---|-----------|-----------|
| 1 | *(sighs)* "Bought atta again… and there were already two packs at home." | Cupboard shelf, third atta pack slides in, the first two glow, tag **×3 atta · Overbought** |
| 2 | "And the milk? Finished. Again." | Milk glass drains, **Ran out** stamp, then Mon · Thu · Today |
| 3 | "Too much of one thing… none of the other." | Split: *Too much* (piles) vs *None left* (empty milk, onion, dal slots) |
| 4 | "Meet Stocky. Your home's pantry, on your phone." | Indigo, jar mascot fills with honey, "stocky" wordmark, phone rises |
| 5 | "Tap what you have, or just paste your WhatsApp list." | Grid tiles get tapped; a pasted list "2 kg atta, 1 L doodh, 1 kg pyaz, dahi" becomes Atta, Milk, Onions, Curd |
| 6 | "It knows when each thing will run out, and warns you first." | Running low list counts down, 6 pm reminder drops in, Milk and Onions go **On list** |
| 7 | "Say 'finished', and it learns how fast your home uses it." | Toor dal, tap **Finished**, "A full pack lasts 8 days → 6 days", ✨ Learned from your home |
| 8 | "The whole family shares one live list." | Two phones (Priya, Rohan); Paneer added on one shows up on the other |
| 9 | "Tick things off in the shop, and your pantry restocks itself." | Items tick off one by one, Done shopping, **Pantry restocked** jar fills |
| 10 | "No more double-buying. No more running out. Get Stocky on Google Play!" | Logo, both lines, "Get it on Google Play" pill, Free for up to 15 items · stocky.apnishop.in |

## Post caption

Two packs of atta at home, and you just bought a third. Milk? Finished, again. 😅

Stocky keeps track of your kitchen for the whole family. It works out when things will run out, warns you before they do, and keeps one shopping list everyone at home can see.

Free for up to 15 items. Get it on Google Play 👉 link in bio

#Stocky #PantryTracker #IndianKitchen #GroceryList #FamilyOrganiser #KitchenHacks #HomeManagement #SmartShopping

## Rebuilding

The page `reel.html` draws any frame with `render(t)`. Timings come from `timeline.js` (word timestamps from ElevenLabs).
`render.mjs` captures frames with headless Chrome (needs `puppeteer-core`), and `mix.mjs` lays the voice, music and UI sounds onto the video.
