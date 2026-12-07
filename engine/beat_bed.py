#!/usr/bin/env python3
"""Original background beat, synthesized from scratch (no samples, no licences needed).

Usage:
  python3 beat_bed.py <duration_s> <out.wav> [--cuts 5.4,18.6,...] [--bpm 110] [--key A] [--seed 7]

With --cuts (scene starts), it picks the tempo (100–120 BPM) and phase that put the most cuts
on a beat, so transitions land on the groove. Writes <out>.json with bpm, offset and beat times
(use the downbeats for chip pops if you like). Calm tech groove: soft kick on 1 and 3, rim on
2 and 4, quiet off-beat hats, a sub-bass line and a slow pad (Am–F–C–G by default). The first
0.6 s stays almost silent (room for an intro sound); the last 1.5 s fades out.
"""
import json, sys, numpy as np
from scipy.signal import butter, sosfilt
a = sys.argv[1:]; DUR, OUT = float(a[0]), a[1]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
SR = 48000; rng = np.random.default_rng(int(opt('--seed', 7)))
cuts = [float(x) for x in opt('--cuts', '').split(',') if x.strip()]

def fit(bpm, off): b = 60 / bpm; return sum(min(((c - off) % b), b - ((c - off) % b)) for c in cuts)
if opt('--bpm'): BPM, OFF = float(opt('--bpm')), 0.0
elif cuts:
    best = min(((fit(bpm, off), bpm, off) for bpm in np.arange(100, 120.01, 0.5) for off in np.linspace(0, 60 / bpm, 24, endpoint=False)))
    _, BPM, OFF = best
else: BPM, OFF = 110.0, 0.0
beat = 60 / BPM; n = int(DUR * SR); mix = np.zeros(n)
lp = lambda x, f: sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
hp = lambda x, f: sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
T = lambda d: np.arange(int(d * SR)) / SR
def put(sig, t, g):
    i = int(t * SR)
    if i >= n or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(0, i); e = min(n, i + len(s)); mix[i:e] += s[:e - i] * g
kick = lambda: (lambda t: np.sin(2 * np.pi * np.cumsum(48 + 90 * np.exp(-t * 35)) / SR) * np.exp(-t * 9))(T(0.4))
rim = lambda: (lambda t: hp(rng.standard_normal(len(t)), 1800) * np.exp(-t * 60) + np.sin(2 * np.pi * 820 * t) * np.exp(-t * 80) * 0.4)(T(0.12))
hat = lambda: (lambda t: hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 110))(T(0.06))
ROOT = {'A': 55.0, 'C': 65.41, 'D': 73.42, 'E': 41.2, 'G': 49.0}[opt('--key', 'A')]
PROG = [0, -4, 3, -2]   # semitones from root per bar: i–VI–III–VII (Am F C G)
MINOR = [0, 3, 7, 10]; MAJ = [0, 4, 7, 11]
def bass(f, d): t = T(d); return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.minimum(1, t * 40) * np.exp(-t * 1.6)
def pad(f, d, chord):
    t = T(d); s = sum(np.sin(2 * np.pi * f * 4 * 2 ** (c / 12) * t + rng.uniform(0, 6)) + 0.5 * np.sin(2 * np.pi * f * 4 * 2 ** (c / 12) * 1.003 * t) for c in chord)
    env = np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.4); return lp(s, 1800) * env
k = 0; t = OFF - beat * 4 * np.ceil(OFF / (beat * 4))
while t < DUR:
    bar, pos = k // 4, k % 4
    if t >= 0.4:
        g = min(1, (t - 0.4) / 2) * (1 if t < DUR - 1.5 else max(0, (DUR - t) / 1.5))
        if pos in (0, 2): put(kick(), t, 0.9 * g)
        if pos in (1, 3): put(rim(), t, 0.22 * g)
        put(hat(), t + beat / 2, 0.10 * g)
        if pos == 0:
            st = PROG[bar % 4]; f = ROOT * 2 ** (st / 12)
            put(bass(f, beat * 2), t, 0.5 * g); put(bass(f, beat * 1.5), t + beat * 2.5, 0.35 * g)
            put(pad(f, beat * 4, MINOR if st in (0,) else MAJ), t, 0.05 * g)
    t += beat; k += 1
mix = lp(mix, 9000); mix /= max(1e-9, np.abs(mix).max()) / 0.8
import wave
with wave.open(OUT, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
beats = [round(OFF + i * beat, 3) for i in range(-8, int(DUR / beat) + 8) if 0 <= OFF + i * beat < DUR]
json.dump({'bpm': BPM, 'offset': round(OFF, 3), 'beats': beats, 'downbeats': beats[::4]}, open(OUT + '.json', 'w'))
print(f'bed {BPM} BPM offset {OFF:.3f}s -> {OUT}' + (f' · cut error avg {fit(BPM, OFF) / len(cuts) * 1000:.0f} ms' if cuts else ''))
