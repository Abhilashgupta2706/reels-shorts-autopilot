#!/usr/bin/env python3
"""Frame renderer for Shorts (9:16) and long-form chapters (16:9): several pages in parallel, JPEG frames.

Usage:
  python3 render_frames.py <html> --info
  python3 render_frames.py <html> --thumb <out.png>   (the page's window.renderThumb() -> PNG; exit 3 if the page has none)
  python3 render_frames.py <html> <frames_dir> <start> <end> [--fps 30] [--workers 1]

Writes <frames_dir>/f00000.jpg ... (quality 0.93). Frames that already exist are skipped
(so a chunk cut off by a timeout or a session limit resumes where it stopped); --force re-renders. JPEG frames render about 2x
faster than PNG: ~30 frames/s on a single-core sandbox (measured), so a
3000-frame chunk takes ~100 s. Run one chunk per bash call in the foreground;
background jobs are killed when a bash call ends. Extra --workers only help
when `nproc` reports more than one core.
"""
import asyncio, base64, os, sys, time
from playwright.async_api import async_playwright

args = sys.argv[1:]
html = args[0]; url = 'file://' + os.path.abspath(html) + '?capture=1'
def opt(name, default):
    return int(args[args.index(name) + 1]) if name in args else default
FPS, WORKERS = opt('--fps', 30), opt('--workers', 1)
info = len(args) > 1 and args[1] == '--info'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        first = await browser.new_page(viewport={'width': 1920, 'height': 1920})
        await first.goto(url, wait_until='domcontentloaded', timeout=20000)
        await first.evaluate('window.rendererReady')
        duration = await first.evaluate('window.DURATION')
        total = round(duration * FPS)
        if info:
            print(f'DURATION={duration} frames@{FPS}fps={total}'); await browser.close(); return
        if args[1] == '--thumb':
            has = await first.evaluate("typeof window.renderThumb === 'function'")
            if not has:
                await browser.close(); print('page has no renderThumb()'); sys.exit(3)
            d = await first.evaluate('window.renderThumb()')
            with open(args[2], 'wb') as fh:
                fh.write(base64.b64decode(d[d.index(',') + 1:]))
            await browser.close(); print('thumbnail written'); return
        out, a, b = args[1], int(args[2]), min(int(args[3]), total)
        os.makedirs(out, exist_ok=True)
        pages = [first]
        for _ in range(WORKERS - 1):
            pg = await browser.new_page(viewport={'width': 1920, 'height': 1920})
            await pg.goto(url, wait_until='domcontentloaded', timeout=20000)
            await pg.evaluate('window.rendererReady'); pages.append(pg)
        t0 = time.time()
        async def work(pg, frames):
            for f in frames:
                d = await pg.evaluate(f"(()=>{{renderFrame({f / FPS});return document.getElementById('c').toDataURL('image/jpeg',0.93)}})()")
                with open(os.path.join(out, f'f{f:05d}.jpg'), 'wb') as fh:
                    fh.write(base64.b64decode(d[d.index(',') + 1:]))
        frames = [f for f in range(a, b) if '--force' in args or not os.path.exists(os.path.join(out, f'f{f:05d}.jpg'))]
        await asyncio.gather(*[work(pg, frames[i::len(pages)]) for i, pg in enumerate(pages)])
        await browser.close()
        have = len([n for n in os.listdir(out) if n.endswith('.jpg')])
        print(f'{len(frames)} new frames in {time.time() - t0:.0f}s · {have}/{total} done')

asyncio.run(main())
