#!/usr/bin/env python3
"""Count known AI-writing tells in a draft and report rhythm and punctuation figures.

Usage:
    python check_tells.py draft.txt            # text meant to be read
    python check_tells.py draft.txt --spoken   # voice-over / narration scripts
    python check_tells.py draft.txt --json     # machine-readable output
    cat draft.txt | python check_tells.py -    # read from stdin

This reports counts, not a verdict. A hit means "look at this sentence".
Scattered single hits are normal human writing; clusters are the signal.
Thresholds marked "heuristic" are rough guides, not research findings.
See references/patterns.md for what each category means and how to fix it.
"""
import argparse
import json
import re
import statistics
import sys

# --- Phrase and word categories -------------------------------------------
# Each entry: category name -> (pattern section in patterns.md, [regexes]).
CATEGORIES = {
    "stock vocabulary": ("2", [
        r"\badditionally\b", r"\balign(?:s|ed|ing)? with\b", r"\bboast(?:s|ed|ing)?\b",
        r"\bbolster(?:s|ed|ing)?\b", r"\bcrucial\b", r"\bdeep dive\b", r"\bdelv(?:e|es|ed|ing)\b",
        r"\benduring\b", r"\benhanc(?:e|es|ed|ing)\b", r"\bfoster(?:s|ed|ing)?\b",
        r"\bgarner(?:s|ed|ing)?\b", r"\binterplay\b", r"\bintrica(?:te|cies|cy)\b",
        r"\blandscape\b", r"\bmeticulous(?:ly)?\b", r"\bpivotal\b", r"\brobust\b",
        r"\bshowcas(?:e|es|ed|ing)\b", r"\btapestry\b", r"\btestament\b",
        r"\bunderscor(?:e|es|ed|ing)\b", r"\bvibrant\b", r"\bleverag(?:e|es|ed|ing)\b",
        r"\bseamless(?:ly)?\b", r"\bmultifaceted\b", r"\brealm\b", r"\bparadigm\b",
        r"\becosystem\b", r"\bdependable\b", r"\bnestled\b", r"\bgroundbreaking\b",
        r"\brenowned\b", r"\bdiverse array\b", r"\bin the heart of\b", r"\bvaluable insights?\b",
    ]),
    "importance claims": ("1.1", [
        r"\b(?:stands?|serves?) as an? (?:testament|reminder|symbol|beacon)\b",
        r"\b(?:is|are|was|were) an? testament\b", r"\ba testament to\b",
        r"\bplay(?:s|ed|ing)? an? (?:crucial|pivotal|vital|significant|key|important|central) role\b",
        r"\bpivotal moment\b", r"\bturning point\b", r"\bevolving landscape\b",
        r"\bindelible mark\b", r"\bdeeply rooted\b", r"\bfocal point\b",
        r"\bsetting the stage for\b", r"\breflects? (?:a )?broader\b",
        r"\b(?:underscores?|highlights?) (?:its|the|their) (?:importance|significance)\b",
        r"\b(?:enduring|lasting) (?:legacy|impact|influence)\b",
        r"\b(?:marks?|represents?) a (?:significant |major )?shift\b",
    ]),
    "avoiding is/has": ("3.1", [
        r"\bserv(?:es|ed|ing) as\b", r"\bstands? as\b", r"\bfunctions? as\b",
        r"\boperates? as\b", r"\bholds? the distinction\b", r"\bboasts? an?\b",
    ]),
    "contrast scaffolding": ("3.2", [
        r"\bnot (?:just|only|merely|simply)\b", r"\b(?:isn't|aren't|wasn't) (?:just|only|merely|simply)\b",
        r"\bit(?:'s| is) not [^.!?\n]{1,60}?[,;—–-] ?it(?:'s| is)\b",
        r"\brather than (?:simply|merely|just|relying)\b",
        r"\bless like an? [^.!?\n]{1,40}? and more like\b",
        r"\bis more than (?:just |an? )", r"\bno [\w-]+, no [\w-]+, just\b",
        r"\binstead,? it is\b",
        r"\b(?:it|this|that)(?:'s| is) not [^.!?\n]{1,50}[.!] (?:it|this|that)(?:'s| is)\b",
    ]),
    "trailing -ing analysis": ("1.5", [
        r", (?:highlighting|underscoring|emphasizing|emphasising|reflecting|showcasing|ensuring|"
        r"fostering|contributing to|symbolizing|symbolising|demonstrating|illustrating|"
        r"cementing|solidifying|enhancing)\b",
    ]),
    "importance flags and filler lead-ins": ("3.8-3.9", [
        r"\bthis matters\b", r"\bmatters because\b", r"\bwhy (?:it|this|that) matters\b",
        r"\bmatters more than\b", r"\bit(?:'s| is) (?:important|worth) (?:to note|noting)\b",
        r"\bimportantly\b", r"\bnotably\b", r"\bat its core\b", r"\bwhen it comes to\b",
        r"\bthe (?:truth|reality) is\b", r"\bin today's\b",
    ]),
    "teacher voice and false suspense": ("5", [
        r"\blet(?:'s| us) (?:break (?:this|it) down|dive in|dive into|explore|unpack|take a (?:closer )?look)\b",
        r"\bhere(?:'s| is) the (?:thing|kicker|catch|deal)\b", r"\bthink of it as\b",
        r"\bimagine a world\b", r"\bwhat if i told you\b", r"\bwithout further ado\b",
        r"\bin this (?:article|post|video|guide),? (?:we|i)(?:'ll| will)\b",
        r"\bhere(?:'s| is) where it gets interesting\b",
    ]),
    "formula closers and transitions": ("4", [
        r"\bin (?:summary|conclusion)\b", r"(?:^|\n)\s*overall,", r"\bultimately,",
        r"\bto sum up\b", r"\blooking ahead\b", r"\bwhat comes next\b", r"\bmoving forward\b",
        r"\bdespite (?:these|its|the) challenges\b", r"\bfuture (?:outlook|prospects)\b",
        r"\badds? another layer\b", r"\banother dimension\b", r"\btogether,? these\b",
    ]),
    "vague authority": ("1.7", [
        r"\bexperts? (?:say|argue|believe|agree|suggest)s?\b", r"\b(?:studies|research) (?:show|shows|suggest|suggests)\b",
        r"\bobservers have\b", r"\bindustry reports\b", r"\bsome critics\b",
        r"\bit is widely (?:believed|regarded|considered)\b", r"\bmany (?:people |experts )?believe\b",
    ]),
    "vague connection": ("1.6", [
        r"\b(?:associated|connected) with\b", r"\bin (?:connection|association) with\b",
    ]),
    "hedging about gaps": ("1.9", [
        r"\bwhile specific details\b", r"\bnot widely (?:available|documented|disclosed)\b",
        r"\bbased on available information\b", r"\bdoes not (?:by itself )?establish\b",
        r"\bnot necessarily\b", r"\b(?:may|can) provide\b", r"\bmaintains a low profile\b",
    ]),
    "cost-free promises": ("3.10", [
        r"\bwithout (?:sacrificing|losing|compromising|requiring)\b",
    ]),
    "magic adverbs and intensifiers": ("2.5", [
        r"\bquietly\b", r"\bdeeply\b", r"\bfundamentally\b", r"\bincredibly\b",
        r"\bremarkably\b", r"\bprofound(?:ly)?\b", r"\bgenuinely\b", r"\btruly\b",
    ]),
    "chat residue": ("7", [
        r"\bi hope this helps\b", r"\bcertainly!", r"\bof course!", r"\bgreat question\b",
        r"\byou(?:'re| are) absolutely right\b", r"\bwould you like me to\b",
        r"\blet me know if\b", r"\bis there anything else\b",
        r"\bas an? (?:ai|large) language model\b", r"\bas of my last (?:knowledge|training)\b",
        r"\bi hope this (?:message|email) finds you well\b",
        r"\[(?:your|insert|company|name)[^\]]*\]", r"\b20\d\d-xx-xx\b",
        r"oaicite|contentreference|turn0search|utm_source=(?:chatgpt|openai|copilot)",
    ]),
}

SENTENCE_OPENERS = re.compile(
    r"^(?:additionally|moreover|furthermore|however|consequently|notably|importantly|"
    r"ultimately|overall|in addition|as a result)\b", re.I)
TRIPLET = re.compile(
    r"\b[\w'-]+(?: [\w'-]+){0,2}, [\w'-]+(?: [\w'-]+){0,2},? (?:and|or) [\w'-]+", re.I)
CONTRACTION = re.compile(
    r"\b(?:\w+n['’]t|\w+['’](?:re|ve|ll|d|m)|"
    r"(?:it|that|there|here|what|who|he|she|let|where|how)['’]s)\b", re.I)
FIRST_PERSON = re.compile(r"\b(?:i|i'm|i've|i'd|i'll|me|my|we|we're|we've|our|us)\b", re.I)
SECOND_PERSON = re.compile(r"\b(?:you|your|you're|you've|you'll)\b", re.I)
BOLD_LABEL_BULLET = re.compile(r"^\s*(?:[-*•]|\d+[.)])\s+\*\*[^*\n]+\*\*", re.M)
MD_BOLD = re.compile(r"\*\*[^*\n]+\*\*")
HEADING = re.compile(r"^\s{0,3}#{1,6}\s+(.+?)\s*$", re.M)
EMOJI_LEAD = re.compile(r"^\s*(?:[-*•]\s*|#{1,6}\s*)?[\U0001F300-\U0001FAFF☀-➿]", re.M)
SMALL_WORDS = {"a", "an", "the", "and", "or", "but", "of", "in", "on", "to", "for", "with", "at", "by", "vs", "is"}


def split_sentences(text):
    flat = re.sub(r"\s+", " ", re.sub(r"^\s*(?:[-*•]|\d+[.)]|#{1,6})\s+", "", text, flags=re.M))
    parts = re.split(r"(?<=[.!?])[\"'”’)]*\s+(?=[\"'“‘(]*[A-Z0-9])", flat)
    return [p.strip() for p in parts if len(p.split()) >= 1 and re.search(r"\w", p)]


def line_of(text, pos):
    return text.count("\n", 0, pos) + 1


def title_case_headings(text):
    hits = []
    for m in HEADING.finditer(text):
        words = [w for w in re.findall(r"[A-Za-z][\w'-]*", m.group(1))]
        if len(words) < 3:
            continue
        rest = [w for w in words[1:] if w.lower() not in SMALL_WORDS]
        if rest and all(w[0].isupper() for w in rest):
            hits.append((line_of(text, m.start()), m.group(1)))
    return hits


def anaphora_runs(sentences):
    runs, i = 0, 0
    keys = [" ".join(s.lower().split()[:2]) for s in sentences]
    while i < len(keys):
        j = i
        while j + 1 < len(keys) and keys[j + 1] == keys[i] and len(keys[i].split()) == 2:
            j += 1
        if j - i >= 2:
            runs += 1
        i = j + 1
    return runs


def analyse(text, spoken=False):
    words = re.findall(r"[A-Za-z0-9À-ɏ][\w'’-]*", text)
    n_words = max(len(words), 1)
    per_k = lambda n: round(n * 1000 / n_words, 1)
    lower = text.lower()

    categories = {}
    for name, (section, patterns) in CATEGORIES.items():
        hits = []
        for pat in patterns:
            for m in re.finditer(pat, text, re.I):
                hits.append({"line": line_of(text, m.start()), "text": text[m.start():m.end()].strip()})
        if hits:
            hits.sort(key=lambda h: h["line"])
            categories[name] = {"section": section, "count": len(hits), "per_1000_words": per_k(len(hits)), "hits": hits}

    sentences = split_sentences(text)
    lengths = [len(s.split()) for s in sentences]
    mean_len = round(statistics.mean(lengths), 1) if lengths else 0
    sd_len = round(statistics.pstdev(lengths), 1) if len(lengths) > 1 else 0
    cv = round(sd_len / mean_len, 2) if mean_len else 0

    em = text.count("—") + len(re.findall(r"(?<=\w) -- (?=\w)", text))
    structure = {
        "words": len(words),
        "sentences": len(sentences),
        "mean_sentence_words": mean_len,
        "sentence_length_stdev": sd_len,
        "sentence_length_variation": cv,
        "longest_sentence_words": max(lengths) if lengths else 0,
        "em_dashes": em,
        "em_dashes_per_1000": per_k(em),
        "semicolons_colons_parens": text.count(";") + text.count(":") + text.count("("),
        "triplets": len(TRIPLET.findall(text)),
        "triplets_per_1000": per_k(len(TRIPLET.findall(text))),
        "stock_sentence_openers": sum(1 for s in sentences if SENTENCE_OPENERS.match(s)),
        "anaphora_runs": anaphora_runs(sentences),
        "self_answered_questions": len(re.findall(r"\b[A-Z][^.!?\n]{0,30}\?\s+[A-Z][^.!?\n]{0,40}[.!]", text)),
        "bold_label_bullets": len(BOLD_LABEL_BULLET.findall(text)),
        "markdown_bold_spans": len(MD_BOLD.findall(text)),
        "title_case_headings": len(title_case_headings(text)),
        "emoji_led_lines": len(EMOJI_LEAD.findall(text)),
        "curly_quotes": len(re.findall(r"[“”‘’]", text)),
        "arrows": len(re.findall(r"[→⇒]", text)),
    }
    human = {
        "contractions_per_1000": per_k(len(CONTRACTION.findall(text))),
        "first_person_per_1000": per_k(len(FIRST_PERSON.findall(text))),
        "second_person_per_1000": per_k(len(SECOND_PERSON.findall(text))),
        "questions": text.count("?"),
        "exclamations": text.count("!"),
    }

    notes = []
    if len(lengths) >= 8 and cv < 0.35:
        notes.append("Sentence lengths are very even (heuristic: variation under 0.35). Vary them.")
    if em >= 3 and structure["em_dashes_per_1000"] > 4:
        notes.append("Em dash rate is high (heuristic: above about 4 per 1,000 words).")
    if n_words >= 300 and em == 0 and structure["semicolons_colons_parens"] == 0:
        notes.append("Only commas and full stops in a long text. A total lack of other punctuation is its own signal.")
    if structure["triplets"] >= 3 and structure["triplets_per_1000"] > 8:
        notes.append("Many three-item lists. Check each one has three real items.")
    if structure["bold_label_bullets"] >= 3:
        notes.append("Bullets that each start with a bold label. Write prose or a plain list.")
    if structure["title_case_headings"]:
        notes.append("Title Case headings found. Use sentence case unless the house style says otherwise.")
    if structure["emoji_led_lines"]:
        notes.append("Emoji used as heading or bullet markers.")
    total_hits = sum(c["count"] for c in categories.values())
    if total_hits >= 4 and per_k(total_hits) > 15:
        notes.append("Flagged phrases are dense (heuristic: above 15 per 1,000 words). Rewrite from the substance; do not swap words.")
    if n_words >= 150 and human["contractions_per_1000"] < 3 and not spoken:
        notes.append("Almost no contractions. Fine for formal writing; stiff for anything conversational.")

    result = {"categories": categories, "structure": structure, "human_markers": human,
              "flagged_phrases_total": total_hits, "flagged_per_1000_words": per_k(total_hits), "notes": notes}

    if spoken:
        long_sents = [{"words": len(s.split()), "text": s[:90]} for s in sentences if len(s.split()) > 25]
        hard = []
        for pat, label in [(r"\([^)]*\)", "parenthesis"), (r"\b(?:e\.g\.|i\.e\.|etc\.|vs\.?)(?=\W|$)", "abbreviation"),
                           (r"[%&/@#]|\$\d", "symbol"), (r"\b\d{1,3}(?:,\d{3})+\b|\b\d+\.\d+\b|\b\d{5,}\b", "awkward number"),
                           (r"https?://\S+|www\.\S+", "URL"), (r";", "semicolon")]:
            for m in re.finditer(pat, text):
                hard.append({"line": line_of(text, m.start()), "kind": label, "text": m.group(0)[:40]})
        written = [m.group(0) for m in re.finditer(
            r"\b(?:furthermore|moreover|additionally|however|therefore|thus|consequently|utilize|regarding|in order to)\b", lower)]
        result["spoken"] = {
            "estimated_seconds_at_150wpm": round(len(words) / 150 * 60),
            "sentences_over_25_words": long_sents,
            "hard_to_say": sorted(hard, key=lambda h: h["line"]),
            "written_style_words": written,
        }
        if human["contractions_per_1000"] < 10 and n_words >= 60:
            notes.append("Few contractions for a spoken script. Use it's, don't, we're unless stressing the word.")
        if long_sents:
            notes.append(f"{len(long_sents)} sentence(s) over 25 words. Hard to say in one breath.")
        if human["second_person_per_1000"] == 0 and human["first_person_per_1000"] == 0 and n_words >= 60:
            notes.append("No 'I', 'we' or 'you'. Spoken scripts usually talk to someone.")
    return result


def print_report(r, spoken):
    s = r["structure"]
    print(f"Words: {s['words']}   Sentences: {s['sentences']}   "
          f"Flagged phrases: {r['flagged_phrases_total']} ({r['flagged_per_1000_words']} per 1,000 words)")
    print()
    if r["categories"]:
        print("FLAGGED PHRASES (see references/patterns.md, section shown in brackets)")
        for name, c in sorted(r["categories"].items(), key=lambda kv: -kv[1]["count"]):
            print(f"  {name} [{c['section']}]: {c['count']}")
            for h in c["hits"][:12]:
                print(f"      line {h['line']}: {h['text']}")
            if c["count"] > 12:
                print(f"      ... and {c['count'] - 12} more")
    else:
        print("No flagged phrases.")
    print()
    print("RHYTHM AND PUNCTUATION")
    print(f"  Sentence length: mean {s['mean_sentence_words']} words, stdev {s['sentence_length_stdev']}, "
          f"variation {s['sentence_length_variation']}, longest {s['longest_sentence_words']}")
    print(f"  Em dashes: {s['em_dashes']} ({s['em_dashes_per_1000']} per 1,000)   "
          f"Semicolons, colons, parentheses: {s['semicolons_colons_parens']}")
    print(f"  Three-item lists: {s['triplets']} ({s['triplets_per_1000']} per 1,000)   "
          f"Stock sentence openers: {s['stock_sentence_openers']}   Anaphora runs: {s['anaphora_runs']}   "
          f"Self-answered questions: {s['self_answered_questions']}")
    print(f"  Formatting: bold-label bullets {s['bold_label_bullets']}, bold spans {s['markdown_bold_spans']}, "
          f"Title Case headings {s['title_case_headings']}, emoji-led lines {s['emoji_led_lines']}, "
          f"curly quotes {s['curly_quotes']}, arrows {s['arrows']}")
    h = r["human_markers"]
    print()
    print("HUMAN-SIDE MARKERS (information only)")
    print(f"  Contractions {h['contractions_per_1000']} per 1,000   First person {h['first_person_per_1000']}   "
          f"Second person {h['second_person_per_1000']}   Questions {h['questions']}   Exclamations {h['exclamations']}")
    if spoken:
        sp = r["spoken"]
        print()
        print("SPOKEN SCRIPT CHECKS")
        print(f"  Estimated read time at 150 wpm: {sp['estimated_seconds_at_150wpm']} seconds")
        for ls in sp["sentences_over_25_words"][:8]:
            print(f"  Long sentence ({ls['words']} words): {ls['text']}...")
        for hs in sp["hard_to_say"][:15]:
            print(f"  Hard to say, line {hs['line']} ({hs['kind']}): {hs['text']}")
        if sp["written_style_words"]:
            print(f"  Written-style words: {', '.join(sorted(set(sp['written_style_words'])))}")
    print()
    if r["notes"]:
        print("NOTES")
        for n in r["notes"]:
            print(f"  - {n}")
    else:
        print("No structural notes.")
    print()
    print("Counts, not a verdict. A clean report does not mean the text is specific or good.")


def main():
    ap = argparse.ArgumentParser(description="Count AI-writing tells in a draft.")
    ap.add_argument("path", help="text or markdown file, or - for stdin")
    ap.add_argument("--spoken", action="store_true", help="add checks for voice-over scripts")
    ap.add_argument("--json", action="store_true", help="print JSON instead of a report")
    a = ap.parse_args()
    text = sys.stdin.read() if a.path == "-" else open(a.path, encoding="utf-8").read()
    if not text.strip():
        sys.exit("The file is empty.")
    r = analyse(text, a.spoken)
    if a.json:
        print(json.dumps(r, indent=2, ensure_ascii=False))
    else:
        print_report(r, a.spoken)


if __name__ == "__main__":
    main()
