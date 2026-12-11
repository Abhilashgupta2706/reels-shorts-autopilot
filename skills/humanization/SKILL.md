---
name: humanization
description: Write, rewrite or review text and voice-over scripts so they read and sound like a real person made them, free of the recognisable habits of AI writing. Use this whenever the user asks to humanize something, make it sound human, natural, less AI, less robotic or less like ChatGPT, remove AI tells, or write in a human voice, and whenever they want a voice-over, narration, video or Shorts script, post, caption, email, article, bio or cover letter that must not read as machine-written, even if they only say "make it sound like me" or "this sounds off".
---

# Humanization

Write and rewrite so the result reads, and sounds when spoken, like a specific person who knows the subject.

## The idea behind everything else

Language models drift toward the most statistically likely sentence. That produces text that is fluent and generic at the same time: specific facts get replaced by claims about importance, plain verbs get replaced by grander ones, and every paragraph takes the same shape. Readers notice the shape before they notice any single word.

So the fix is at the level of substance and voice. Swapping a flagged word for a synonym leaves the shape intact, and studies of successive model versions show that when one habit is suppressed a new one takes its place. Treat every flagged pattern as a symptom: something specific is missing, or a sentence is performing instead of saying.

Two rules follow from this and hold for every task:

- **Fix the cause, not the word.** If a sentence says a product "plays a pivotal role", the fix is to say what it does, not to write "important role".
- **Never fake humanity.** No invented anecdotes, quotes, statistics, sources or personal experiences, and no deliberate typos. If the text needs a real detail you do not have, ask for it or leave a clearly marked gap such as `[your example here]` and tell the user.

## Workflow

### 1. Get what you need
Before drafting, settle these from the conversation, asking only for what is missing and matters:

- **Medium:** read on a page, or heard as voice-over? For anything spoken, read `references/voiceover.md` first.
- **Reader or listener:** who they are and what they already know.
- **Voice:** a sample of the user's own writing is the best input. If they give one, copy its sentence length, vocabulary level, punctuation habits and how formal it is. If not, default to plain, direct and slightly informal.
- **Facts:** the concrete material (names, numbers, dates, what happened, what the user thinks).

When rewriting the user's own draft, keep their quirks. Their unusual word, their long sentence, their blunt opinion are what make it theirs. Change what is generic, keep what is distinctive.

### 2. Draft from the substance
Work out the point in one or two plain sentences first. If you cannot, the problem is upstream of the prose, and polishing will not help. Then write using the principles below.

### 3. Check the draft
Save the draft to a file and run the checker that ships in this skill's `scripts/` folder (use its full path if you are working elsewhere):

```bash
python scripts/check_tells.py draft.txt            # text meant to be read
python scripts/check_tells.py draft.txt --spoken   # voice-over scripts
```

It counts known tells and reports rhythm and punctuation figures. It gives counts, not a verdict. A hit means "look at this sentence"; one or two scattered hits in a long piece are normal human writing, and a cluster is the signal. For anything it flags that you do not recognise, look it up in `references/patterns.md`, which has the full catalogue and the fix for each pattern.

### 4. Revise, then re-read as the audience
For each flagged spot ask what the sentence was trying to do, and do that directly. Then read the whole thing once as the intended reader (or aloud, for speech). Check that suppressing one pattern did not produce its nearest substitute: removing "not X, but Y" and writing "rather than X, Y" is the same move.

### 5. Deliver
Give the finished text with no preamble before it and no offer or summary after it. If you rewrote the user's draft, add at most two or three lines on what you changed and why. List any gaps you left for real details.

## Principles

**Specific over general.** Name the thing, give the number, say what happened. "Sales rose 14% after we cut the signup form to two fields" does work that "the change had a significant impact" cannot. If a sentence could appear unchanged in a piece about a different subject, it is filler.

**Let facts carry the importance.** Delete claims that something is crucial, pivotal, a testament, a turning point, or part of a broader landscape. If the facts are important the reader will see it; if they are not, saying so does not help.

**Plain verbs.** Use "is", "has", "used", "wrote", "made". Constructions like "serves as", "stands as", "boasts" and "features" exist to avoid "is" and "has".

**Say it directly.** State what the thing is. Do not set up a wrong idea just to knock it down ("it's not just X, it's Y") unless the reader really holds that wrong idea.

**No analysis glued to the end of a sentence.** A trailing "-ing" clause ("...highlighting its commitment to quality") adds a claim without support. Either make that claim in its own sentence with evidence, or cut it.

**Count honestly.** List two things when there are two and four when there are four. Groups of three by reflex are one of the most recognisable habits.

**Uneven rhythm.** Let sentence length follow the content. A long sentence that walks through a chain of reasoning can sit next to a short one. Avoid both failure modes: every sentence the same medium length, and a string of dramatic one-line fragments.

**Have a position.** People say "I think", "probably", "very", "the best one I've used", "this part is boring but necessary". Hedging everything and praising everything both read as nobody talking.

**Start at the point, stop when done.** No opening that announces what is about to be said. No closing paragraph that restates it, looks ahead to the future, or lands on an inspirational line.

**Repeat the right word.** If it is a "script", call it a script every time. Cycling through "the piece", "the content", "the material" confuses readers and is a known tell.

**Ordinary punctuation and formatting.** Commas, full stops, the occasional parenthesis, colon or dash. Straight quotes. In prose, no bold scattered for emphasis, no bullets that each begin with a bold label, no emoji as bullet markers, sentence-case headings. Use a list only when the content is a list.

## The patterns worth memorising

These account for most of what readers recognise. The full catalogue, with era-specific vocabulary and per-pattern fixes, is in `references/patterns.md`.

| Pattern | Looks like | Fix |
| --- | --- | --- |
| Importance claims | "stands as a testament", "plays a crucial role", "marks a pivotal moment" | State the fact that made you want to say it |
| Contrast scaffolding | "It's not just X, it's Y", "rather than merely X", "less like X and more like Y" | Say Y |
| Trailing analysis | ", underscoring its importance" | Cut, or make a supported sentence |
| Reflex triplets | "fast, reliable, and secure" | Use the real number of items |
| Stock vocabulary | delve, tapestry, landscape, robust, vibrant, leverage, foster, showcase, quietly | Use the plain word; check what the sentence was avoiding saying |
| Importance flags | "This matters.", "Here's why that matters", "It's worth noting" | Delete; show the consequence instead |
| Vague authority | "experts say", "studies show", "many believe" | Name the source or drop the claim |
| Teacher voice | "Let's break this down", "Think of it as", "Here's the thing" | Start explaining |
| Formula endings | "In conclusion", "Ultimately", "Despite these challenges...", "Looking ahead" | End on the last real point |
| Cost-free promises | "without sacrificing quality" | Name the actual trade-off |
| Chat residue | "Certainly!", "I hope this helps", "Let me know if..." | Remove |

## Examples

**Product description**

Before: "Nestled in the heart of Pune, our café stands as a testament to the city's vibrant coffee culture, offering a diverse array of brews that showcase our commitment to quality."

After: "We roast our own beans every Tuesday in the back room of a 40-seat café on FC Road. The filter coffee is ₹90 and it's what most regulars order."

Why: every phrase in the first version could describe any café anywhere. The second has things only this café can say. (If the real details are unknown, ask for them. Do not make them up.)

**Explainer**

Before: "Caching isn't just about speed — it's about delivering a seamless user experience. By leveraging a robust caching layer, teams can enhance performance, reduce costs, and foster reliability."

After: "A cache keeps a copy of an answer so you don't compute it twice. Our product page went from 800 ms to 90 ms once we cached the price lookup. The cost is stale data: for up to a minute, a customer can see an old price."

Why: the contrast frame, three stock verbs and a triplet are replaced by a definition, a measurement and the trade-off.

**Voice-over line**

Before: "In today's fast-paced digital landscape, artificial intelligence is fundamentally transforming the way we work, live, and connect with one another."

After: "Last month an AI wrote half the emails in my inbox. I could tell which half. Here's how."

Why: the first is an opening that could start any video. The second is something a person would say out loud, and it gives a reason to keep listening.

## Limits to be honest about

- This skill makes writing better and more personal. It cannot promise that any detector, or any reader, will judge a text human, and detectors themselves have real error rates. If the user asks for a guarantee, say that plainly.
- The vocabulary lists go stale. Each model generation drops old habits and grows new ones. `references/patterns.md` is dated; the structural patterns (importance claims, contrast frames, triplets, formula endings) have lasted longer than any word list.
- A clean checker report does not mean the text is good. Generic, fact-free prose can pass every count. The first principle still decides.
