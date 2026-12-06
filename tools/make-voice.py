#!/usr/bin/env python3
"""Makes the recorded Egyptian male voice for the game (free, needs internet once).

  1.  pip install edge-tts
  2.  python tools/make-voice.py            (run from the game's folder)

It reads tools/voice-lines.json and writes audio/voice/<name>.mp3 for each line, plus audio/voice/index.json.
Voice: Microsoft "ar-EG-ShakirNeural" (Egyptian Arabic, male). Run it again any time; files that exist are skipped.
After it finishes, send the audio/voice folder (zip) back and it is added to the game."""
import asyncio, json, os, sys
try:
    import edge_tts
except ImportError:
    sys.exit('Run first:  pip install edge-tts')

VOICE = 'ar-EG-ShakirNeural'
RATE = '+0%'      # e.g. '-10%' for slower
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'audio', 'voice')
os.makedirs(OUT, exist_ok=True)
lines = json.load(open(os.path.join(HERE, 'voice-lines.json'), encoding='utf-8'))

async def one(item, sem):
    path = os.path.join(OUT, item['file'])
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return item['file']
    async with sem:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(item['text'], VOICE, rate=RATE).save(path)
                if os.path.getsize(path) > 500:
                    return item['file']
            except Exception as e:
                print('retry', item['text'][:30], e)
                await asyncio.sleep(1.5)
    return None

async def main():
    sem = asyncio.Semaphore(4)
    done = [f for f in await asyncio.gather(*[one(i, sem) for i in lines]) if f]
    json.dump(sorted(done), open(os.path.join(OUT, 'index.json'), 'w'))
    print(f'{len(done)} of {len(lines)} voice files ready in {OUT}')

asyncio.run(main())
