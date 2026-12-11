# Vision spike

This is a throwaway experiment, not product code. Work only inside `spikes/vision/`.

Build a small Node script (TypeScript via tsx is fine) that tests whether a vision model can find rendering defects in screenshots of an app translated into Hindi, Tamil and Bengali. Use `sharp` for image work and the official Anthropic SDK.

## Keys and inputs

- Read the API key from the `MATRA_ANTHROPIC_KEY` environment variable and pass it to the SDK explicitly. Read the model ID from `MATRA_MODEL`. Never write either to a file, log them, or commit them. If either is missing, stop and tell me.
- Screenshots are in `spikes/vision/screens/`, named `screen__lang.png` (for example `pay_bill__hi.png`). Files ending in `__en.png` are English originals; skip them.
- Strings and the answer key are in `data/strings.json` and `data/answer_key.json` at the repo root.

## For every non-English screenshot

1. **Grid overlay.** Resize to at most 1600 px wide. Draw a thin, semi-transparent grid of 8 columns by 16 rows over the image and label each cell in its top-left corner (A1 to H16: letters for columns, numbers for rows) in small text with a contrasting halo, so it is readable on any background.
2. **Expected strings.** From `strings.json`, collect every string whose `screen` matches this file's screen, in English and in the file's language.
3. **Two independent passes.** Call the model twice with the gridded image and the expected strings, using the two prompts below. Ask for JSON only, matching this schema:
   ```json
   {"issues": [{"type": "clipped_marks | missing_glyphs | truncation | overlap | untranslated | wrong_script | broken_conjunct | other", "cells": ["C14", "D14"], "text_seen": "...", "string_key": "pay.cta or null", "confidence": 0.0, "explanation": "one sentence in English"}]}
   ```
4. **Agreement.** An issue is CONFIRMED when both passes report the same type with at least one overlapping cell. Found in one pass only with confidence of at least 0.5: NEEDS_HUMAN_LOOK. Everything else: WITHHELD.
5. **Evidence crops.** For each confirmed or needs-human-look issue, crop the union of its cells plus 24 px padding from the original, un-gridded image, and save it to `out/{file}__{type}.png`.
6. **Measure.** Record input tokens, output tokens and latency for every call.

## Scoring

Score against `answer_key.json`, counting only bugs with `caught_by: vision` (rule-based bugs are tested separately):

- Recall: which planted vision bugs were found, and in which tier
- False positives: issues reported on any pair listed in `clean_pairs`
- Average tokens and latency per call, and estimated cost per screen (two calls) at the model's published price

Print a table per file and a summary. Write everything to `spikes/vision/RESULTS.md`, including 3 example evidence crops referenced by path, then commit the script, package files and RESULTS.md (not `out/`) and push.

## Prompt for pass 1

You are a localisation QA inspector specialising in Indic scripts. The image is a screenshot of a mobile app screen translated into {language}. A labelled grid has been drawn over it. The strings expected on this screen are listed below in English and {language}. Find rendering and translation-presence defects only: vowel marks or other parts of letters cut off by their container, empty boxes in place of characters, text cut off with an ellipsis or by its container, text overlapping other elements, text left in English, words in the wrong script, conjuncts that render as separate letters with a visible halant. Do not judge translation quality or tone. Report only what you can see. For each defect, give the grid cells that contain it. If you are unsure, report it with lower confidence rather than leaving it out. Return JSON only.

## Prompt for pass 2

Act as a careful reviewer checking whether every piece of {language} text on this app screen displays correctly. Use the grid labels to say where each problem is. Look closely at the tops and bottoms of every line of text, at buttons and fixed-size containers, and at any characters that look like empty rectangles. Compare what you see with the expected strings below. Ignore wording, tone and translation accuracy. Return only JSON in the given schema, with an honest confidence for each issue.
