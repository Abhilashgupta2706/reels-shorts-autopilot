#!/usr/bin/env python3
"""Turn narration word timestamps + the exact script into phrase captions.

Usage:
  python3 captions_from_words.py <words.json> <script.txt> > captions.json

words.json: a list of {"word": str, "start": seconds, "end": seconds}
            (normalize your TTS or transcriber output into this shape first;
             convert milliseconds to seconds if needed).
Output:     {"duration": float, "captions": [[start, end, text], ...],
             "words": [[start, end, word, captionIndex], ...],
             "sentences": [[start, text], ...]}
"words" feeds the renderer's WORDS array (marker / underline / pop captions);
its words are exactly the caption's words, in order.
Captions keep the script's punctuation and spelling. A phrase breaks after
, . : ; ? ! or once it has 6+ words, but never right after a small word
(a, the, of, you, ...) and never when only 1-3 words remain before the
next punctuation (no orphans).
"""
import json, re, sys
from difflib import SequenceMatcher

words = json.load(open(sys.argv[1]))
script = open(sys.argv[2]).read().strip()
norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())

s_tok = script.split()
t_norm = [norm(w.get('word') or w.get('text') or '') for w in words]
s_norm = [norm(w) for w in s_tok]

times = [None] * len(s_tok)
sm = SequenceMatcher(a=s_norm, b=t_norm, autojunk=False)
for blk in sm.get_matching_blocks():
    for k in range(blk.size):
        w = words[blk.b + k]
        times[blk.a + k] = (float(w['start']), float(w['end']))
# fill gaps (numbers, hyphenations) by interpolating between known neighbours
known = [i for i, t in enumerate(times) if t]
if not known:
    sys.exit('No words matched; check words.json format.')
for i in range(len(times)):
    if times[i] is None:
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        if prev is None: times[i] = (times[nxt][0], times[nxt][0])
        elif nxt is None: times[i] = (times[prev][1], times[prev][1] + 0.3)
        else:
            frac = (i - prev) / (nxt - prev)
            st = times[prev][1] + (times[nxt][0] - times[prev][1]) * frac
            times[i] = (st, st + 0.2)

phrases, cur = [], []
WEAK = {'a','an','the','of','to','for','in','on','at','and','or','but','you','your','it','its','is','that','with','by','as','from','this'}
def to_punct(i):  # tokens left until (and including) the next punctuation
    for j in range(i, len(s_tok)):
        if re.search(r"[,.:;?!]$", s_tok[j]): return j - i + 1
    return len(s_tok) - i
for i, tok in enumerate(s_tok):
    cur.append(i)
    weak = norm(tok) in WEAK  # never end a phrase on a, the, of, you, ...
    if re.search(r"[,.:;?!]$", tok) or (len(cur) >= 6 and to_punct(i + 1) > 3 and not weak):
        phrases.append(cur); cur = []
if cur: phrases.append(cur)

caps = []
for j, ph in enumerate(phrases):
    start = max(0.0, times[ph[0]][0] - 0.05)
    caps.append([round(start, 2), None, ' '.join(s_tok[i] for i in ph)])
duration = round(times[-1][1] + 1.2, 2)
for j in range(len(caps)):
    caps[j][1] = caps[j + 1][0] if j + 1 < len(caps) else duration

word_rows = []
for j, ph in enumerate(phrases):
    for i in ph:
        word_rows.append([round(times[i][0], 2), round(times[i][1], 2), s_tok[i], j])

sentences, cur_start, buf = [], None, []
for i, tok in enumerate(s_tok):
    if cur_start is None: cur_start = times[i][0]
    buf.append(tok)
    if re.search(r"[.?!]$", tok):
        sentences.append([round(cur_start, 2), ' '.join(buf)]); cur_start, buf = None, []
if buf: sentences.append([round(cur_start, 2), ' '.join(buf)])

print(json.dumps({'duration': duration, 'captions': caps, 'words': word_rows, 'sentences': sentences}, indent=1))
