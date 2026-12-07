#!/usr/bin/env python3
"""Edge read-aloud TTS with word timings.  Usage: edge_words.py <text_file> <voice> <rate> <out.mp3> <words.json>
Unofficial endpoint (the `edge-tts` package): free, good quality, but can stop working at any time."""
import asyncio, json, sys
import edge_tts

text = open(sys.argv[1], encoding='utf-8').read().strip()
voice, rate, out_mp3, out_words = sys.argv[2:6]

async def main():
    comm = edge_tts.Communicate(text, voice, rate=rate, boundary='WordBoundary')
    words = []
    with open(out_mp3, 'wb') as f:
        async for chunk in comm.stream():
            if chunk['type'] == 'audio':
                f.write(chunk['data'])
            elif chunk['type'] == 'WordBoundary':
                s = chunk['offset'] / 1e7
                words.append({'word': chunk['text'], 'start': round(s, 3), 'end': round(s + chunk['duration'] / 1e7, 3)})
    json.dump(words, open(out_words, 'w'))
    print(len(words), 'words')

asyncio.run(main())
