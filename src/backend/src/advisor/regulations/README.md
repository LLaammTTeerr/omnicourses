# Regulation clauses

Clause-level text of the regulations the F8 advisor answers from, so it can cite the document and the clause ([ADR 0003](../../../../../docs/analysis-and-design/adr/0003-language-model-scope.md)). This folder holds data only: retrieval and prompts live elsewhere.

| File | Written by | What it is |
| --- | --- | --- |
| `sources/<id>.pdftotext.txt` | `pdftotext -layout` | The PDF's text layer, unchanged, as it was when the JSON was extracted. The PDF itself stays out of git. |
| `sources/<id>.source.json` | a person | Title, issuer, date, source URL, the PDF's sha256 and page count, the text file's sha256, and notes. The server finds the documents by these files. |
| `sources/<id>.overrides.json` | a person, from the regulation text; no model drafts it (ADR 0010, UC-08 §8) | Every hand correction made at extraction, each with its page, the exact source lines, the replacement and the reason. |
| `<id>.json` | a person (first extracted by `extract-regulation`, now retired) | The document metadata plus `clauses`, in source order. The maintained source: the server loads it as it is. |

## Clauses

A clause is the finest unit the document numbers: Điều › khoản › điểm. Each one has

- `id`: `<id>/d7/k2/b` (`đ` is written `dd`; a number the source repeats gets `-2` on its second use);
- `label`: the citation as a student writes it, `Điều 7, khoản 2, điểm b`, or `Điều 8, khoản 3 (thứ hai)` for a repeat;
- `level`, `chapter`, `article` (number and title), `khoan`, `diem`, `pages`;
- `text`: the exact wording, marker included. Wrapped lines are joined into paragraphs (`\n` between them), tables are Markdown, and nothing else changes.

A khoản's clause holds only its own lead-in text; each of its điểm is a clause of its own. Text under a Điều before its first khoản is a clause with level `article`.

- 2026-11-26: In a list of điểm, `đ` comes after `d`. Some documents skip `đ` and go from `d` to `e`. The parser accepts both.

## Verification

`regulation-document.spec.ts` runs for every document in `sources/` and fails when ids repeat or do not match their labels, a label does not parse, a Điều is missing or out of order, a clause has no title, chapter or pages, its text has stray spaces, blank lines or private-use glyphs, or a page lies outside the PDF.

## The JSON is the maintained source (7 December 2026)

Project Lead decision of 7 December 2026: the offline PDF-to-JSON extractor (`regulation.ts`, `extract-regulation.ts`, `npm run regulations:extract`) and its spec are retired. `<id>.json` is now edited by hand, from the regulation text, and the readable `<id>.md` it generated is gone with it.

- What was lost: the check that the JSON is exactly what the extractor writes from `sources/<id>.pdftotext.txt` and the overrides, that every word of the text layer is in the clauses in order (except the residue the overrides declare), and that every khoản or điểm marker in the text opens a clause. CI no longer proves that the JSON matches the PDF's text.
- The extractor is in git history at `370a0d8d0f1c0c18ee85e9956f888958d6b2c01e`, the last commit that had it: `src/backend/src/advisor/regulations/regulation.ts`, `extract-regulation.ts` and `regulation.spec.ts`, with this README's steps for adding a document. Re-extracting a document, or adding a new one from its PDF, needs that tool restored first.
