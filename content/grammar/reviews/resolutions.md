# Grammar review: what happened to every flag

First reviewer: Claude wrote the content. Second reviewer: Gemini (`gemini-3.8-flash`, high
reasoning) read every explanation and all 860 drills, one call per topic. Its raw flags are
in the `*.json` files next to this one (`rounds[0]`). `rounds[1]` is a re-check of topics
where a sentence was rewritten.

## Round 1: 39 "error" flags, 79 "minor" flags

### The 39 error flags

| Kind | Count | Decision |
| --- | --- | --- |
| A correct answer would have been marked wrong (word order, completion, spelling variant) | 23 | Fixed |
| Wrong or unnatural German, a wrong answer accepted, or a drill with no real mistake in it | 8 | Fixed |
| Explanation, translation or level wrong or misleading | 6 | Fixed |
| Gemini was wrong | 2 | Not changed |

Examples of real errors:

- `possessives`: "find the mistake" showed *Wir besuchen unsere Onkel in Bern*, which has no mistake (plural). Rewritten.
- `time-expressions`: *Im 2027* was presented as a mistake. It is correct Swiss German. Rewritten with *In 2027*, plus a Swiss note.
- `praeteritum-regular`: *Sie arbeiteten* was accepted although the English said "She". Removed.
- `imperative`: *Komm hier!* was given as correct. It is *Komm her!*.
- `dativ`: *Ich schenke dem Kind etwas* was accepted for "I give the child a present". Replaced.

### Where Gemini was wrong

1. `relative-clauses-dative`, "mit ___ ich arbeite": Gemini said *welchen* is not a Dative plural.
   It is: *welchem, welcher, welchem, welchen*. *Die Kollegen, mit welchen ich arbeite* is correct
   (formal). It stays accepted.
2. `indirect-questions`: Gemini wanted *wieviel* accepted as an official spelling. Current spelling
   writes the question word as two words, *wie viel*. Not added.

### The 79 minor flags

All applied, except:

- `perfekt-haben`: *bei Migros eingekauft* → *in der Migros*. Both are used in Switzerland. Kept.
- `modal-verbs`: Gemini suggested the wrong option *will*. *Ich will nicht arbeiten* would be right
  too, so the option became *bin*.
- `two-part-connectors`: *zwar … aber* added to the table. No sixth example (topics have exactly five).

## Round 2: re-check of 11 topics with rewritten sentences

6 "error" and 13 "minor" flags.

- 4 errors were real, all small, and fixed: the extra-e rule (it does not apply to *lernen*), a
  choice drill where *meine Mitbewohner* was also correct, and two missing accepted answers.
- 2 errors were already handled by the app (typing only the missing part of a sentence), which
  Gemini had not been told about.
- Minor: applied, except *bei Migros* (both forms are used in Switzerland) and *wieviel* (see above).

## Fixes in the app that came out of the review

- Tasks such as *"Es gibt … Studenten."* now accept just the missing part (five flags).
- Two sentences instead of one with a comma are accepted (*… müde. Deshalb …*).

## Claude's own random check

`npm run grammar:sample -- 100 <seed>` draws the same sample again.
"Error" = false German, English or explanation, or a likely correct answer marked wrong.

| Sample | Errors | Notes |
| --- | --- | --- |
| seed 20261129 (after the Gemini fixes) | 3 of 100 | two "find the mistake" drills rejected another correct fix; one English meaning added "tram" |
| (then every "find the mistake" and "change the sentence" drill was gone through, 22 changes) | | |
| seed 20261130 (new sample) | 0 of 100 | one minor: an unlikely reordering not accepted |

Limit of this check: it is the author checking their own work. Gemini is the independent
reviewer. Some unlisted word orders surely remain in typed answers.
