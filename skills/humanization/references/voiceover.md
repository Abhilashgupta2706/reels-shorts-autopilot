# Writing for the ear

Read this before writing or rewriting anything that will be spoken: voice-over, narration, video and Shorts scripts, podcast intros, ads, presentations.

A listener cannot re-read, cannot see punctuation, and hears each word once at the speaker's pace. Text that looks fine on a page often sounds stiff aloud, and AI-style writing sounds worst of all because its long balanced sentences and abstract nouns give a voice nothing to lean on. Everything in `SKILL.md` still applies. This file adds what changes for speech.

## Contents
1. How spoken language differs
2. Sentence rules
3. Words
4. Numbers, names and symbols
5. Structure of a script
6. Pacing and length
7. Marking up for a voice actor or TTS
8. The read-aloud pass
9. Spoken-word tells

## 1. How spoken language differs

People talking use contractions, start sentences with "and", "but" and "so", repeat the key word instead of finding a synonym, and say one thing per breath. They address the listener as "you" and themselves as "I" or "we". Written-style prose read aloud has none of this, which is why it sounds read.

Graphite's 2026 study found that the human samples used first person, direct address, casual qualifiers, anecdotes and exclamation far more than model output did. Those are spoken-language features. A voice-over can use them freely.

## 2. Sentence rules

- **One idea per sentence.** If a sentence needs a comma to add a second thought, try two sentences.
- **Short by default, not uniformly short.** Most sentences under about 18 words, with the occasional longer one that carries a list or a build. A script made only of five-word punches sounds like a trailer.
- **Subject and verb early.** "The update broke login for two hours" works. "Following a deployment that occurred late on Tuesday, login functionality was affected" loses the listener before the verb.
- **No parentheses, no nested clauses.** The ear cannot hold an aside open. Give the aside its own sentence or drop it.
- **Put the important word last.** Spoken emphasis falls at the end of a sentence. "It took three years to fix" lands harder than "Three years is how long the fix took".
- **Fragments are fine.** "Not cheap. But fast." is how people talk. Use them where a person would, not as a rhythm device in every paragraph.

## 3. Words

- **Contractions always**, unless stressing the word: "it's", "don't", "we're", "that's". "Do not" is for emphasis only.
- **Short, common words.** "Use" not "utilize", "about" not "regarding", "but" not "however", "so" not "therefore", "also" not "additionally".
- **Repeat the noun.** In writing, repetition can look clumsy. In speech it is how the listener keeps track. Call the thing by one name throughout.
- **Avoid sound clashes.** Strings of s-sounds, tongue-twisters, and accidental rhymes trip the speaker. Say the line out loud to find them.
- **No abstract noun stacks.** "Implementation of optimization strategies" becomes "how we made it faster".
- **Transitions that people say:** "so", "now", "here's the problem", "and that's when". Not "furthermore", "moreover", "in addition", "it is worth noting".

## 4. Numbers, names and symbols

- **Round and simplify.** "Almost half" beats "47.3 percent" unless the exact figure is the point. One number per sentence where possible.
- **Write numbers the way they should be said** when the reading is ambiguous: "twenty twenty-six", "one point five million", "three in ten".
- **Spell out symbols and abbreviations:** "percent", "and", "dollars", "for example", "versus". Write "A I" or "A.I." only if the voice tool misreads "AI".
- **Give pronunciation for unusual names** in brackets on first use, for the reader's benefit: "Nguyen [win]".
- **No URLs or long codes** unless essential. Say "link in the description".

## 5. Structure of a script

- **Open on the hook, not the topic.** The first line should be a concrete claim, question, image or stake. Cut any opening that begins "In today's world", "Have you ever wondered", "In this video we will".
- **Say where you are going only if the piece is long.** A light signpost ("three things, starting with the cheapest") helps a listener in a five-minute piece. In a 30-second piece it wastes a sixth of the time.
- **One thread.** Each line should make the next one necessary. If lines can be reordered with no loss, the script is a list wearing a voice.
- **End on the last real point or the call to action.** No recap of what was just said in a short piece, no "so there you have it", no reflective closing line about the future.
- **Write visuals and voice together.** If the picture shows it, the voice should add to it, not describe it.

## 6. Pacing and length

Typical English narration runs about 140 to 160 words per minute. Energetic short-form runs faster, calm explainer or documentary slower. Use these as starting estimates and confirm by timing a real read:

| Duration | Approx. words |
| --- | --- |
| 15 seconds | 35–40 |
| 30 seconds | 70–80 |
| 60 seconds | 140–160 |
| 3 minutes | 420–480 |
| 10 minutes | 1,400–1,600 |

The checker's `--spoken` mode prints an estimated read time at 150 words per minute. If the script must hit a fixed length, cut content. Do not ask the voice to speed up.

## 7. Marking up for a voice actor or TTS

Keep markup minimal and consistent, and tell the user what the marks mean.

- A new line for each sentence or breath group. It makes the script easy to read and easy to re-record line by line.
- `...` or a blank line for a pause. `/` for a short beat if the user's convention uses it.
- CAPS or *italics* on the single word to stress, at most once per few lines.
- Direction in square brackets on its own line: `[slower]`, `[smile]`, `[dry]`.
- For text-to-speech tools: commas and full stops control pacing more reliably than special tags. If the tool supports SSML or its own tags, ask the user which tool before adding them, since tags differ between tools and unsupported tags get read aloud.

## 8. The read-aloud pass

Before delivering any spoken script, go through it as if saying it:

1. Can each sentence be said in one breath?
2. Is there any word you would not say to a friend across a table?
3. Does any sentence need to be seen to be understood (a parenthesis, a colon doing real work, a list of more than three items)?
4. Does the first line earn the second?
5. Is the same thing called by the same name each time?

## 9. Spoken-word tells

These are the patterns that make a voice-over sound generated. Most are the written tells in spoken form.

| Tell | Example | Instead |
| --- | --- | --- |
| Generic opener | "In today's fast-paced world..." | Start with the specific claim or scene |
| Hype question | "But what if I told you...?" | Tell them |
| Contrast frame | "This isn't just a phone. It's a revolution." | Say what it does |
| Triple beat | "Faster. Smarter. Better." | The one true adjective, with proof |
| Suspense filler | "Here's the kicker", "And here's where it gets interesting" | Go straight to the interesting part |
| Teacher voice | "Let's dive in", "Let's break it down" | Start |
| Importance flag | "And that matters. Here's why." | Give the consequence |
| Written transitions | "Furthermore", "Moreover", "Additionally" | "And", "also", "so", or nothing |
| No contractions | "It is not what you would expect" | "It's not what you'd expect" |
| Inspirational close | "The future is ours to shape." | End on the point or the ask |
| Even cadence | Every line the same length and stress | Vary; let one line run long |
