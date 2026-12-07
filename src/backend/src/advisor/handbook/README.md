# Student handbook passages

The student handbook (Sổ tay sinh viên) as passages the F8 advisor retrieves and cites next to the regulation clauses in `../regulations` ([ADR 0016](../../../../../docs/analysis-and-design/adr/0016-advisor-harness.md)). This folder holds data and the checks on it only.

| File | Written by | What it is |
| --- | --- | --- |
| `sources/<id>.source.json` | a person | Title, issuer, the PDF's and the text layer's sha256, the sections with their PDF pages, hand overrides, excluded pages and notes. The server finds the handbooks by these files. |
| `<id>.json` | a person (first extracted by `handbook:extract`, now retired) | The source file plus `passages` and the redaction counts. The maintained source: the server loads it as it is. |

Neither the PDF nor its text layer is committed: the repository is public and the handbook prints staff names, phone numbers and e-mail addresses.

## Passages

- An excerpted regulation (`kind: regulation`) gives one passage per khoản, and one for an article's text before its first khoản: `<id>/hoc-bong/d2/k2`, labelled `Quy định xét cấp học bổng khuyến khích học tập, Điều 2, khoản 2`. Each excerpt keeps its own Điều numbering, which is not QĐ 1175's.
- A prose section (offices, faculties, the calendar) gives one passage per printed upper-case heading: `<id>/ke-hoach-nam-hoc/p4`, labelled with the section, the faculty or programme it sits under, and the heading.
- A passage over 1,500 characters is split at paragraph breaks into `/p1`, `/p2`…
- `pages` are the printed page numbers (PDF page minus `printedPageOffset`).

## Redaction

At extraction every line passed `redactionRule` (`handbook-redaction.ts`) before it became text. A line with an e-mail address, a phone number or extension, an academic title before a name, Ông/Bà before a name, or a common surname followed by two or three capitalised words was dropped. In prose sections a contact block (from "Thông tin chung", "Ban Chủ nhiệm", "Liên hệ"…) was dropped line by line until the first line that was not a role, a label, a name, an address or a web address; only public web addresses survived, for referrals. The JSON keeps the counts per rule, never the lines. `handbook-document.spec.ts` re-runs `redactionRule` on every committed line, so a leak, also one typed by hand, fails CI.

## The JSON is the maintained source (7 December 2026)

Project Lead decision of 7 December 2026: the offline extractor (`handbook.ts`, `extract-handbook.ts`, `npm run handbook:extract`) is retired. `<id>.json` is now edited by hand, and the readable `<id>.md` it generated is gone with it. The checks on the committed JSON stay: ids, labels, sections, pages, excluded ranges, web addresses and the redaction rules.

- What was lost: the check that the JSON is exactly what the extractor writes from the text layer (`HANDBOOK_TEXT_DIR`), and the extractor's own tests. Nothing proves any more that the JSON matches the PDF's text.
- The extractor is in git history at `370a0d8d0f1c0c18ee85e9956f888958d6b2c01e`, the last commit that had it: `src/backend/src/advisor/handbook/handbook.ts`, `extract-handbook.ts` and `handbook.spec.ts`, with this README's regeneration steps. A new handbook year, or re-extracting this one, needs that tool restored first.
