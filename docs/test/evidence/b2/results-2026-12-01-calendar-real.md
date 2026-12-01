# B2 follow-up: results, 1 December 2026, `/admin/calendar` on real data (#326)

Tester: Thắng, with Claude Code driving Chrome. This finishes what item 3 of the B2 report's §6 left open on 28 November ([`results-2026-11-28-admin-screens.md`](results-2026-11-28-admin-screens.md)): the calendar's list, edit and delete dialogs on real data, and the 3 event kinds that were not drawn. No B2 case waits on it; it is B3 tidy-up ([#326](https://github.com/LLaammTTeerr/omnicourses/issues/326)). Working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7.

## Build and setup

| Item | Value |
| --- | --- |
| Server | Staging, https://stag-omnicourses.lamter.cc |
| Build | Staging `8915b4e` (#332). `git ls-remote origin refs/heads/staging` gave `8915b4e` before the run; its deploy is [run 46483172144](https://github.com/LLaammTTeerr/omnicourses/actions/runs/46483172144) (30 November, 18:20Z, success). No change to `/admin/calendar` since `f3479ac`: #272 and #273 are still open. |
| Browser | Google Chrome 158.0.8127.88 on Linux, headed, through playwright-core 1.64.1, `slowMo` 200 ms. Light theme. 1280 × 800 and 360 × 780, each in Vietnamese and in English. |
| Script | `a-adm-screens.mjs` with `ONLY=calendar-real` (the scenario added for this run; the default run of 28 November is unchanged and still writes nothing). Same three checks as on 28 November, same code. Output: `a-adm-calendar-real-output.txt`. Screenshots: `a-adm-scr-calendar-real-<state>-<width>-<language>.png` (20) and `a-adm-scr-calendar-real-list-360px-vi-focus-covered.png`. No token or password is printed. |
| Account | A1 `b2-a1` (program administrator of APCS). |
| Run | 06:32:45–06:34:58Z. |

## Test data

Seven synthetic events on APCS's calendar, one of each kind, every title starting "ZZ #326", saved through the API as A1 (7 × **201**): `term_start` (long Vietnamese and English titles), `term_end`, `registration` (English title, a long source link, long notes), `add_drop`, `exam_period`, `holiday` (no term), `other` (a 76-character title with no space). Academic year 2026, dates 11 January to 5 July 2027.

**No notification was made.** A school date notifies only 7 days before it starts and on the day it starts (ADR 0018, rules 1–2 and decision 2); none of these dates is 1 or 8 December 2026, and every one was deleted the same day. `add_drop` and `other` never notify (decision 14).

## What ran

At each width and language:

1. The list with the 7 events (checks 1 and 2; Tab walk in Vietnamese).
2. The edit dialog of the `term_start` event and of the `registration` event (the one with every field filled), then **Cancel** (Tab walk on `registration`, in Vietnamese).
3. The delete dialog of the same two events, then **Cancel** (Tab walk on `registration`, in Vietnamese).
4. Check that opening and cancelling the dialogs sent no write.

Then, once, at 1280 px in Vietnamese: the notes of the `registration` event edited in its dialog and saved (**PATCH 200**, the list shows the new notes), and all 7 events deleted one by one through the delete dialog (**7 × DELETE 204**). The calendar was read again: **0 synthetic events left**.

Check 3 (error messages in the page's language) has no new state here: the list and the two dialogs show no error. The refused saves were checked on 28 November and nothing in them depends on the list's data.

## Summary

| Result | Checks |
| --- | --- |
| Passed | 142 of 154. Every kind is drawn and every row is there (4 of 4); no sideways scroll (20 of 20), nothing past an edge (20 of 20), no cut-off text (20 of 20), `<html lang>` right (20 of 20); Tab reaches every control of the list (20 controls), the edit dialog (11) and the delete dialog (2), with a focus ring, focus kept in each dialog; the edit is saved and the 7 deletions succeed; no write while a dialog is only opened; no uncaught script error |
| Failed | **#272 at 360 px**, 10 checks (the list and the 4 dialog states behind it, in both languages): the kind chip overlaps the term column. **#273 at 360 px**, 1 check: Tab puts focus on a row's **Sửa** and **Xóa** behind the phone tab bar |
| Judged not a defect | 1 check, as on 28 November: at 1280 px, Tab moves from the `registration` event's source link to its **Edit** button, higher in the same table row |

## Results

| State | Check | Result | What happened |
| --- | --- | --- | --- |
| List, 1280 px | Nothing overflows or overlaps | passed | 7 rows by start date; the long titles, notes and source link wrap in their column; the title with no space breaks inside the column. Every kind's chip fits on one line. Both languages. |
| List, 360 px | Nothing overflows or overlaps | **failed (#272)** | One card per row. **4 of the 7 chips overlap the term column in Vietnamese**: "Đăng ký học phần" (25 × 16 px), "Điều chỉnh đăng ký" (31 × 16 px), "Kết thúc học kỳ" (10 × 16 px) and "Bắt đầu học kỳ" (6 × 16 px), each over "HK2 · 2026–2027". "Nghỉ", "Thi" and "Mốc khác" fit. **In English only "Course registration"** overlaps (35 × 16 px, over "Term 2 · 2026–2027"); the other six fit. `a-adm-scr-calendar-real-list-360-vi.png`, `…-360-en.png`. The 28 November synthetic list saw the first of these; the three kinds it did not draw (`term_start`, `term_end`, `add_drop`) all overlap in Vietnamese. |
| Edit and delete dialogs, both widths | Nothing overflows or overlaps | passed in the dialog | The dialog itself has no overflow at either width; the 4 failed 360 px checks of each dialog state are the same chips of the list behind it (the probe measures the whole page). |
| List | Tab reaches every control, in order | **failed at 360 px (#273)**; 1280 px as on 28 Nov | Section tabs, program, **Thêm mốc lịch**, then for each event its source link (if any), **Sửa**, **Xóa**: all 20 reached, in document order, with a focus ring. At 360 px the browser scrolls the `exam_period` card's **Sửa** and **Xóa** to the bottom edge, behind the fixed phone tab bar (`a-adm-scr-calendar-real-list-360px-vi-focus-covered.png`). This is #273, seen on `/admin/import` on 28 November, now on `/admin/calendar` too. |
| Edit dialog (`registration`) | Tab reaches every control, in order | passed | Title, English title, kind, term, year, the two dates (4 presses each), source link, notes, **Hủy**, **Lưu**; focus stays in the dialog. Both widths. The fields show the saved values. |
| Delete dialog | Tab reaches every control, in order | passed | **Hủy** (focused first), **Xóa**; focus stays in the dialog. Both widths. |
| Edit, saved | the change is kept | passed | **PATCH 200**; the list shows "ZZ #326 ghi chú đã sửa". |
| Delete, confirmed | each event is deleted | passed | 7 × **DELETE 204**, each row gone from the list; the API lists none of the 7 ids afterwards. |

## Defects

No new defect. Two open ones, seen on more of the screen:

1. [#272](https://github.com/LLaammTTeerr/omnicourses/issues/272): at 360 px the chips of 4 kinds overlap in Vietnamese (`registration`, `add_drop`, `term_end`, `term_start`) and 1 in English (`registration`).
2. [#273](https://github.com/LLaammTTeerr/omnicourses/issues/273): `/admin/calendar` at 360 px is a second page where Tab leaves a focused control behind the tab bar.

## Not run

The A11Y-01 axe checks (b–h) on this state; the dark theme; A2's calendar. This run is the three checks of 28 November only, as #326 asks.

## Test data left

None. The 7 events (`c4341575-…`, `2bd61100-…`, `56da5726-…`, `d5a9162f-…`, `45a1dcec-…`, `ef4c27de-…`, `780b799c-…`, full ids in the output) were deleted through the screen at 06:34Z, and no notification was made. A1 signed in once (the session stays in its list).
