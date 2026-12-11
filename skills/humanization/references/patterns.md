# Catalogue of AI-writing patterns

Compiled December 2026 from Wikipedia's "Signs of AI writing" guide and its subpages, Graphite's "AI Tells" study (September–October 2026), coverage of The Economist's "How to spot AI writing" (July 2026), the tropes.fyi directory, and related studies. Sources are listed at the end.

How to use this file: look up a pattern the checker flagged or a sentence that feels off, read why it reads as generated, and apply the fix. Do not read it as a list of banned words. One hit is nothing; clusters are the signal. Every pattern here also appears in human writing, because models learned from people.

## Contents
1. Content patterns
2. Vocabulary
3. Sentence patterns
4. Paragraph and document structure
5. Tone
6. Punctuation and formatting
7. Chat residue and placeholders
8. Fiction-specific
9. What human writing has more of
10. Things that are NOT reliable tells
11. Where the sources disagree
12. Sources

---

## 1. Content patterns

### 1.1 Inflated significance
Ordinary facts are framed as representing or contributing to something larger.

Phrases: stands as, serves as, is a testament, is a reminder, plays a crucial / pivotal / vital / significant / key role, pivotal moment, underscores its importance, highlights its significance, reflects broader, symbolizing its enduring / lasting, contributing to the, setting the stage for, marking / shaping the, represents a shift, key turning point, evolving landscape, focal point, indelible mark, deeply rooted, forms part of the wider.

Variant: a hedge that admits low importance and then claims importance anyway ("Though it saw limited use, it contributes to the broader history of...").

Fix: delete the claim and keep the fact. If nothing is left, the sentence had no content.

### 1.2 "Has shaped discussions about"
The subject is placed inside unnamed debates or conversations, often followed by three abstract themes.

Fix: name who said what, or cut.

### 1.3 Emphasis on coverage instead of content
The text says the subject was "featured in" or "profiled by" outlets, or that "records identify" it as something, instead of saying what is true.

Phrases: independent coverage, media outlets, trade publications, cited / featured / profiled in, is listed in, records / databases / filings identify, his professional profile lists.

Fix: state the fact directly and attribute once if needed.

### 1.4 Online-presence filler
"Maintains an active social media presence", "a strong digital presence".

Fix: cut, or say something specific (the account, the number, what it posts).

### 1.5 Superficial analysis
A comment on meaning or impact with nothing behind it, usually as a trailing "-ing" clause.

Tail verbs: highlighting, underscoring, emphasizing, ensuring, reflecting, symbolizing, contributing to, cultivating, fostering, encompassing, enhancing, showcasing, demonstrating, illustrating. Also: valuable insights, align with, resonate with.

Fix: cut the tail. If the point is real, give it its own sentence and its evidence.

### 1.6 Vague connection
"Associated with", "connected to", "in connection with", "in association with" in place of the actual relationship.

Fix: say what the relationship is: founded, taught at, was paid by, wrote.

### 1.7 Vague authority and inflated consensus
"Experts argue", "observers have cited", "industry reports", "some critics", "studies show", "several sources" when there is one, "such as" before a list that is actually complete.

Fix: name the source or remove the claim.

### 1.8 Formula challenges-and-future ending
"Despite its [strengths], X faces several challenges..." followed by vague optimism or speculation about future initiatives. Headings like "Challenges and Legacy", "Future Outlook".

Fix: if there is a real problem, describe it concretely where it belongs. End on the last real point.

### 1.9 Hedging about what is not known
"While specific details are limited", "not widely documented", "based on available information", "maintains a low profile", and from mid-2026 models: "should be treated as X rather than Y", "does not by itself establish", "should not be confused with".

Fix: if it is unknown, leave it out or say plainly "I don't know". Do not narrate the gap.

### 1.10 Banal or wrong substance
Noted in academic writing: obvious theses, cause and effect muddled by verbs like "highlights" and "underscores", texts described as acting with no human doing the interpreting, evaluative adjectives that clash with the content, unattributed borrowed arguments, and plain factual errors.

Fix: this is a thinking problem, not a wording one. Check the claim and the logic.

---

## 2. Vocabulary

Words overused by models relative to human text. They tend to arrive together. Meaning matters: "underscore" as a punctuation mark, or "landscape" for actual land, is fine.

### 2.1 Core list
additionally (opening a sentence), align with, boasts (meaning "has"), bolstered, crucial, deep dive, delve, emphasizing, enduring, enhance, fostering, garner, highlight (verb), interplay, intricate / intricacies, landscape (abstract), meticulous / meticulously, pivotal, robust, showcase, tapestry (abstract), testament, underscore (verb), valuable, vibrant.

Also widely reported: leverage, seamless, comprehensive, multifaceted, navigate (figurative), notably, realm, ecosystem, paradigm.

### 2.2 By period
The fashionable words shift with each model generation.

| Period | Typical words |
| --- | --- |
| 2023 to mid-2024 | additionally, boasts, bolstered, crucial, delve, emphasizing, enduring, garner, intricate, interplay, key, landscape, meticulously, pivotal, underscore, tapestry, testament, valuable, vibrant |
| Mid-2024 to mid-2025 | align with, bolstered, crucial, emphasizing, enhance, enduring, fostering, highlighting, pivotal, showcasing, underscore, vibrant |
| Mid-2025 to mid-2026 | emphasizing, enhance, highlighting, showcasing, plus the coverage wording in 1.3 |
| Mid-2026 on | challenge, clearer, dependable, echoed, foster, leverage, matters, multifaceted, practical, prioritize, quietly, steady, universally (Wikipedia marks its source for this row as unreliable) |

### 2.3 By model family (Graphite, 2026)
| Family | Evaluative words | Transitions | Other |
| --- | --- | --- | --- |
| GPT (latest) | dependable, practical, meaningful | another dimension, together these | hedges: may provide, can provide, not necessarily, does not establish |
| Claude (latest) | deliberate, steady, measured, clearer, quietly, practical | looking ahead, what comes next, adds another layer, in practice | superlatives: single most, every single, enormously; "can help you", "is especially helpful" |
| Gemini (latest) | profound, immense, incredibly, remarkably | ultimately this, furthermore the, additionally the | intensifiers: incredibly, absolutely; precision words: exactly, precisely; few contractions |
| Grok | causal, empirical, correlate | | still overuses "underscore" |

About two thirds of the tells Graphite found belonged to one model family only, so no single list covers all models.

### 2.4 Promotional register (mostly older models)
boasts a, vibrant, rich, profound, enhancing, showcasing, exemplifies, commitment to, natural beauty, nestled, in the heart of, groundbreaking, renowned, featuring, diverse array.

### 2.5 "Magic adverbs" and evaluative padding
quietly, deeply, fundamentally, truly, incredibly, remarkably, genuinely. Adjectives that rate instead of describe: meaningful, powerful, dependable, profound.

Fix for all of section 2: use the plain word, then ask what the sentence was avoiding. A cluster of these usually means the paragraph has no concrete content.

---

## 3. Sentence patterns

### 3.1 Avoiding "is" and "has"
serves as, stands as, marks, functions as, operates as, represents, refers to (in a definition), boasts, features, offers, maintains, holds the distinction of being; "ventured into politics as a candidate" for "was a candidate".

Fix: is, are, has, was.

### 3.2 Negative parallelism (definition by contrast)
Forms:
- not just / not only / not merely / not simply X, but Y
- it's not X, it's Y
- no X, no Y, just Z; "Not X. Not Y. Just Z."
- Y rather than X; rather than merely / simply / relying on X
- less like X and more like Y
- is more than a X, it is Y
- instead, it is

Why it reads as generated: it manufactures a misconception to correct. One analysis of ChatGPT messages found some form of "not just X, but Y" in about 6% of them.

Fix: state Y. Keep the contrast only when the reader actually believes X.

### 3.3 Rule of three
Three adjectives, three nouns, three short phrases, three parallel sentences. Stronger signal where flourish is unexpected (a commit message, an email).

Fix: use the true count.

### 3.4 Trailing fragment
A sentence that ends on a short tacked-on phrase after a comma for effect.

### 3.5 Self-answered question
"The result? A disaster." "The catch? It's slow."

Fix: say it as a statement.

### 3.6 Anaphora
Several sentences in a row starting with the same words.

### 3.7 False ranges
"From X to Y" where X and Y are not ends of any real scale ("from startups to sunsets").

### 3.8 Filler lead-ins
It's worth noting, it's important to note, notably, importantly, at its core, when it comes to, the truth is, the reality is, in today's world.

Fix: delete the lead-in; the sentence usually stands.

### 3.9 Importance flags
"This matters." "Here's why that matters." "matters because", "matters more than", "the distinction matters". In Graphite's update, "this matters" was the single strongest phrase for one current model at 116 times the human rate.

Fix: state the consequence.

### 3.10 Cost-free promises
"without sacrificing", "without losing", "without compromising", "without requiring".

Fix: name the trade-off or drop the claim.

### 3.11 Balanced hedge
"While X is true, Y is also important." "Whether you're a beginner or an expert..."

Fix: pick the side the piece is actually about.

### 3.12 Long, evenly built sentences
The Economist's comparison reported model prose with longer sentences joined by "and", fewer commas, semicolons and parentheses, more rare and long words, more nominalizations ("the implementation of" for "implementing"), and little variation in sentence length.

Fix: break up chains, turn nouns back into verbs, vary length.

---

## 4. Paragraph and document structure

| Pattern | Description | Fix |
| --- | --- | --- |
| Preamble | Opens by announcing or restating the task | Start with the content |
| Signposted conclusion | "In summary", "In conclusion", "Overall", "Ultimately" | End on the last point |
| Fractal summaries | Every section ends by restating itself | One statement, once |
| Tie-back | Final line loops to the opening question | Cut unless it adds something |
| Never-ending conclusion | A closing pile of clauses | One clean final sentence |
| Punchy fragments | One-line paragraphs for emphasis, repeatedly | Use rarely |
| Disguised list | "The first... The second... The third..." paragraphs | Write prose that connects, or use a real list |
| Premise stacking | The same point supported several times before it is made | Make the point, give the best support |
| Belaboring | Defending a point nobody disputes | Cut |
| One-point dilution | One idea rephrased across many sentences | Say it once |
| Self-echo | Reusing an earlier word as a faux callback | Cut |
| Duplication | Whole passages repeated | Cut |
| Rapid analogies | A string of historical "X didn't build Y" examples | One apt example, or none |
| Reasoning leak | The text narrates its own planning | Remove |
| Compulsive counting | "Here are 5 reasons" before every list | Just list them |
| Rigid outline | Identical section shapes; "X and Y" headings; "Awards and recognition" | Let structure follow content |

---

## 5. Tone

- **Grandiose stakes:** ordinary subjects described as world-changing.
- **Invented labels:** coined terms like "the X paradox", "the Y trap" with nothing behind them.
- **Quotable one-liners:** lines that sound profound and carry no information.
- **Forced figurative language:** similes and metaphors that clarify nothing ("mannered prose"). Graphite scored two current model families at about 2.5 times the human level on this.
- **Appeal to familiarity:** "a classic problem", "as everyone knows".
- **False suspense:** "Here's the kicker", "Here's the thing", "But here's where it gets interesting".
- **Teacher voice:** "Let's break this down", "Think of it as", "Imagine a world where".
- **Performed vulnerability:** polished confessions with no risk in them.
- **Smoothed courtesy:** "It's understandable that...", uniform positive sentiment, no sharp edges.
- **Sycophancy and calls to action** tacked on.
- **Moralizing** where no one asked.
- **Customer-service register in messages:** "I hope this message finds you well", "I am writing to", "Thank you for your time and consideration", "I understand your concern regarding", "I am happy to", "I respectfully request", "I am committed to", "going forward I will", "I apologize for any inconvenience this may have caused", "A, particularly B" constructions, "concrete examples".

Fix: write as one person to another. Say the request in the first line. Apologise for the specific thing, not for "any" thing.

---

## 6. Punctuation and formatting

| Pattern | Notes |
| --- | --- |
| Em dashes | Heavy use, often with spaces, to punch up a clause. Now historical for the newest models, several of which suppress them almost entirely. Use them as a person would: sometimes. |
| Flat punctuation | Newest models may use only commas and full stops. A total absence of parentheses, colons, semicolons and dashes is its own signal. |
| Curly quotes | Typical of some chatbots, but also of Word and phones. Weak alone. Match the destination. |
| Bold in prose | Emphasising many phrases, "key takeaways" style. |
| Bold-label bullets | Each bullet opens with a bold phrase and a colon. |
| Title Case Headings | Capitalising every main word. Use sentence case. |
| Question-word headings | "What / Why / How" on every section. |
| Emoji markers | Emoji before headings or list items. |
| Small pointless tables | Two-column tables for what one sentence could say. |
| Unicode decoration | Arrows such as → in running text. |
| Markdown in the wrong place | Asterisks, # headings, --- rules pasted into email, a CMS, or a form that does not render them. |
| Heading misuse | Title repeated as a heading; skipped levels; headings with nothing under them. |

---

## 7. Chat residue and placeholders

Remove every trace before delivering.

- Openers and closers: Certainly!, Of course!, Great question, You're absolutely right, I hope this helps, Let me know if you'd like, Would you like me to, Is there anything else, Here is a..., Here's a more detailed breakdown.
- Self-reference: as an AI language model, as of my last knowledge update, I cannot... but I can.
- Unfilled blanks: [Your Name], [Company], [insert example], dates like 2025-XX-XX, placeholder URLs.
- Tool artifacts: oaicite, contentReference, turn0search0, [cite: 1], utm_source=chatgpt.com in links, stray citation brackets.
- Advice to the user left in the text: "be sure to verify before publishing".
- Abrupt cut-off mid-sentence.
- Invented or unverifiable references: dead links, DOIs or ISBNs that do not resolve, book citations with no page.

---

## 8. Fiction-specific

- Stock names that recur by model: Elara Voss; Elena Vasquez, Marcus Chen, Amara Okafor; Aris Thorne, Lena Petrova. Also reported anecdotally: Kira, Priya, Mara, Aria.
- Stock settings and imagery ("whispering woods").
- Synonym cycling for characters and objects.

Fix: choose names and places with a reason behind them (period, region, family).

---

## 9. What human writing has more of

Add these where they are true to the writer, never as decoration.

- Plain "there is", "it has".
- Plain verbs: wrote, moved, used, tried, died.
- Superlatives and definite claims: the first, the only, one of the best.
- Qualifiers and intensifiers in ordinary amounts: very, perhaps, tends to, kind of.
- Wordy everyday connectives: in order to, as a result of, the fact that.
- First person, direct address, anecdotes, casual asides, personal enthusiasm, exclamation marks.
- Contractions.
- Quoted people and named sources.
- Uneven sentence length and the occasional digression.
- The same noun repeated.

---

## 10. Things that are NOT reliable tells

Do not "fix" these on their own.

- Good grammar.
- Formal or academic style in general.
- "Bland" prose.
- A transition word here and there.
- Mixing casual and technical registers.
- An em dash, a curly quote, or a list of three appearing once.

People are poor at this judgment: studies put untrained readers near chance, and one found about 59% accuracy. Detectors also misfire. Never tell a user their own writing "is AI" on the strength of these patterns.

---

## 11. Where the sources disagree

- **Sentence length.** The Economist's comparison reports long, lightly punctuated sentences. A note on Wikipedia about mid-2026 models reports shorter sentences with more full stops and commas, and that note is flagged there as poorly sourced. Unsettled; aim for varied length either way.
- **Convergence.** Wikipedia says model output is not becoming more human-like. Graphite's update shows one family moving toward the human word distribution and another moving away. It depends on the model.
- **Graphite's own limits.** One fixed prompt, web articles only, pre-2023 human baseline; the authors say the tells should not be used to classify authorship.

---

## 12. Sources

- Wikipedia: Signs of AI writing — https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
- Wikipedia: Signs of AI writing/Style — https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing/Style
- Wikipedia: Signs of AI writing/Markup — https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing/Markup
- Wikipedia: Signs of AI use in comments — https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_use_in_comments
- Graphite, "AI Tells" — https://graphite.io/five-percent/research/ai-tells
- VentureBeat on Graphite's Opus 5.5 update — https://venturebeat.com/ai/claude-opus-5-5-uses-em-dashes-99-less-often-and-sounds-more-human-but-still-exhibits-2-548-ai-writing-tells
- Inc. on Graphite — https://www.inc.com/chris-morris/wondering-if-ai-wrote-that-document-these-are-the-surprising-new-clues/91413963
- The Economist, "How to spot AI writing" (30 July 2026), read via Fast Company Brasil — https://fastcompanybrasil.com/ia/esqueca-o-travessao-esses-sinais-entregam-se-um-texto-foi-feito-por-ia/
- Tropes directory — https://tropes.fyi/directory
- Chronicle of Higher Education, "10 Ways AI Is Ruining Your Students' Writing" — https://www.chronicle.com/article/10-ways-ai-is-ruining-your-students-writing
- Towards Data Science, "Is This Slop?" — https://towardsdatascience.com/is-this-slop-detecting-ai-generated-content-without-a-model-2
- Decrypt, "The 5 Biggest 'Tells'" — https://decrypt.co/348923/5-biggest-tells-something-written-ai
