# @omnicourse/backend

## 0.15.0

### Minor Changes

- [#862](https://github.com/LLaammTTeerr/omnicourses/pull/862) [`922ce7d`](https://github.com/LLaammTTeerr/omnicourses/commit/922ce7d89288345b1472cf45eb2cc6a675ff4028) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A student can save the component scores of a course they took (midterm, final, lab and so on), each with a weight. They are the student's own notes: no grade, average or degree check uses them.

- [#862](https://github.com/LLaammTTeerr/omnicourses/pull/862) [`922ce7d`](https://github.com/LLaammTTeerr/omnicourses/commit/922ce7d89288345b1472cf45eb2cc6a675ff4028) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Publish nine guides, with those nobody has checked yet marked as possibly out of date.

- [#815](https://github.com/LLaammTTeerr/omnicourses/pull/815) [`2178e0a`](https://github.com/LLaammTTeerr/omnicourses/commit/2178e0a2dbbd2f9a293f3ca2fc621db4d8292dde) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - On Grades, students can try a grade for each course in progress and see what it does to the term average, the accumulated average and the classification. The rule engine works out every number, and nothing is saved.

### Patch Changes

- [#858](https://github.com/LLaammTTeerr/omnicourses/pull/858) [`6cbecc8`](https://github.com/LLaammTTeerr/omnicourses/commit/6cbecc8cdaecac0eb6f90efbadc58d6018d584c7) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor answers a study question that names no person, such as "cần học bao nhiêu tín mới tốt nghiệp được". It refused them as outside its scope unless the student wrote "mình", "em" or "tôi".

- [#829](https://github.com/LLaammTTeerr/omnicourses/pull/829) [`264f494`](https://github.com/LLaammTTeerr/omnicourses/commit/264f494a50c370be12c95f632c9f85bf8a410c20) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor asks every student for consent again, because the consent card now names everything the AI provider receives.

- [#854](https://github.com/LLaammTTeerr/omnicourses/pull/854) [`36b3111`](https://github.com/LLaammTTeerr/omnicourses/commit/36b31113b784038c76e0b06cbfe12daf9a041640) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Pages open sooner after a reload or a sign-in. The app shows the page from the session it saved and confirms the session with the server afterwards, the sign-in answer brings the onboarding answers, the dashboard asks for the last plan together with the plan list, and the sign-in form loads the next page while the student types.

- [#829](https://github.com/LLaammTTeerr/omnicourses/pull/829) [`264f494`](https://github.com/LLaammTTeerr/omnicourses/commit/264f494a50c370be12c95f632c9f85bf8a410c20) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The privacy notice and the advisor's consent card name everything OmniCourse stores about you and everything the AI provider receives. The notice also says that nightly backups run and how long they last, and names Cloudflare.

## 0.14.1

### Patch Changes

- [#842](https://github.com/LLaammTTeerr/omnicourses/pull/842) [`d5beeb0`](https://github.com/LLaammTTeerr/omnicourses/commit/d5beeb0d95b0eeec47d86a4966d775e300f5cf90) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Grades says so when a course has several attempts in one term and the worse result counts, as the degree audit does

- [#848](https://github.com/LLaammTTeerr/omnicourses/pull/848) [`48d7266`](https://github.com/LLaammTTeerr/omnicourses/commit/48d7266605fb0f0a14cb5123dd14bb3c8a107506) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Show when sessions were last used and let students sign out their other devices in one step.

## 0.14.0

### Minor Changes

- [#833](https://github.com/LLaammTTeerr/omnicourses/pull/833) [`9d929fa`](https://github.com/LLaammTTeerr/omnicourses/commit/9d929fad5b9ac1b84f3466b25bef533c5b61fafd) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Let the advisor name the courses, options or credits that each unmet graduation condition still needs, as the rule engine reports them, one condition an item.

- [#839](https://github.com/LLaammTTeerr/omnicourses/pull/839) [`dfa4171`](https://github.com/LLaammTTeerr/omnicourses/commit/dfa4171bbd13b39c636677ceca46c93850f32d93) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Asked which courses to take next, the advisor now answers with the courses the student's saved plans hold for their next term, or says that no plan is saved yet

- [#790](https://github.com/LLaammTTeerr/omnicourses/pull/790) [`433e205`](https://github.com/LLaammTTeerr/omnicourses/commit/433e205bda66d0d3492b226b4973c7eef75f01fd) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - A plan open on two devices is no longer overwritten silently: a save made from an older copy is refused, and the planner shows the newer plan and says the unsaved change was not kept.

### Patch Changes

- [#827](https://github.com/LLaammTTeerr/omnicourses/pull/827) [`5d0e2b5`](https://github.com/LLaammTTeerr/omnicourses/commit/5d0e2b5111745ac48175c249f126d3b5d3e98b6d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A line break inside an imported course name now becomes one space, instead of being glued away the next time the course is edited.

- [#827](https://github.com/LLaammTTeerr/omnicourses/pull/827) [`5d0e2b5`](https://github.com/LLaammTTeerr/omnicourses/commit/5d0e2b5111745ac48175c249f126d3b5d3e98b6d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Vietnamese typed or imported in decomposed form (as some macOS tools write it) is now read as the same text, so an imported group name finds its group.

- [#827](https://github.com/LLaammTTeerr/omnicourses/pull/827) [`5d0e2b5`](https://github.com/LLaammTTeerr/omnicourses/commit/5d0e2b5111745ac48175c249f126d3b5d3e98b6d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - When another administrator changed a course's prerequisites, offering terms or registration rule, or a group's options, while you were editing it, saving now says so and shows what is saved, instead of silently replacing their change.

- [#837](https://github.com/LLaammTTeerr/omnicourses/pull/837) [`34a0a05`](https://github.com/LLaammTTeerr/omnicourses/commit/34a0a05c8c821b945fa382476a0d9da1be65d26b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Show the AI explanation of an advisor answer far more often: its instructions now name the words that the check refuses and the plain words that pass.

- [#811](https://github.com/LLaammTTeerr/omnicourses/pull/811) [`e052e94`](https://github.com/LLaammTTeerr/omnicourses/commit/e052e94675e2fc1aeeba29a8e25226fe5dc7cdc6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor no longer writes "compulsory" or "elective" twice after a requirement group name.

- [#811](https://github.com/LLaammTTeerr/omnicourses/pull/811) [`e052e94`](https://github.com/LLaammTTeerr/omnicourses/commit/e052e94675e2fc1aeeba29a8e25226fe5dc7cdc6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - On a transcript of more than 60 rows, the advisor can now show the newest ones.

- [#811](https://github.com/LLaammTTeerr/omnicourses/pull/811) [`e052e94`](https://github.com/LLaammTTeerr/omnicourses/commit/e052e94675e2fc1aeeba29a8e25226fe5dc7cdc6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor also removes a password written after "passwords are", and one with a digit written after "password's".

- [#754](https://github.com/LLaammTTeerr/omnicourses/pull/754) [`414759a`](https://github.com/LLaammTTeerr/omnicourses/commit/414759aba1f2af522910c8f6d04e95b1573150b5) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor counts each plan the way the planner does (violations, worth a look, not recorded yet), lists at most five plans, refers to plans by id so the screen shows their names without the name ever going back to the model, answers a credits question with the engine's credit range for next term, and shows the AI badge only beside an AI explanation.

- [#811](https://github.com/LLaammTTeerr/omnicourses/pull/811) [`e052e94`](https://github.com/LLaammTTeerr/omnicourses/commit/e052e94675e2fc1aeeba29a8e25226fe5dc7cdc6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor no longer states one plan's term or credits for another plan in a Vietnamese answer.

- [#838](https://github.com/LLaammTTeerr/omnicourses/pull/838) [`1397fad`](https://github.com/LLaammTTeerr/omnicourses/commit/1397fad4938c686a2a8954e8ae2d97f7c82c3e49) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - When a student closes the advisor's tab before the answer is ready, the request to the AI provider ends at once instead of running on and costing credit

- [#838](https://github.com/LLaammTTeerr/omnicourses/pull/838) [`1397fad`](https://github.com/LLaammTTeerr/omnicourses/commit/1397fad4938c686a2a8954e8ae2d97f7c82c3e49) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - When the AI sends an answer that cannot be read, the advisor asks it once more instead of telling the student that it could not check the answer. A spend limit reached at Anthropic is now named in the log and in the error

- [#756](https://github.com/LLaammTTeerr/omnicourses/pull/756) [`1d2e5e7`](https://github.com/LLaammTTeerr/omnicourses/commit/1d2e5e7fabdeb8d16ed2df08e95fbf470b5b2976) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Show the APCS 2024 and 2025 requirement groups under the block names of the 2026 program (Khoa học máy tính, Toán học, Vật lý, …), with English names and notes in the English UI, and give the course-results page its own name in the guides' portal list.

- [#783](https://github.com/LLaammTTeerr/omnicourses/pull/783) [`d70ba85`](https://github.com/LLaammTTeerr/omnicourses/commit/d70ba85966f1b7e0b82158d9c5fbaff7164b8b42) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The degree audit classifies from the average it shows, rounded to two decimals: 7.995 shows as 8.00 and is now Giỏi, not Khá.

- [#758](https://github.com/LLaammTTeerr/omnicourses/pull/758) [`f2a1e9c`](https://github.com/LLaammTTeerr/omnicourses/commit/f2a1e9c25be8c6d8e7483a850445a3c1b32c93b4) Thanks [@rakun68](https://github.com/rakun68)! - Explain which graduation course options a plan still needs when a slot holds the credits.

- [#844](https://github.com/LLaammTTeerr/omnicourses/pull/844) [`5144b41`](https://github.com/LLaammTTeerr/omnicourses/commit/5144b412c98626bcc89bf1bd41489fee313050e1) Thanks [@VoNguyenMinhTriet](https://github.com/VoNguyenMinhTriet)! - Plan issues name the curriculum or the academic office as their source instead of an internal document number.
  As of now the source names are only in Vietnamese.

- [#746](https://github.com/LLaammTTeerr/omnicourses/pull/746) [`ec8dd6f`](https://github.com/LLaammTTeerr/omnicourses/commit/ec8dd6f304927e174e3e4af6001b217d5c96842f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The plan generator shows a main term it leaves empty, such as year 4 term 1 of the default APCS 2024 and 2025 plans, with its 0 credits and the rule engine's minimum-load flag, instead of skipping it silently ([#739](https://github.com/LLaammTTeerr/omnicourses/issues/739)).

- [#789](https://github.com/LLaammTTeerr/omnicourses/pull/789) [`9bc98fb`](https://github.com/LLaammTTeerr/omnicourses/commit/9bc98fb75ce847ad1165d314fb47990521c47e50) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor handbook passages link to the student affairs page at its working address.

- [#843](https://github.com/LLaammTTeerr/omnicourses/pull/843) [`ad4a235`](https://github.com/LLaammTTeerr/omnicourses/commit/ad4a235c058688d99f41b8c6a291e8d6cabb1d68) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A password with Vietnamese letters signs in from every keyboard, whichever Unicode form the keyboard sends

- [#787](https://github.com/LLaammTTeerr/omnicourses/pull/787) [`392f4f3`](https://github.com/LLaammTTeerr/omnicourses/commit/392f4f31f3ccc576b6940a3a4b68462ecd5563a3) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor no longer sends a password whose only symbol is a "!" or "?" at its end near a login word, or a student ID, citizen ID or phone number typed right after a comma, full stop, slash or dash.

- [#753](https://github.com/LLaammTTeerr/omnicourses/pull/753) [`459c8df`](https://github.com/LLaammTTeerr/omnicourses/commit/459c8df535a9542c4f880430c8ffb10d4afafe81) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor's redaction now removes the whole of a verification code typed in groups. "OTP 482 913" reached the model as typed, and "OTP là 482 913" as "OTP là [verification code removed] 913". A code of 4 to 8 digits after "OTP", "mã xác thực" or "verification code" is now removed whole, typed in one run or in groups joined by a space, dash, dot or slash.

- [#787](https://github.com/LLaammTTeerr/omnicourses/pull/787) [`392f4f3`](https://github.com/LLaammTTeerr/omnicourses/commit/392f4f31f3ccc576b6940a3a4b68462ecd5563a3) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor no longer sends a password without a symbol typed after "mật khẩu" or near a login word, a bare run of 11 digits or more, or a student or citizen ID that a cohort code, extra spaces or a decimal comma used to hide.

- [#801](https://github.com/LLaammTTeerr/omnicourses/pull/801) [`54e1995`](https://github.com/LLaammTTeerr/omnicourses/commit/54e19954c39758e0949ed5ddd8a1bd1c855fad13) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Answer 400, not 500, to four kinds of broken request: a list where one object belongs, a body nested thousands of levels deep, half of an emoji in the email address, and a date that is not a text.

- [#819](https://github.com/LLaammTTeerr/omnicourses/pull/819) [`787196a`](https://github.com/LLaammTTeerr/omnicourses/commit/787196a103abfac9aa1e06acc77921440930a6a9) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Saving the transcript no longer erases rows saved in another tab or on another device. The save is refused, the screen keeps your edits and counts them against the newest saved rows, and you choose: save again to replace those rows, or cancel your changes to see them.

- [#785](https://github.com/LLaammTTeerr/omnicourses/pull/785) [`a75a87b`](https://github.com/LLaammTTeerr/omnicourses/commit/a75a87b86dcddd7591dd760a968da20f36f3da0e) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - A course entered twice in one term with equally good results now counts the entry with fewer credits, so saving the transcript again no longer changes the degree audit or a plan's load.

- [#793](https://github.com/LLaammTTeerr/omnicourses/pull/793) [`81461e9`](https://github.com/LLaammTTeerr/omnicourses/commit/81461e9140e1cc6203f49464d927628b029dca4f) Thanks [@rakun68](https://github.com/rakun68)! - Search published guide text and portal names in the displayed language, with or without Vietnamese diacritics.

- [#786](https://github.com/LLaammTTeerr/omnicourses/pull/786) [`d3b59bc`](https://github.com/LLaammTTeerr/omnicourses/commit/d3b59bc887c23a0ad4b0ef35c75b7dafa6cc7044) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - A deploy no longer brings back a requirement group an administrator renamed, or rules, options and links an administrator deleted: the seed loads a cohort once and then leaves it alone.

- [#786](https://github.com/LLaammTTeerr/omnicourses/pull/786) [`d3b59bc`](https://github.com/LLaammTTeerr/omnicourses/commit/d3b59bc887c23a0ad4b0ef35c75b7dafa6cc7044) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - A catalog maintainer can correct the name or credits of a seeded course without stopping the next deploy: the seed keeps the edited value and prints a warning.

- [#788](https://github.com/LLaammTTeerr/omnicourses/pull/788) [`f5707eb`](https://github.com/LLaammTTeerr/omnicourses/commit/f5707eb8094854b6006225859fe89f6ffd93daa9) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The plan generator says so when the credits per term a student asks for leave a term under the minimum load, with the term and its credits.

## 0.13.0

### Minor Changes

- [#494](https://github.com/LLaammTTeerr/omnicourses/pull/494) [`581e498`](https://github.com/LLaammTTeerr/omnicourses/commit/581e49822e51f6525d378058513e3b18590d12cf) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor can link a published OmniCourse guide when a student asks how to do a school task. The model finds guides with a read-only `find_guide` tool and picks one by id; the server shows the guide's own title and the screen links its page, so no link text comes from the model. When no checked guide covers the task yet, the answer says so.

- [#501](https://github.com/LLaammTTeerr/omnicourses/pull/501) [`ff3f019`](https://github.com/LLaammTTeerr/omnicourses/commit/ff3f01924d0086b8e81acc1b9509b3f12cca456a) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Each CSV import row error carries a stable `rule` and its `values` beside the English `message`, and the import screen words every row error in the page's language. A column that breaks two rules is now two row errors, one sentence each.

### Patch Changes

- [#616](https://github.com/LLaammTTeerr/omnicourses/pull/616) [`3077ee9`](https://github.com/LLaammTTeerr/omnicourses/commit/3077ee945fcbdb8a02d648767948006753477f96) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - An admin read or write whose route names no permission is now refused with 403, where it was allowed. No route does this today, so the check fails closed instead of open.

- [#563](https://github.com/LLaammTTeerr/omnicourses/pull/563) [`605acef`](https://github.com/LLaammTTeerr/omnicourses/commit/605acef5f01713057b23915320d7a6aa8a3c158b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor answers at most 5 questions in 15 seconds from one student, so a few accounts can no longer keep the API busy with costly questions that never reach the model.

- [#519](https://github.com/LLaammTTeerr/omnicourses/pull/519) [`fc88c03`](https://github.com/LLaammTTeerr/omnicourses/commit/fc88c036206f298319d2b86eab5d7356ec393a56) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor sends the model a summary of your degree audit instead of the whole audit: a course name you typed on your transcript no longer reaches the model, and a question near graduation that reads both your record and your plans is answered instead of falling back to "could not check".

- [#504](https://github.com/LLaammTTeerr/omnicourses/pull/504) [`64d4b80`](https://github.com/LLaammTTeerr/omnicourses/commit/64d4b80cb742635802bf5cff4fbe5c27c2b1a787) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - After consent, the advisor treats a course on the student's own transcript as a course question even when the catalogue does not hold it, so "Did I pass XYZ123?" is answered instead of refused as off topic.

- [#500](https://github.com/LLaammTTeerr/omnicourses/pull/500) [`424dcea`](https://github.com/LLaammTTeerr/omnicourses/commit/424dcea1b789a6ef76776f9159451564111da5b5) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A guide the advisor links shows the Guides page's "May be out of date" chip when its last check on the portal is more than six months old, and the "no checked guide yet" notice no longer appears beside an off-topic, cannot-act or no-disclosure refusal.

- [#497](https://github.com/LLaammTTeerr/omnicourses/pull/497) [`a27e0bf`](https://github.com/LLaammTTeerr/omnicourses/commit/a27e0bfcc9f92159fad6270013c2f8b8671da0aa) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - An advisor answer about the student's record shows the facts that answer the question first. The degree audit's verdict and the plan check still come with it, but as one short line each, with a count and a pointer to the screen, instead of every condition and every plan issue.

- [#546](https://github.com/LLaammTTeerr/omnicourses/pull/546) [`9ebae7e`](https://github.com/LLaammTTeerr/omnicourses/commit/9ebae7e54a5754d28a1438de4147a3fee6cffaaf) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - An advisor chat request can no longer stall the server while its personal data is being removed. The advisor chat also removes a home address typed right after "Địa chỉ:" with no space, or after a few words and "là", "is" or ":" ("Địa chỉ thường trú: …", "My address in Vietnam is …"), before the question reaches the model. A credit, course or GPA figure in a clause after a comma ("Em muốn đổi địa chỉ, môn CS162 là 4 tín chỉ đúng không?") reaches the model as typed, and a ward or district written "P.4" or "Q5" is removed with the rest of the address.

- [#545](https://github.com/LLaammTTeerr/omnicourses/pull/545) [`fe525e9`](https://github.com/LLaammTTeerr/omnicourses/commit/fe525e98127941de09507d92cbca0afffc5febaa) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor withholds an explanation that writes a number as a Roman numeral in the thousands, such as MCMXC, as it already did for smaller Roman numerals.

- [#629](https://github.com/LLaammTTeerr/omnicourses/pull/629) [`b60f103`](https://github.com/LLaammTTeerr/omnicourses/commit/b60f103f15456ee0b2a241bd8c1b5276b38886c0) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor reads a synonym written with a hyphen or an apostrophe, such as "re-mark", "re-grade" or "someone else's", like its other spellings. A question about a re-mark now finds the re-marking clause instead of a grading clause or nothing.

- [#650](https://github.com/LLaammTTeerr/omnicourses/pull/650) [`4365427`](https://github.com/LLaammTTeerr/omnicourses/commit/43654270c27b33ec6ec23d9019d593056b4edf0c) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor's record tools tell the model they return a summary of your degree audit, and send only the first 20 plan issues, the ones it can cite, with a count of the rest. A student with many plans full of issues now gets an answer instead of the "could not check" fallback.

- [#545](https://github.com/LLaammTTeerr/omnicourses/pull/545) [`fe525e9`](https://github.com/LLaammTTeerr/omnicourses/commit/fe525e98127941de09507d92cbca0afffc5febaa) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor reads a long model reply that opens a code fence and never closes it in linear time, where it took over a second for 32,000 characters.

- [#693](https://github.com/LLaammTTeerr/omnicourses/pull/693) [`35a9343`](https://github.com/LLaammTTeerr/omnicourses/commit/35a9343e098dbbf08a1d008b7bc06ebb2c77e882) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A student who asks the advisor more than 5 questions in 15 seconds now sees how many seconds to wait, read from the server's `Retry-After`, instead of "The answer could not be completed". The API lets the allowed origin read `Retry-After`, so a screen served from another origin can read it too.

- [#503](https://github.com/LLaammTTeerr/omnicourses/pull/503) [`3ee78d7`](https://github.com/LLaammTTeerr/omnicourses/commit/3ee78d7574be5f92eb65fb3e95b83c374b2e7b7f) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A term below the credit minimum now warns that registering below the minimum needs written approval from the school, in the engine, the planner and the advisor, instead of saying a petition allows it. A load above the maximum keeps the petition note.

- [#528](https://github.com/LLaammTTeerr/omnicourses/pull/528) [`1cf56b2`](https://github.com/LLaammTTeerr/omnicourses/commit/1cf56b290e00f18fdcd577616de43db329c32b6b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Security update of two server libraries: body-parser 2.4.0 (GHSA-27r3-jxmh-p828) and ws 8.23.2 (GHSA-37g9-w4hg-h9qr).

- [#517](https://github.com/LLaammTTeerr/omnicourses/pull/517) [`23bedb4`](https://github.com/LLaammTTeerr/omnicourses/commit/23bedb4d01de228f0a1c14b9c12632b85f1cd4cb) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Deleting a catalog course or a requirement group no longer slips past a plan that is being saved or created with it at the same moment: the delete waits for the save and answers that the item is still in use. A saved plan never names a course the catalog no longer has, and a save naming a group no longer fails with a server error.

- [#567](https://github.com/LLaammTTeerr/omnicourses/pull/567) [`804c430`](https://github.com/LLaammTTeerr/omnicourses/commit/804c4309c88e86849dcad622b13371e427fc4aee) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API contract now matches what the server sends. An error's `message` is a string or a list of strings; it said object. Sign-in, sign-up and account deletion document their 400. The prerequisites route documents both of its 400 bodies. `user-agent` is optional. Every path parameter the server parses as a UUID is documented as one.

- [#610](https://github.com/LLaammTTeerr/omnicourses/pull/610) [`5e167dd`](https://github.com/LLaammTTeerr/omnicourses/commit/5e167dd954176028edc830f31889065bdfdf2f02) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A CSV import with more than 2,000 records, empty ones included, is refused with 413 at once, instead of holding the server for up to half a minute.

- [#524](https://github.com/LLaammTTeerr/omnicourses/pull/524) [`deea27f`](https://github.com/LLaammTTeerr/omnicourses/commit/deea27ff961ecbd11dd9b858b358b2c805c5667b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The drag preview in the planner has its own limit of 30 a minute per student, so one account cannot keep the server busy with oversized previews. Saving a plan keeps its own limit.

- [#665](https://github.com/LLaammTTeerr/omnicourses/pull/665) [`24ea541`](https://github.com/LLaammTTeerr/omnicourses/commit/24ea54146b6ed3f5111f93916243b8b04ce0dafc) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A past term no longer shows capstone 1 as in progress when its grade came in a later term: once capstone 2 passes, capstone 1 counts from the term it passed, and in no term before it (ADR 0022).

- [#520](https://github.com/LLaammTTeerr/omnicourses/pull/520) [`389f216`](https://github.com/LLaammTTeerr/omnicourses/commit/389f216ef468d16bbc1e5990633cffccf0e8d8c1) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - English course codes, chips and calendar events, and the dashboard's count of plan problems, are now dark enough to read against their background in the light theme (and the count in the dark theme too).

- [#516](https://github.com/LLaammTTeerr/omnicourses/pull/516) [`4c27460`](https://github.com/LLaammTTeerr/omnicourses/commit/4c274606df4f9cac8b0ca6b490bf329fb3cc252b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Following a link inside OmniCourse now moves keyboard focus to the top of the new page's main content, so the next Tab starts there and a screen reader reads the new page instead of staying on the old link.

- [#597](https://github.com/LLaammTTeerr/omnicourses/pull/597) [`d17eede`](https://github.com/LLaammTTeerr/omnicourses/commit/d17eede4ebac1bceb0daaf3bf96901ffad9182e2) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A guide address that starts with https:// but is not a valid address, such as one with a port above 65535, is now refused with the name of its field. The file check used to accept it, and a portal address that did not parse stopped the guide check with a bare TypeError instead of naming the file.

- [#537](https://github.com/LLaammTTeerr/omnicourses/pull/537) [`a06a102`](https://github.com/LLaammTTeerr/omnicourses/commit/a06a1020c040d9a3b46f8c76c44271d3ce045439) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The import routes look up a session for their larger body limit only when the body may be over 100 KiB, so a flood of small requests with made-up tokens no longer costs a database lookup each after the per-address limit answers 429.

- [#513](https://github.com/LLaammTTeerr/omnicourses/pull/513) [`91f9c9e`](https://github.com/LLaammTTeerr/omnicourses/commit/91f9c9e27a6e77699b9c3a1515f207494e96b774) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan check counts the courses in progress of the current term in that term's load, so the row, the check and the audit give the same number.

- [#647](https://github.com/LLaammTTeerr/omnicourses/pull/647) [`51cb681`](https://github.com/LLaammTTeerr/omnicourses/commit/51cb681d340c0a822101be8c2a31924fc91d0923) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API's JSON parser now takes its 100 KiB limit from the constant the CSV import gate compares a body with, so the two can't drift apart. No limit changes.

- [#570](https://github.com/LLaammTTeerr/omnicourses/pull/570) [`6aafc23`](https://github.com/LLaammTTeerr/omnicourses/commit/6aafc2355e5764a142b6c75daad64d06f680a27b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API no longer creates the `uuid-ossp` extension when it starts. Every id default uses the built-in `gen_random_uuid()`, so only the migrations change the schema, and a database role without the right to create extensions no longer gets a warning at every start.

- [#620](https://github.com/LLaammTTeerr/omnicourses/pull/620) [`f9c6ed9`](https://github.com/LLaammTTeerr/omnicourses/commit/f9c6ed95d2f579bf45be79ba0cf4f5ad5688d4b3) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The planner's checks, the drag preview and the plan generator build only the requirement coverage they read, not the whole degree audit with its term summaries. A drag preview over a full board (30 terms, 300 placements, 300 transcript rows) takes about half the CPU it took. Every answer is unchanged.

- [#515](https://github.com/LLaammTTeerr/omnicourses/pull/515) [`aaae0e4`](https://github.com/LLaammTTeerr/omnicourses/commit/aaae0e43de95a8f8d1dca9d449dd0df39ae2c9ea) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Leaving the planner while it is still opening no longer pulls the student back to a plan later, and coming back quickly no longer makes a second default plan.

- [#632](https://github.com/LLaammTTeerr/omnicourses/pull/632) [`aafa317`](https://github.com/LLaammTTeerr/omnicourses/commit/aafa31720fd85367f7ed2e2354aaf6e927c8f6e9) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The contract of `PUT …/courses/{courseCode}/prerequisites` now lists the 400 that a body which is not JSON gets (`bad_request`), next to `prerequisite_cycle` and `validation_failed`. Before, that answer matched neither branch of the documented 400.

- [#635](https://github.com/LLaammTTeerr/omnicourses/pull/635) [`17885cf`](https://github.com/LLaammTTeerr/omnicourses/commit/17885cf73cf8ff5828c660a69ecdf1758373c7f5) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor's redaction now removes every digit of a student ID typed right after "của": "MSSV của 99999001" used to reach the model as "MSSV của 999[student ID removed]". It also removes a number of 13 digits or more after a student-ID or citizen-ID cue, which used to reach the model whole or with its first digits.

- [#564](https://github.com/LLaammTTeerr/omnicourses/pull/564) [`62a3167`](https://github.com/LLaammTTeerr/omnicourses/commit/62a3167ab772c39da94a106de0607dea0039e47d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor removes the whole of a password-shaped token that starts near a login word. Before, when the 80-character window after that word ended inside the password, part or all of it could reach the model.

- [#697](https://github.com/LLaammTTeerr/omnicourses/pull/697) [`52642df`](https://github.com/LLaammTTeerr/omnicourses/commit/52642df96e450a9508f312686ebb0dbd67d8b4fd) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor removes a password whole in five more cases. Part or all of it could reach the model when a student ID or phone rule matched digits inside it, when it held a bracket, comma, semicolon or quote after a login word, when it was longer than 64 characters, when it held a quote after a password word, or when it started with `.`, `!` or `?` at the edge of the window after a login word.

- [#541](https://github.com/LLaammTTeerr/omnicourses/pull/541) [`6a47f74`](https://github.com/LLaammTTeerr/omnicourses/commit/6a47f745bbbac577b2228d2b4c159c8b62e36ab2) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Every API route now refuses a request body sent with a `Content-Encoding` other than `identity`: 415 with code `unsupported_content_encoding`, before the body is read. Only the four CSV import routes did before; the others inflated gzip, deflate and br bodies. Uncompressed requests are unchanged.

- [#526](https://github.com/LLaammTTeerr/omnicourses/pull/526) [`d9ff5e9`](https://github.com/LLaammTTeerr/omnicourses/commit/d9ff5e94ff1b37889f0dc40da67698b65bb3b162) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - With reduced motion turned on, moving a course with the keyboard jumps to the next term instead of scrolling smoothly, and a course you are taken to no longer keeps a glow that never finishes.

- [#525](https://github.com/LLaammTTeerr/omnicourses/pull/525) [`e994d0c`](https://github.com/LLaammTTeerr/omnicourses/commit/e994d0cb97e39e589b8cae8db51521af76c60a91) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - After a new release, reloading a page whose code went stale stays on OmniCourse, and a sign-in link can only send you to a page of OmniCourse.

- [#518](https://github.com/LLaammTTeerr/omnicourses/pull/518) [`a5c8a50`](https://github.com/LLaammTTeerr/omnicourses/commit/a5c8a50b31c49fe9a0427aa7a4b180479135e87c) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A past term on the dashboard no longer shows capstone 1 as in progress before capstone 2 was taken; each past term's graduation group now matches the audit as of that term.

- [#566](https://github.com/LLaammTTeerr/omnicourses/pull/566) [`000e7ce`](https://github.com/LLaammTTeerr/omnicourses/commit/000e7ce99ab331931351e00c035b1282e2d5aea1) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A transcript grade too small to write without an exponent, such as 1e-7, now gets the same 400 as any grade with more than one decimal. It was a 500.

- [#644](https://github.com/LLaammTTeerr/omnicourses/pull/644) [`b70a970`](https://github.com/LLaammTTeerr/omnicourses/commit/b70a970ba2dedc160f4eea882b9a6aea0d1a059a) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The 403 for an admin route that names no permission now says "This needs a permission", where it said "This needs the undefined permission". No route names none today.

## 0.12.0

### Minor Changes

- [#469](https://github.com/LLaammTTeerr/omnicourses/pull/469) [`d995c83`](https://github.com/LLaammTTeerr/omnicourses/commit/d995c83910ba343caa1b5ae2afc149b0b6dc74d1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Course administration can now edit the registration rules and the graduation options of a cohort ([#452](https://github.com/LLaammTTeerr/omnicourses/issues/452), ADR 0022). A program administrator sets or clears a course's earliest term of study, its accumulated-credit minimum and its internship mark, and replaces a group's options (one option per line, each a set of courses the group links). A second internship in a cohort is refused and names the course already marked. The curriculum read API now answers each course's `registrationRule` and each group's `options`. Nothing decides a rule: the screen stores what a person enters.

- [#481](https://github.com/LLaammTTeerr/omnicourses/pull/481) [`deae692`](https://github.com/LLaammTTeerr/omnicourses/commit/deae6929305054b50b5437c2348026a3d26502c4) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The APCS 2026 curriculum is seeded from the published PDF: its five blocks and 67 of its 70 courses, with CS438 and CS471. It is not offered to students yet: three rows wait for a check against the PDF, and no prerequisite or registration rule is recorded for it.

- [#454](https://github.com/LLaammTTeerr/omnicourses/pull/454) [`1012e49`](https://github.com/LLaammTTeerr/omnicourses/commit/1012e49de7aaa799832fd6904d79607279c5ea3e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan check and the plan generator follow the APCS registration rules ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)). A course placed before its earliest term in the cohort's calendar is the violation `before_earliest_term` (CS404 from year 3 term 3, CS468 and CS469 from year 4 term 2, for APCS 2024 and 2025), and CS470 outside the term right after CS469 is the violation `not_directly_after`; each issue names the `requiredTerm`, and the second its `afterCourseCode`. The generator places these courses only where they are allowed. The degree audit lists the curriculum's registration rules (`registration`). A shared plan shows the earliest-term check and withholds the other, which may read the transcript. The planner screen words both issues in Vietnamese and English. Course administration reads and edits the course a course is registered right after (`directlyAfter` in the registration rule), so editing CS470's rule keeps its CS469.

- [#451](https://github.com/LLaammTTeerr/omnicourses/pull/451) [`1082640`](https://github.com/LLaammTTeerr/omnicourses/commit/10826409091223c12b1ae77beb3d627a90e85aba) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The degree audit reads the APCS graduation options ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)): "Kiến thức tốt nghiệp" is met only when an option is fully passed (CS468, or CS469 and CS470), and each group lists its options with `passed` and `started`. A passed CS469 earns no credit and no grade until CS470 is passed: while CS470 is in progress it counts as in progress, otherwise nowhere. Once CS470 is passed, CS469's grade and credits appear in CS469's own term summary. When both options are passed, all their credits count. The plan generator picks an option as a whole, so a goal that avoids the thesis gets the capstone, and it completes a started capstone with CS470.

- [#472](https://github.com/LLaammTTeerr/omnicourses/pull/472) [`0d0a663`](https://github.com/LLaammTTeerr/omnicourses/commit/0d0a663023cf7f182a0144cbe9c02d9f6a9b5dcd) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan generator places the curriculum's internship course (CS404 for APCS 2024 and 2025) in the internship term of the goal ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)), with the placement reason `internship`. A term that is too early is left out as `internship_before_earliest_term` with the earliest term; a past term, one not planned or one that does not offer the course, as `internship_term_not_allowed`; a curriculum with no internship course, as `internship_not_recorded`. An internship term of "none" keeps the course out of the electives the planner picks. The left-out code `internship_rule_not_decided` is removed. The generator screen words the new reasons in Vietnamese and English.

- [#471](https://github.com/LLaammTTeerr/omnicourses/pull/471) [`8b58a47`](https://github.com/LLaammTTeerr/omnicourses/commit/8b58a47918da766083addfdcfc0b037a14db6104) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan check and the plan generator apply the 140 accumulated credits needed to register CS468, CS469 or CS470 ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)), from term 1 of 2026–2027 for every cohort. A course is registered in the term before the one it is placed in, and only the courses finished by then count: passed courses of the curriculum that count toward the total, so not physical or defence education, not courses outside the curriculum, and not CS469 before CS470 is passed. Below the minimum is the violation `registration_credits_below_minimum`, with `credits` and `limit`; a shared plan withholds it. The generator waits with such a course until the plan reaches the minimum. The degree audit gives each registration rule's `creditMinimum`, `creditMinimumFrom`, `credits` and `creditStatus`. The planner screen words the new issue in Vietnamese and English.

- [#450](https://github.com/LLaammTTeerr/omnicourses/pull/450) [`9cb9253`](https://github.com/LLaammTTeerr/omnicourses/commit/9cb92533d11712d1ef3fcaa7eaa0fbb9caca4e52) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The APCS 2024 and 2025 curricula now record the graduation options (thesis CS468, or capstone CS469 + CS470) and the registration rules Thắng gave on 8 December 2026: the earliest term of the internship CS404 (year 3 term 3) and of the thesis CS468 and capstone CS469 (year 4 term 2), and the 140 accumulated credits for registering CS468, CS469 or CS470 from 2026–2027. Nothing checks them yet. Course administration refuses to delete or unlink a course these rules name, and says which rule names it.

- [#462](https://github.com/LLaammTTeerr/omnicourses/pull/462) [`cb6902d`](https://github.com/LLaammTTeerr/omnicourses/commit/cb6902d720e45aae625eb092e85425204870acc9) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - An invalid number setting (`PORT`, `SESSION_TTL_DAYS`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_CALLS_PER_USER`) now stops the backend at start-up with an error that names the setting, never its value, instead of silently using the default ([#28](https://github.com/LLaammTTeerr/omnicourses/issues/28) item 8). A blank value still means the default, and `AI_DAILY_CALLS_PER_USER=0` still switches AI off.

- [#480](https://github.com/LLaammTTeerr/omnicourses/pull/480) [`93ae134`](https://github.com/LLaammTTeerr/omnicourses/commit/93ae134053fa23acc6a6a2d3709ddc94ba94bde1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The cohorts students can pick are now data: a program administrator ticks "Offered to students" on a cohort in curriculum administration, and onboarding, the study settings, the explorer and new plans accept it without a release. APCS 2024 and 2025 stay offered. A plan whose cohort is no longer offered can still be copied.

- [#456](https://github.com/LLaammTTeerr/omnicourses/pull/456) [`a166bbb`](https://github.com/LLaammTTeerr/omnicourses/commit/a166bbb65cf44676606ee8b69aff13392866e8b0) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Students on one network no longer share a rate limit ([#96](https://github.com/LLaammTTeerr/omnicourses/issues/96)). After sign-in, each student gets their own 120 requests a minute on each route, so a lab on campus Wi-Fi no longer runs out of plan saves together. Before sign-in, one address may send at most 600 requests a minute on each route. Public pages keep 120 a minute per address, and sign-up, sign-in and account deletion keep 10 a minute per address.

- [#442](https://github.com/LLaammTTeerr/omnicourses/pull/442) [`7303264`](https://github.com/LLaammTTeerr/omnicourses/commit/7303264d0b0b5e74ef2d7024f86c86a3eedd631d) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - POST /plans/generate builds a plan for an APCS student: compulsory courses first, then the electives the rule engine reports close a gap (courses to avoid last, marked `avoided_but_needed`), within the credits per term and the credit cap, each placement with its reason, and the engine's check of the whole plan. It also reports the estimated graduation term, the parts of the goal it cannot meet and what it left out, takes an optional internship term, and answers 409 `program_not_supported` for other programs.

- [#441](https://github.com/LLaammTTeerr/omnicourses/pull/441) [`d3a5f7c`](https://github.com/LLaammTTeerr/omnicourses/commit/d3a5f7c6fafc92bb8eb647a867dd08ea1cd223ee) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - POST /plans/generate publishes the plan generator's contract: a planning goal in, an unsaved plan out, with a reason code on every placement, the rule engine's check of the whole plan, and what was left out. It checks the goal (the target in onboarding's range, no course both to take and to avoid) and answers 501 `plan_generator_not_built` until the planner ships.

### Patch Changes

- [#398](https://github.com/LLaammTTeerr/omnicourses/pull/398) [`70f02b8`](https://github.com/LLaammTTeerr/omnicourses/commit/70f02b8ef224558b95ff5997ce0b986da34478f5) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The account-lock message now says the account is locked for up to 15 minutes, since less time may be left. A right password now resets the wrong-password count even when restoring an account waiting for deletion fails.

- [#392](https://github.com/LLaammTTeerr/omnicourses/pull/392) [`4594614`](https://github.com/LLaammTTeerr/omnicourses/commit/4594614e51d1ae6461357e0e267cd1c16d26ee2e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Ten wrong passwords for one account within 15 minutes, from any network, now lock the account for 15 minutes. The count covers both signing in and confirming an account deletion, and a right password resets it. The sign-in page and the delete dialog say how long the lock lasts.

- [#473](https://github.com/LLaammTTeerr/omnicourses/pull/473) [`1ce29dd`](https://github.com/LLaammTTeerr/omnicourses/commit/1ce29dd6ba4df8ee31eae3a545a65531a6304a7a) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Follow-ups of [#452](https://github.com/LLaammTTeerr/omnicourses/issues/452) in course administration: an option of a requirement group lists at most 50 courses (`400 arrayMaxSize` on that option), ADR 0022 records that a registration rule saved with nothing in it clears the rule, an e2e step covers that case on a real database, and the registration rule and group options dialogs carry shorter helper text.

- [#489](https://github.com/LLaammTTeerr/omnicourses/pull/489) [`0528b76`](https://github.com/LLaammTTeerr/omnicourses/commit/0528b7692233184cdaf40cd059746e054f70b5d8) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor answers in the screen's language: an explanation the model writes in the other language is withheld, with the usual notice, and a Vietnamese answer now words the degree audit's graduation conditions in Vietnamese instead of the rule engine's English.

- [#380](https://github.com/LLaammTTeerr/omnicourses/pull/380) [`aebce6b`](https://github.com/LLaammTTeerr/omnicourses/commit/aebce6b6b20620a570e9a26287c7c2f9b9988115) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor's reply to a student who has not consented no longer sends them to Settings, which has no consent control.

- [#479](https://github.com/LLaammTTeerr/omnicourses/pull/479) [`430e057`](https://github.com/LLaammTTeerr/omnicourses/commit/430e0577859acd1e802d9a3281aac2a1d709c1fa) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor answers English tuition questions about the deadline, instalments and late payment as in scope, like their Vietnamese forms.

- [#492](https://github.com/LLaammTTeerr/omnicourses/pull/492) [`94effa9`](https://github.com/LLaammTTeerr/omnicourses/commit/94effa9e7e2016e643b3927ba016ccb46832dab0) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor's topic gate counts a course code only when the course catalogue holds it, so a question about an "RTX4090" or "VS2022" gets the off-topic reply instead of reaching the model.

- [#421](https://github.com/LLaammTTeerr/omnicourses/pull/421) [`a3d4426`](https://github.com/LLaammTTeerr/omnicourses/commit/a3d44267d805dad965bfc21af0472238399228b5) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor topic gate lets an English school-task question such as "How do I pay tuition?" through, and asks for consent before a pass or fail question about a course code, in English and in Vietnamese.

- [#491](https://github.com/LLaammTTeerr/omnicourses/pull/491) [`460ee29`](https://github.com/LLaammTTeerr/omnicourses/commit/460ee293de02e3712402766a489a70fc75a71220) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor judges each sentence of its explanation by its function words: a Vietnamese answer withholds an English explanation even when it names a Vietnamese office, and an English answer keeps a sentence full of Vietnamese course and office names.

- [#461](https://github.com/LLaammTTeerr/omnicourses/pull/461) [`41f2197`](https://github.com/LLaammTTeerr/omnicourses/commit/41f219778ac193f377138494487879a1d6331464) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Without consent, the advisor also gives the fixed consent reply to "Tell me my grades", "Am I failing anything?", "Kết quả học tập của em thế nào?" and "Học lực của mình hiện giờ ra sao?" (the last was answered as off topic). A Vietnamese GPA question that goes on with a condition ("Điểm trung bình của em bao nhiêu thì được học bổng?") is answered from the regulations again.

- [#455](https://github.com/LLaammTTeerr/omnicourses/pull/455) [`6376f81`](https://github.com/LLaammTTeerr/omnicourses/commit/6376f811080de4ebac98e2a8f1f5a7fa9864f6f1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Without consent, the advisor gives the fixed consent reply, with no model call, to a question for the student's own GPA or whether they passed a course ("What's my GPA?", "Điểm trung bình của mình là bao nhiêu?", "Did I pass the course?"), even when the question also matches a regulation clause. A question about how GPA is calculated is still answered from the regulations.

- [#423](https://github.com/LLaammTTeerr/omnicourses/pull/423) [`370a0d8`](https://github.com/LLaammTTeerr/omnicourses/commit/370a0d8d0f1c0c18ee85e9956f888958d6b2c01e) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The daily-limit 503 `ai_unavailable` now carries `reason: "daily_limit"`, so a screen no longer has to match the English message.

- [#399](https://github.com/LLaammTTeerr/omnicourses/pull/399) [`8a5ba2a`](https://github.com/LLaammTTeerr/omnicourses/commit/8a5ba2a61695781a604212b8db2e233169cafb43) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Anthropic client follow-ups: a declined reply records its tokens, a structured schema with a free-form record is refused before it is sent (the call is given back), and the SDK logs and traces nothing of its own.

- [#390](https://github.com/LLaammTTeerr/omnicourses/pull/390) [`00fd564`](https://github.com/LLaammTTeerr/omnicourses/commit/00fd56449cdff7a3274f17b2849901f70d320b12) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - With `AI_BASE_URL=https://api.anthropic.com/v1/` the backend now talks to Anthropic through its official SDK instead of the OpenAI-compatible endpoint. Structured answers with whole-number fields no longer fail, a call that runs out of tool steps gets a text answer, and a request Anthropic refuses before the model runs no longer counts toward the student's daily limit.

- [#487](https://github.com/LLaammTTeerr/omnicourses/pull/487) [`ef20dd6`](https://github.com/LLaammTTeerr/omnicourses/commit/ef20dd6b7edab6b41f6e43b32ddefc4dca615898) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - APCS 2026 now has all 70 of its courses: MTH253, CS350 and CS494 are seeded as printed, since the line across their rows on the scan is a scan mark (Thắng, [#427](https://github.com/LLaammTTeerr/omnicourses/issues/427)). The next deploy adds them to the database that already holds the cohort. It is offered to students once a program administrator ticks "Offered to students".

- [#388](https://github.com/LLaammTTeerr/omnicourses/pull/388) [`c2c0a11`](https://github.com/LLaammTTeerr/omnicourses/commit/c2c0a11a643aff2c8939cdfabbf3183ad2efbc33) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Two token refreshes sent at the same moment no longer both succeed: one gets the new token and the other is refused, so no answer carries a token that is already dead. A refresh that races a sign-out is refused too.

- [#412](https://github.com/LLaammTTeerr/omnicourses/pull/412) [`dde4f21`](https://github.com/LLaammTTeerr/omnicourses/commit/dde4f21720e7f10091a3d6348641d090c2068e07) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A bad `SESSION_TTL_DAYS` now warns once at start-up instead of at every sign-in. Number settings take plain digits only, so `-0`, `0.0` or `1e3` is a bad value that keeps the default. The advisor's 503 documentation lists AI being switched off.

- [#410](https://github.com/LLaammTTeerr/omnicourses/pull/410) [`b84a996`](https://github.com/LLaammTTeerr/omnicourses/commit/b84a99695565de23a94688d7936bf5376b5569d6) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A number setting with an invalid value still uses its default, and now logs a warning that names the setting (never its value). `AI_DAILY_CALLS_PER_USER=0` switches AI off: every AI request answers 503 `ai_unavailable` before reaching the provider, and nothing is counted.

- [#484](https://github.com/LLaammTTeerr/omnicourses/pull/484) [`99c4450`](https://github.com/LLaammTTeerr/omnicourses/commit/99c4450dca5cb3591be7971706a4c9ca26ba6788) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The current term now starts at each term's dated week 1 from the CTDA academic-year plans (term 3 in May, not June). A year without a plan is estimated from the latest earlier year that has one (same day and month, moved to the nearest Monday), and a test fails 30 days before such a year's estimated week 1. The plan check, the goal-term window and the screens all use it.

- [#439](https://github.com/LLaammTTeerr/omnicourses/pull/439) [`a2c8297`](https://github.com/LLaammTTeerr/omnicourses/commit/a2c8297db9898203849f4ce6e039143235b80861) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The guide seed refuses a "last checked" date after today, which would keep a guide from ever showing as out of date.

- [#411](https://github.com/LLaammTTeerr/omnicourses/pull/411) [`cb2c57b`](https://github.com/LLaammTTeerr/omnicourses/commit/cb2c57bb408f372ce4a3b2d871c57870aa0d0727) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Sign-in attempts are now keyed on an HMAC of the email instead of its plain SHA-256, so the attempt rows in a database backup cannot be matched to emails. No new setting is needed.

- [#478](https://github.com/LLaammTTeerr/omnicourses/pull/478) [`2c98097`](https://github.com/LLaammTTeerr/omnicourses/commit/2c98097543d58d979db17a9dacb6ea331ffbc352) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A plan term with unknown credits cites letter 1856/KHTN-ĐT for the minimum it could not check, as the other cap issues do.

- [#483](https://github.com/LLaammTTeerr/omnicourses/pull/483) [`c0f8536`](https://github.com/LLaammTTeerr/omnicourses/commit/c0f853664cc303a6e3a3f53a85a8c0196a2a3397) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Onboarding answers: the program code has a length limit and no error message repeats it; a refusal names a cohort that is not offered and a goal term outside the window together; when no program has an offered cohort, the API and the onboarding page say so instead of an empty list. Study settings shows a saved program or cohort that is no longer offered as the current, unselectable choice, and gives the saved cohort back when the student returns to the saved program.

- [#438](https://github.com/LLaammTTeerr/omnicourses/pull/438) [`a29d161`](https://github.com/LLaammTTeerr/omnicourses/commit/a29d16144c3b569bf59bb0cf8f09f8a9beeceeae) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - Study settings save again once a saved internship or graduation term has passed: a term equal to the saved one is kept; only a new term must fall in the goal window.

- [#440](https://github.com/LLaammTTeerr/omnicourses/pull/440) [`7f6374f`](https://github.com/LLaammTTeerr/omnicourses/commit/7f6374f0757e9b6b0f057c7c9fb6f12e35617a61) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - An AI call's ten-minute deadline now starts once the call is reserved, and a refusal the provider did not bill stays unbilled even when it lands at the deadline.

- [#437](https://github.com/LLaammTTeerr/omnicourses/pull/437) [`b4af6e0`](https://github.com/LLaammTTeerr/omnicourses/commit/b4af6e06d7530f80acabbd4f541ff9ddee6bb584) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - A sign-in that races an account deletion request no longer leaves a session that works again once the deletion is cancelled.

- [#477](https://github.com/LLaammTTeerr/omnicourses/pull/477) [`59a456d`](https://github.com/LLaammTTeerr/omnicourses/commit/59a456de9666f48e0fb8c58ab794046250d1d0f9) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The term minimum is 9 credits for the advanced program and 8 for CLC (cohorts 2025 and earlier, from term 1 of 2026–2027), citing letter 1856/KHTN-ĐT.

- [#436](https://github.com/LLaammTTeerr/omnicourses/pull/436) [`7e21df1`](https://github.com/LLaammTTeerr/omnicourses/commit/7e21df1dfbf82a805c8ff5aa6359a502898d053d) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - An AI call that crashed before its usage was recorded no longer counts against the daily limit after an hour, and no AI call runs longer than ten minutes.

## 0.11.1

### Patch Changes

- [#366](https://github.com/LLaammTTeerr/omnicourses/pull/366) [`beb6198`](https://github.com/LLaammTTeerr/omnicourses/commit/beb61982bc0437a320333d919baf48fdc1324947) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The access-admin program list and user grants reads no longer wait behind, or hold, the admin write lock.

- [#371](https://github.com/LLaammTTeerr/omnicourses/pull/371) [`85df008`](https://github.com/LLaammTTeerr/omnicourses/commit/85df008ee16a57b24ab8a2400b1bc15ffa9cfa42) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API contract no longer lists the 401 `session_expired` code for `POST /api/auth/refresh`: no client could ever receive it. A session past its 30-day maximum lifetime gets 401 `unauthorized`, as before.

- [#370](https://github.com/LLaammTTeerr/omnicourses/pull/370) [`63d8b56`](https://github.com/LLaammTTeerr/omnicourses/commit/63d8b561f45df9b87b2acc3229a4f56e151e519a) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Keep the account deletion grace at the 30 days the settings screen and privacy notice promise: it is now fixed in the code, and the ACCOUNT_DELETION_GRACE_DAYS setting is gone.

- [#367](https://github.com/LLaammTTeerr/omnicourses/pull/367) [`80005f7`](https://github.com/LLaammTTeerr/omnicourses/commit/80005f73d41c4cefa5e2062ddaac3e0aa3e20ea0) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The import body gate now logs why it failed instead of dropping the cause.

## 0.11.0

No changes in this release.

## 0.10.4

No changes in this release.

## 0.10.3

### Patch Changes

- [#339](https://github.com/LLaammTTeerr/omnicourses/pull/339) [`a0031ef`](https://github.com/LLaammTTeerr/omnicourses/commit/a0031ef0e5b8bb715d2be264123fb9db18043bb0) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - In a Vietnamese answer, the advisor words every plan issue in Vietnamese from the issue's code and fields, in line with the planner, instead of the rule engine's English message.

## 0.10.2

### Patch Changes

- [#335](https://github.com/LLaammTTeerr/omnicourses/pull/335) [`a19dafd`](https://github.com/LLaammTTeerr/omnicourses/commit/a19dafddab167a7b49843773dc7796cfddcf4c45) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The advisor labels each plan issue with the plans that have it ("plan 1, 2", "kế hoạch 1, 2"), never their names, keeps the plan issues when the degree audit fails, and points to the Lộ trình page by its name.

## 0.10.1

### Patch Changes

- [#330](https://github.com/LLaammTTeerr/omnicourses/pull/330) [`963f5bf`](https://github.com/LLaammTTeerr/omnicourses/commit/963f5bf25ad9acbd6845242ac95887738de2feb3) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Saving a plan's placements answers with the rule engine's check of the saved board, so the planner shows an edit's result after one request instead of two.

## 0.10.0

### Minor Changes

- [#77](https://github.com/LLaammTTeerr/omnicourses/pull/77) [`8d3b7bb`](https://github.com/LLaammTTeerr/omnicourses/commit/8d3b7bba520e0303ffd3e9f164fdd9d3e0e97b35) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor chat also answers from the 2024–2025 student handbook (scholarships, conduct, exams, dormitories, the year's calendar, offices), with section and page citations.

- [#77](https://github.com/LLaammTTeerr/omnicourses/pull/77) [`8d3b7bb`](https://github.com/LLaammTTeerr/omnicourses/commit/8d3b7bba520e0303ffd3e9f164fdd9d3e0e97b35) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor chat API answers questions about the training regulation with cited clauses, behind a topic gate and an answer check.

- [#77](https://github.com/LLaammTTeerr/omnicourses/pull/77) [`8d3b7bb`](https://github.com/LLaammTTeerr/omnicourses/commit/8d3b7bba520e0303ffd3e9f164fdd9d3e0e97b35) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor chat API now answers with checked JSON instead of a stream: rule-engine facts in fixed wording, regulation and handbook passages word for word, and the AI's short explanation only when it states no number, verdict or permission, always with an "AI explanation, not an official decision" badge.

### Patch Changes

- [#77](https://github.com/LLaammTTeerr/omnicourses/pull/77) [`8d3b7bb`](https://github.com/LLaammTTeerr/omnicourses/commit/8d3b7bba520e0303ffd3e9f164fdd9d3e0e97b35) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor chat removes passwords, verification codes, student and ID card numbers, emails, phone numbers, home addresses and birth dates from a question before it reaches the AI provider and tells the student not to share them, and sends no earlier answer to the provider once consent is withdrawn.

- [#77](https://github.com/LLaammTTeerr/omnicourses/pull/77) [`8d3b7bb`](https://github.com/LLaammTTeerr/omnicourses/commit/8d3b7bba520e0303ffd3e9f164fdd9d3e0e97b35) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The advisor stops a model that keeps calling tools and shows the related passages instead, reads nothing from a student's record once they withdraw consent mid-answer, always shows the degree audit's verdict next to any part of the record, shows catalogue and engine text as one line of plain text, drops a "no passage" or "consent needed" notice that contradicts what is shown, removes a student ID spelled out in words, and understands "tuition fee exemptions".

## 0.9.0

### Minor Changes

- [#290](https://github.com/LLaammTTeerr/omnicourses/pull/290) [`ad816a6`](https://github.com/LLaammTTeerr/omnicourses/commit/ad816a6dbad97a8b50cd0f0b311c3b1fae05d525) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A validation error of an administration route (and of PATCH /api/users/me) now also lists `fieldErrors`: for each problem the field, the rule that failed and the values it names, beside the unchanged English `message` list. The admin screens use it to show each field error in the page language.

- [#293](https://github.com/LLaammTTeerr/omnicourses/pull/293) [`7561057`](https://github.com/LLaammTTeerr/omnicourses/commit/756105727a30ee715871af268ace10bebe11f01e) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The 400 `validation_failed` answers that services and path pipes build on the admin, calendar and access routes now also list `fieldErrors`, beside the unchanged English `message`. The admin screens word them in the page language.

- [#311](https://github.com/LLaammTTeerr/omnicourses/pull/311) [`75f966e`](https://github.com/LLaammTTeerr/omnicourses/commit/75f966ec984b4b7b26c21f4a74c024ec73d65524) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Exempt courses no longer count toward a term's credit load (QĐ 1175 Điều 7.1.b, decision R2, [#309](https://github.com/LLaammTTeerr/omnicourses/issues/309)): the audit's Load column and its cap flags use the new `loadCredits`, and a plan term leaves out a course the transcript records as exempt in that term.

- [#312](https://github.com/LLaammTTeerr/omnicourses/pull/312) [`3380098`](https://github.com/LLaammTTeerr/omnicourses/commit/3380098a073c9fb9dfa19106d12d4e286c7b4c5f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A term's passed credits now count only the courses the curriculum counts, each at the smaller of its transcript and curriculum credits, as the accumulated credits do (decision R3, [#310](https://github.com/LLaammTTeerr/omnicourses/issues/310)). The audit's Passed column says so in its header.

- [#313](https://github.com/LLaammTTeerr/omnicourses/pull/313) [`9bb4d02`](https://github.com/LLaammTTeerr/omnicourses/commit/9bb4d0268b56fe72a5fbc4541413d34979df81ea) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A course placed in a plan term that is over, with no transcript attempt of it in that term or later, no longer counts as passed for prerequisites or requirement coverage, and the planner flags it as "Past term, no result" (decision R1, [#308](https://github.com/LLaammTTeerr/omnicourses/issues/308)). Courses placed in the current or a later term, and courses in progress, are still assumed to pass.

## 0.8.1

### Patch Changes

- [#286](https://github.com/LLaammTTeerr/omnicourses/pull/286) [`6ccd5b4`](https://github.com/LLaammTTeerr/omnicourses/commit/6ccd5b427bb7b1a650cba8351b3635d8a2590a05) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Session rows that can no longer sign anyone in (expired, older than 30 days, or revoked) are deleted every hour and no longer appear in the account export.

- [#304](https://github.com/LLaammTTeerr/omnicourses/pull/304) [`2e500f5`](https://github.com/LLaammTTeerr/omnicourses/commit/2e500f569af34791439f7726b13f6a8b31e8c93d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API contract now documents the { statusCode, code, message } body of the 400 answer of GET /academic-calendar, GET /notifications, PATCH /users/me, GET /users/me/audit, PUT /users/me/onboarding and PUT /users/me/transcript. The answers themselves do not change.

## 0.8.0

### Minor Changes

- [#285](https://github.com/LLaammTTeerr/omnicourses/pull/285) [`933ec0d`](https://github.com/LLaammTTeerr/omnicourses/commit/933ec0d07662271f3313b838a457d86e1e4c847f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Every 4xx answer of the API now carries a stable `code` (for example `invalid_credentials`, `email_taken`, `session_expired`, `wrong_password`, `not_found`, `validation_failed`, `too_many_requests`) in the body `{ statusCode, code, message }`, and no longer Nest's `error` field. Status codes and messages are unchanged. This includes the 413 for a JSON body over the size limit, which is `payload_too_large`.

- [#282](https://github.com/LLaammTTeerr/omnicourses/pull/282) [`5002651`](https://github.com/LLaammTTeerr/omnicourses/commit/500265126111c743be07bbd8609a962afc3b0c61) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Each graduation condition in the degree audit API now says what kind it is and which requirement group or combined minimum it is about, and the audit screen reads those fields instead of the condition id.

### Patch Changes

- [#277](https://github.com/LLaammTTeerr/omnicourses/pull/277) [`1c85d7e`](https://github.com/LLaammTTeerr/omnicourses/commit/1c85d7e492b60d715c09cc31daa9687d92919532) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A session now ends 30 days after sign-in even when SESSION_TTL_DAYS is set above 30; sign-in and refresh never give an expiry later than that.

## 0.7.0

### Minor Changes

- [#245](https://github.com/LLaammTTeerr/omnicourses/pull/245) [`74f8e3b`](https://github.com/LLaammTTeerr/omnicourses/commit/74f8e3bc8e01e6901b79fa356e5e5ff4fb4af420) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Curriculum administrators can set a cohort's minimum credit total and a requirement group's credit total through the administration API, and the access manager sets a program's training type when creating it; the degree audit and credit caps then use them.

- [#207](https://github.com/LLaammTTeerr/omnicourses/pull/207) [`3c4da22`](https://github.com/LLaammTTeerr/omnicourses/commit/3c4da22d6c715e57b15dc255d9a9bebf410266ab) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Harden security headers, auth session limits, rule-engine edge cases, database constraints/indexes, AI gateway billing/abort handling, WCAG 2.1 AA contrast, scoped CSS, route code splitting, and deploy rollback/nightly backups; ship deterministic transcript paste with diff review (F2), explorer readiness states and unlocks (F4), plan sharing and print-to-PDF screens (F9), and the school-date calendar administration screen (F10).

- [#215](https://github.com/LLaammTTeerr/omnicourses/pull/215) [`495e0db`](https://github.com/LLaammTTeerr/omnicourses/commit/495e0db5dd928cdcfc4f78fdb937ab0c86ce9989) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The degree audit API can now give the audit as it stood at the end of a past term, and lists each term's courses, the credits to date and the change in the cumulative GPA, ready for the new dashboard.

- [#218](https://github.com/LLaammTTeerr/omnicourses/pull/218) [`e55aa65`](https://github.com/LLaammTTeerr/omnicourses/commit/e55aa65d76727f929d9b8a0c9f15d156b0b51e62) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The degree audit API now gives, for each term, the year of study and the classification of the cumulative GPA at the end of that term.

- [#217](https://github.com/LLaammTTeerr/omnicourses/pull/217) [`effb788`](https://github.com/LLaammTTeerr/omnicourses/commit/effb788fd82b9fd9f1a4c1e720c0e6c1a2f7bea3) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Settings: add your student ID (MSSV) and class name, both optional, for the dashboard header. They are in your data export, deleted with your account, and never sent to an AI.

### Patch Changes

- [#166](https://github.com/LLaammTTeerr/omnicourses/pull/166) [`9574502`](https://github.com/LLaammTTeerr/omnicourses/commit/9574502a74bd3fd98fac458fc2c10110f265f685) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The CSV catalog import now saves an empty period cell as blank, as the course form does, instead of 0.

- [#258](https://github.com/LLaammTTeerr/omnicourses/pull/258) [`713b7e2`](https://github.com/LLaammTTeerr/omnicourses/commit/713b7e28abe21f83f0b74b5e68c47821c42e1c49) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The dashboard now loads the degree audit once, however many terms the record has, so reloading it no longer runs into the request limit. The audit API gives, for each term, the requirement groups, combined minimums and remaining credits as they stood at its end.

- [#257](https://github.com/LLaammTTeerr/omnicourses/pull/257) [`613f9f9`](https://github.com/LLaammTTeerr/omnicourses/commit/613f9f9b339d4157fdbafd273e665ff7e15727af) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A reload while the app is renewing your session no longer signs you out.

## 0.6.0

No changes in this release.

## 0.5.4

No changes in this release.

## 0.5.3

No changes in this release.

## 0.5.2

### Patch Changes

- [#182](https://github.com/LLaammTTeerr/omnicourses/pull/182) [`b3b01c6`](https://github.com/LLaammTTeerr/omnicourses/commit/b3b01c635ecd518664650d8e9547e1c38c674dba) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - When the hourly account purge fails, the server log now names only the kind of failure, never a database message that can quote a student's data.

## 0.5.1

### Patch Changes

- [`50f6ce2`](https://github.com/LLaammTTeerr/omnicourses/commit/50f6ce2c1ae665045f1ed0ad579782f17217c390) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The account export now writes a school date as the day it holds ("2026-11-25"), not as the evening before in UTC ("2026-11-24T17:00:00.000Z").

- [#179](https://github.com/LLaammTTeerr/omnicourses/pull/179) [`9094df3`](https://github.com/LLaammTTeerr/omnicourses/commit/9094df34c9b3b8a471a429893274144df9a60fce) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A text field with a null character, or one character too long once an emoji style mark is counted, is now refused with a 400 instead of failing with a 500: plan names, transcript course names, the sign-up display name, catalog courses, requirement groups, calendar events and the calendar's program filter. A program code with a null character in the curriculum page's address is a 404.

## 0.5.0

### Minor Changes

- [#147](https://github.com/LLaammTTeerr/omnicourses/pull/147) [`2363714`](https://github.com/LLaammTTeerr/omnicourses/commit/2363714172efd087340bdd76b2d885a4972c163f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Catalog maintainers and program administrators can now enter many courses, or many course-to-group links, from one CSV file: the API previews what each row would add or change, lists every bad row by its number, and saves the whole file only after confirmation, or nothing.

- [#161](https://github.com/LLaammTTeerr/omnicourses/pull/161) [`bd1d46e`](https://github.com/LLaammTTeerr/omnicourses/commit/bd1d46e6267a3294d6874a4207063fb3e6195908) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Access managers can now create a program, and program administrators can edit their program's names and faculty and add or edit its cohorts, through the administration API. A new cohort starts empty and changes nothing in the other cohorts.

- [#148](https://github.com/LLaammTTeerr/omnicourses/pull/148) [`684f148`](https://github.com/LLaammTTeerr/omnicourses/commit/684f1486a93b0840c40332922ce51bd9959bc7d5) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Add the administration screens: a program administrator edits a cohort's requirement groups, courses, prerequisites and offering terms, a catalog maintainer maintains the shared course catalog, an access manager grants and revokes permissions by user ID, and Settings shows your user ID to copy.

- [#156](https://github.com/LLaammTTeerr/omnicourses/pull/156) [`c1701b9`](https://github.com/LLaammTTeerr/omnicourses/commit/c1701b9c4474ebd7c5b0f31aaf464b5420fc5091) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Notification inbox API: a student gets a notification 7 days before a registration window of their program opens, on the day it opens, on the first day of a term, and each time they save a transcript that differs from the saved one; they can list the notifications, see how many are unread and mark them read.

- [#153](https://github.com/LLaammTTeerr/omnicourses/pull/153) [`e669a0b`](https://github.com/LLaammTTeerr/omnicourses/commit/e669a0b579bf24126070e03b2013131d1e4d7d88) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Share a plan with a read-only link: the API creates, shows and stops the link of a plan, and anyone who holds the link can read the plan without signing in. The reader never gets grades, the email, transcript rows or other plans, and gets the checks that come from the transcript only when the owner chooses to show them.

### Patch Changes

- [#165](https://github.com/LLaammTTeerr/omnicourses/pull/165) [`e7bd617`](https://github.com/LLaammTTeerr/omnicourses/commit/e7bd61715c048906ceb6467e6e4baee8af990b36) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The API description of the two administration reads (programs and grants) now lists only the answers they can give.

- [#172](https://github.com/LLaammTTeerr/omnicourses/pull/172) [`72ae3f1`](https://github.com/LLaammTTeerr/omnicourses/commit/72ae3f16161e6a334ade8996a9f4bd3b2415b5d1) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Deleting a requirement group that saved plans still use now answers 409 `referenced_item` ("Saved plans use the group") instead of a server error, and the group stays.

- [#169](https://github.com/LLaammTTeerr/omnicourses/pull/169) [`8bcc498`](https://github.com/LLaammTTeerr/omnicourses/commit/8bcc498585c42b2b44396a629c3eef96ab1dbf32) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A new plan, or a copy of one, can only use a program and cohort that onboarding offers; plans saved earlier on another cohort still open.

## 0.4.0

### Minor Changes

- [#108](https://github.com/LLaammTTeerr/omnicourses/pull/108) [`d8a18ea`](https://github.com/LLaammTTeerr/omnicourses/commit/d8a18ea139e4750f1fd90d1ede3c3dc5dd815eaa) Thanks [@rakun68](https://github.com/rakun68)! - School dates for each program: every signed-in student can read the term, registration, add/drop, exam and holiday dates of their program, and the program's administrator can add, change and remove them.

- [#111](https://github.com/LLaammTTeerr/omnicourses/pull/111) [`fd1f1ce`](https://github.com/LLaammTTeerr/omnicourses/commit/fd1f1cefa69107882be3c7535cbd28aa1847d6d6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - APCS courses are now recorded as having no prerequisite, except Capstone Project II (CS470), which needs Capstone Project I (CS469) as the curriculum prints. The planner checks them instead of listing them as "not recorded yet", and the curriculum explorer shows each course's prerequisites; offering terms are still not recorded.

- [#112](https://github.com/LLaammTTeerr/omnicourses/pull/112) [`e20bdc1`](https://github.com/LLaammTTeerr/omnicourses/commit/e20bdc1b792ccedb3b652a70ee938b0bbbd1d428) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Two school task guides are now published, checked on the portals: "Your school accounts and portals" and "View your grades". "Register for courses" and "Pay tuition" stay hidden until their remaining portal steps can be checked.

### Patch Changes

- [#100](https://github.com/LLaammTTeerr/omnicourses/pull/100) [`acb7a58`](https://github.com/LLaammTTeerr/omnicourses/commit/acb7a582cd0ca4aa1995db8c71d666d90fd3e05d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A catalog maintainer can no longer delete a course that a student's saved plan still places; the delete is refused with the plan placements listed as references.

- [#105](https://github.com/LLaammTTeerr/omnicourses/pull/105) [`7abf8e6`](https://github.com/LLaammTTeerr/omnicourses/commit/7abf8e6170a200758a8adb1f64f3363f7ce320a6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A plan's coverage now counts a course placed in a term the transcript already has it in once, by the transcript's own result and credits.

## 0.3.0

### Minor Changes

- [#79](https://github.com/LLaammTTeerr/omnicourses/pull/79) [`bea7ee2`](https://github.com/LLaammTTeerr/omnicourses/commit/bea7ee20dfd213d57ba81d6a2ca42bda621906ef) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The degree audit no longer reports credits still to go for a group it counts as met, keeps a failed or in-progress course's own status in every group that needs it (so the planner names it as missing there too), no longer lists a group with no minimum of its own as a graduation condition met, and gives both credit figures with a credits_differ warning.

- [#74](https://github.com/LLaammTTeerr/omnicourses/pull/74) [`4a97fa7`](https://github.com/LLaammTTeerr/omnicourses/commit/4a97fa7a22b5e4035a3b2cdd6c297703d2d6a9eb) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Curriculum administration API (F12): program, catalog and access grants with an operator bootstrap, requirement groups and course links, per-curriculum prerequisites (cycles refused) and offering terms, a confirmed shared-course change, and prerequisites/offering terms on the curriculum read API (null when not recorded).

- [#66](https://github.com/LLaammTTeerr/omnicourses/pull/66) [`df6427b`](https://github.com/LLaammTTeerr/omnicourses/commit/df6427bc993904b1c762593ab330a6312cd6025c) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Students can save and read their onboarding answers (`GET` and `PUT /api/users/me/onboarding`): program and cohort (APCS 2024 or 2025), target graduation term, credits per term and internship term, each optional until they finish.

- [#78](https://github.com/LLaammTTeerr/omnicourses/pull/78) [`e8fbdb4`](https://github.com/LLaammTTeerr/omnicourses/commit/e8fbdb48e111f05e002a1b5d7b6f3c8a81b10f83) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A plan now shows its issues live: prerequisites, offering terms, credit caps, repeated or already passed courses and what is left to cover, each with its regulation clause, and unrecorded data as unknown.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The planner opens straight into a plan (a "Default plan" is made for a student who has none), with a link back to the plan list. Plans can be made from the tabs with a name, deleted beside their tab, and locked against accidental changes. The plan list shows each plan's terms and courses and opens from anywhere on its card. Removing a course no longer jumps to the top of the page, the drag preview keeps working after many drags, tooltips are white with black text, and dropdowns drop down.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The planner moves closer to its prototype: while a course is dragged or lifted, each term says before the drop what the rule engine would report there and what its load would be (new `POST /plans/{id}/issues`, which saves nothing); the page scrolls near its edges and tiles glide to their new place; Undo (Ctrl+Z), What-if (a copy to try changes on) and plan tabs sit above a status strip with the expected graduation term and each group's credits; the course tray is a grid of tiles with group filters and elective slots; terms already taken and the courses in progress now are shown; each term row puts its load and labelled meter beside its tiles; tiles show their group, a grade from an earlier attempt and a "!" on a violation; and the issues panel collapses, gives each issue a short title, and counts the groups still short instead of listing them.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The drag preview asks about every term in one request (`POST /plans/{id}/issues/drops`), so it stays within the rate limit. A drop whose rule cannot be checked says "Not checked" instead of looking fine, and a drop that breaks a rule in another term shows as a bad drop. The status strip shows the rule engine's graduation status as it reports it. Passed courses stay in the tray, marked, since a retake is allowed. The issues panel no longer says "no problem" while a group is still short.

- [#71](https://github.com/LLaammTTeerr/omnicourses/pull/71) [`463f6c9`](https://github.com/LLaammTTeerr/omnicourses/commit/463f6c991b931ec0a00ef547f7b24d7978b42c3d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Students can keep several plans, each placing courses or elective slots into terms, with create, rename, duplicate, delete and a whole-board save.

- [#72](https://github.com/LLaammTTeerr/omnicourses/pull/72) [`2cd352c`](https://github.com/LLaammTTeerr/omnicourses/commit/2cd352cb5c66a02eea6e63f1e6c52d300cb82348) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Add the degree audit (`GET /api/users/me/audit`): requirement coverage per group, credits, GPA per term and overall, credit-cap checks by training type, and graduation status with the conditions the data cannot check, all computed by the deterministic rule engine.

## 0.2.0

### Minor Changes

- [#14](https://github.com/LLaammTTeerr/omnicourses/pull/14) [`488aa80`](https://github.com/LLaammTTeerr/omnicourses/commit/488aa808fe38c499cf02e5442bb61d5dba9a296a) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Students can download everything OmniCourse holds about them (`GET /api/users/me/export`) and delete their account (`DELETE /api/users/me`, password required). Deletion signs them out everywhere and completes after 30 days; signing in before then cancels it.

- [#12](https://github.com/LLaammTTeerr/omnicourses/pull/12) [`1a53b41`](https://github.com/LLaammTTeerr/omnicourses/commit/1a53b413e5b71ad08b606f3dd38e8c58e8c66b21) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Add the AI gateway (`LlmService`): typed `structured()` replies and streamed `chat()` with tools through OpenRouter, a per-user daily cap, and a clear 503 `ai_unavailable` when the model can't answer.

- [#36](https://github.com/LLaammTTeerr/omnicourses/pull/36) [`38f06ac`](https://github.com/LLaammTTeerr/omnicourses/commit/38f06ac8610335dae7a69ca9234ca5fa9857c000) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Seed the APCS 2024 and 2025 curricula and the nine CLC 2025 specialisations, with their requirement groups and courses, using `npm run db:seed`.

- [#65](https://github.com/LLaammTTeerr/omnicourses/pull/65) [`9a42280`](https://github.com/LLaammTTeerr/omnicourses/commit/9a42280603ea0f48aba332649dfb50c53250ef5b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Signed-in students can read the programs, a cohort's curriculum with its requirement groups and courses, and any catalog course (`GET /api/programs`, `GET /api/programs/{program}/curricula/{cohort}`, `GET /api/courses/{code}`).

- [#54](https://github.com/LLaammTTeerr/omnicourses/pull/54) [`a8bd0c9`](https://github.com/LLaammTTeerr/omnicourses/commit/a8bd0c9830e1a166922f2ac150e8c8d2c8727cac) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Add the guides pages: anyone can browse, search and read the school-task guides in Vietnamese or English without signing in. The first four guides stay drafts until they are checked on the portals.

- [#29](https://github.com/LLaammTTeerr/omnicourses/pull/29) [`45a58e2`](https://github.com/LLaammTTeerr/omnicourses/commit/45a58e2e050819c2a55c26a3ebba54262803914d) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Students can save their transcript (`PUT /api/users/me/transcript`) and read it back (`GET /api/users/me/transcript`): course, credits, term and result (a grade, in progress, exempt, pass or fail) for each course taken, with retakes kept as separate rows.

### Patch Changes

- [#56](https://github.com/LLaammTTeerr/omnicourses/pull/56) [`2784c37`](https://github.com/LLaammTTeerr/omnicourses/commit/2784c371fc4065a4e54e39c736de1f25ab163645) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A blank or invalid `SESSION_TTL_DAYS` or `PORT` now falls back to its default (7 days, port 3000) instead of signing everyone out at once or picking a random port.

- [#59](https://github.com/LLaammTTeerr/omnicourses/pull/59) [`a7dd2c5`](https://github.com/LLaammTTeerr/omnicourses/commit/a7dd2c5e6cc18cca8bec75798d5f15000771e0fa) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The API docs now describe the sign-in token as an opaque bearer token instead of a JWT.

- [#63](https://github.com/LLaammTTeerr/omnicourses/pull/63) [`99cd0ad`](https://github.com/LLaammTTeerr/omnicourses/commit/99cd0adf39f9d75eed3e54ea4fede29743660d3f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Security pass fixes: two sign-ups with the same email now answer 409 instead of 500, the health check no longer reveals the database version, the API docs are hidden in production, and responses no longer advertise Express.

- [#62](https://github.com/LLaammTTeerr/omnicourses/pull/62) [`e47b7be`](https://github.com/LLaammTTeerr/omnicourses/commit/e47b7be5672c92749fafce9a22b43c2c3af76261) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Behind a reverse proxy, rate limits now count each visitor separately (`TRUST_PROXY`), and the API can listen on one interface only (`LISTEN_HOST`).

- [#58](https://github.com/LLaammTTeerr/omnicourses/pull/58) [`402166c`](https://github.com/LLaammTTeerr/omnicourses/commit/402166c2053c0c3de76725be8a4aa7f801fbc84e) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Internal restructuring of the account, AI gateway, guides and seed code; no API change.

- [#23](https://github.com/LLaammTTeerr/omnicourses/pull/23) [`900b1b8`](https://github.com/LLaammTTeerr/omnicourses/commit/900b1b82169686813f3a4a7e82d4a1aa4ade5f05) Thanks [@VoNguyenMinhTriet](https://github.com/VoNguyenMinhTriet)! - Created a simple schema for storing course information. No data has been added so far.
  This is still incomplete, so accesses should be via a view, so that the internals can be more easily modified.

## 0.1.0

### Minor Changes

- [#8](https://github.com/LLaammTTeerr/omnicourses/pull/8) [`c3c527c`](https://github.com/LLaammTTeerr/omnicourses/commit/c3c527c45222652d593917297bb6c1a33b37610b) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Add email and password sign-up and sign-in with rotating, revocable sessions (`/api/auth/*`, `/api/users/me`). Every API route now requires a bearer token unless marked public.
