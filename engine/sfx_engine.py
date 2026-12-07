#!/usr/bin/env python3
"""Synthesize an original sound-effects track from a cue list (no samples,
no libraries: 100 % copyright-safe).

Usage:
  python3 sfx_engine.py <cues.json> <duration_seconds> <out.wav>

cues.json: a list of cues. Every cue has "t" (seconds, narration time) and
"type"; "gain" (default 0.5) and the per-type options below are optional.

  impact   big cinematic hit (hook, end card)            d=1.4
  pop      UI element appearing                          f=900 d=0.09
  click    small tick / keypress                         f=3000
  chime    positive tone                                 f=880 d=0.5
  buzz     error / failure                               f=110 d=0.35
  thud     soft low hit                                  f=70 d=0.3
  shatter  glass break                                   d=1.2
  glitch   digital glitch                                d=0.18
  sweep    pitch sweep                                   f0=200 f1=2400 d=1.0 shape=sin|sq
  whoosh   transition; with "into": true it ENDS at t    d=0.45
  typing   keypresses over a span                        d=3.0 count=60
  ticks    evenly spaced clicks over a span              d=2.0 count=12 f=3000
  pops     evenly spaced pops over a span (e.g. list)    d=1.0 count=6 f=600 step=60
  chimes   ascending chimes over a span (e.g. tests pass) d=1.0 count=8 f=523
  cut      standard scene-cut package: whoosh into t + sub thud + tick
  (a style can add its own cue types, e.g. a sound logo, by shipping its own
   sfx_engine.py in <style>/engine/)

Mix target: this file is normalized later by final_mix.sh to 40 % of the voice,
so only relative gains matter here.
"""
import json, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
cues = json.load(open(sys.argv[1])); DUR = float(sys.argv[2]); OUT = sys.argv[3]
N = int(SR * DUR); out = np.zeros(N); rng = np.random.default_rng(7)

def lp(x, fc): return sosfilt(butter(2, fc, 'low', fs=SR, output='sos'), x)
def hp(x, fc): return sosfilt(butter(2, fc, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, min(hi, SR / 2 - 100)], 'band', fs=SR, output='sos'), x)
def T(d): return np.arange(int(d * SR)) / SR
def place(sig, t, g):
    i = int(t * SR)
    if i < 0: sig, i = sig[-i:], 0
    if i >= N or len(sig) == 0: return
    e = min(N, i + len(sig)); out[i:e] += sig[:e - i] * g

def pop(f=900, d=0.09): t = T(d); return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.5 * np.exp(-t * 60))) / SR) * np.exp(-t * 45)
def click(f=3000, d=0.025): t = T(d); return bp(rng.standard_normal(len(t)), f * 0.6, f * 1.6) * np.exp(-t * 220) * 1.5
def chime(f=880, d=0.5):
    t = T(d); return (np.sin(2*np.pi*f*t) + 0.4*np.sin(4*np.pi*f*t) + 0.15*np.sin(2*np.pi*3.01*f*t)) * np.exp(-t*7) * np.minimum(1, t/0.004)
def buzz(f=110, d=0.35):
    t = T(d); sq = np.sign(np.sin(2*np.pi*f*t)) + 0.5*np.sign(np.sin(2*np.pi*f*1.06*t)); return lp(sq, 1600) * np.minimum(1, t/0.01) * np.exp(-t*4) * 0.6
def thud(f=70, d=0.3): t = T(d); return np.sin(2*np.pi*np.cumsum(f + 60*np.exp(-t*40)) / SR) * np.exp(-t*16)
def impact(d=1.4):
    t = T(d); sub = np.sin(2*np.pi*np.cumsum(38 + 90*np.exp(-t*18)) / SR) * np.exp(-t*3.2)
    return np.tanh((sub*1.3 + lp(rng.standard_normal(len(t)), 900)*np.exp(-t*9)*0.9) * 1.4)
def whoosh(d=0.45, up=True, lo=300, hi=3000):
    t = T(d); n = rng.standard_normal(len(t)); x = t / d; m = x if up else 1 - x
    return (lp(n, lo)*(1-m) + lp(n, hi)*m) * (m ** 2.2) * 1.3
def sweep(f0=200, f1=2400, d=1.0, shape='sin'):
    t = T(d); ph = 2*np.pi*np.cumsum(np.geomspace(f0, f1, len(t))) / SR
    return (np.sin(ph) if shape == 'sin' else np.sign(np.sin(ph))*0.4) * np.sin(np.pi*t/d)
def glitch(d=0.18):
    t = T(d); seg = np.repeat(rng.integers(0, 3, int(d*60)+2), int(SR/60)+1)[:len(t)]
    fr = np.where(seg == 0, 180, np.where(seg == 1, 720, 1400)); return lp(np.sign(np.sin(2*np.pi*fr*t)), 4000) * 0.35
def shatter(d=1.2):
    t = T(d); s = hp(rng.standard_normal(len(t)), 2500) * np.exp(-t*6) * 0.9
    for _ in range(26):
        st = rng.uniform(0, 0.45); tt = T(rng.uniform(0.05, 0.18))
        p = np.sin(2*np.pi*rng.uniform(2500, 7500)*tt) * np.exp(-tt*rng.uniform(25, 60)) * rng.uniform(0.2, 0.6)
        i = int(st*SR); s[i:i+len(p)] += p[:len(s)-i]
    return s + lp(rng.standard_normal(len(t)), 400) * np.exp(-t*12) * 1.2

for c in cues:
    t = float(c['t']); g = float(c.get('gain', 0.5)); k = c['type']
    if k == 'impact': place(impact(c.get('d', 1.4)), t, g)
    elif k == 'pop': place(pop(c.get('f', 900), c.get('d', 0.09)), t, g)
    elif k == 'click': place(click(c.get('f', 3000)), t, g)
    elif k == 'chime': place(chime(c.get('f', 880), c.get('d', 0.5)), t, g)
    elif k == 'buzz': place(buzz(c.get('f', 110), c.get('d', 0.35)), t, g)
    elif k == 'thud': place(thud(c.get('f', 70), c.get('d', 0.3)), t, g)
    elif k == 'shatter': place(shatter(c.get('d', 1.2)), t, g)
    elif k == 'glitch': place(glitch(c.get('d', 0.18)), t, g)
    elif k == 'sweep': place(sweep(c.get('f0', 200), c.get('f1', 2400), c.get('d', 1.0), c.get('shape', 'sin')), t, g)
    elif k == 'whoosh':
        d = c.get('d', 0.45); w = whoosh(d, not c.get('out', False))
        place(w, t - d if c.get('into') else t, g)
    elif k == 'typing':
        n, d = int(c.get('count', 60)), c.get('d', 3.0)
        for i in range(n): place(click(rng.uniform(2600, 4200)), t + i * d / n + rng.uniform(-0.01, 0.01), g)
    elif k == 'ticks':
        n, d = int(c.get('count', 12)), c.get('d', 2.0)
        for i in range(n): place(click(c.get('f', 3000)), t + i * d / max(1, n), g)
    elif k == 'pops':
        n, d = int(c.get('count', 6)), c.get('d', 1.0)
        for i in range(n): place(pop(c.get('f', 600) + i * c.get('step', 60), 0.1), t + i * d / max(1, n), g)
    elif k == 'chimes':
        n, d, f0 = int(c.get('count', 8)), c.get('d', 1.0), c.get('f', 523)
        scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19]
        for i in range(n): place(chime(f0 * 2 ** (scale[i % 12] / 12), 0.45), t + i * d / max(1, n), g)
    elif k == 'cut':
        place(whoosh(0.45, True), t - 0.45, g); place(thud(48, 0.35), t, g * 0.7); place(click(1400), t, g * 0.5)
    else:
        print(f'unknown cue type: {k}', file=sys.stderr)

sfx = np.tanh(out * 0.9); peak = np.max(np.abs(sfx)) or 1
pcm = (np.stack([sfx, sfx], 1) / peak * 0.89 * 32767).astype('<i2')
w = wave.open(OUT, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
print(f'wrote {OUT}: {DUR:.2f} s, {len(cues)} cues')
