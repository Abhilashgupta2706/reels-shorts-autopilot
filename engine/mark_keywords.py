#!/usr/bin/env python3
"""Caption keyword marks, written straight into the script.

Mark words in script_marked.txt:  [word] accent box · {word} gold box (#1, money, payoff)
<word> blue box (the one big idea) · !word! red box (failure) · +word+ green box (fix)
Marks may span words: [design team].

Usage:
  python3 mark_keywords.py strip script_marked.txt > script.txt        # plain text for TTS
  python3 mark_keywords.py map script_marked.txt captions.json > hl.json
captions.json words are the script's tokens in order, so token i = WORDS[i].
"""
import json, re, sys
PAIRS = {'[': (']', 'acc'), '{': ('}', 'gold'), '<': ('>', 'idea'), '!': ('!', 'bad'), '+': ('+', 'good')}
def parse(txt):
    toks, out, kind = txt.split(), [], None
    for tok in toks:
        k_here = kind; core = tok
        if kind is None and core[:1] in PAIRS:
            kind = PAIRS[core[0]][1]; close = PAIRS[core[0]][0]; core = core[1:]; k_here = kind
        elif kind is not None:
            close = [c for c, (cl, k) in PAIRS.items() if k == kind][0]; close = PAIRS[close][0]
        if kind is not None:
            m = re.search(re.escape(close) + r"([^\w]*)$", core)
            if m: core = core[:m.start()] + m.group(1); kind = None
        out.append((core, k_here))
    return out
mode, src = sys.argv[1], open(sys.argv[2]).read().strip()
toks = parse(src)
if mode == 'strip':
    print(' '.join(t for t, _ in toks))
else:
    words = json.load(open(sys.argv[3]))['words']
    if len(words) != len(toks): sys.stderr.write(f'warning: {len(toks)} script tokens vs {len(words)} caption words\n')
    print(json.dumps({str(i): k for i, (_, k) in enumerate(toks) if k and i < len(words)}))
