# A clean code guide for software engineers

Pick a requirement that might change next month. Can another engineer find the decision that implements it, identify who relies on it, and show that the change works? Every answer that depends on someone's memory adds maintenance cost. This guide uses *entropy* as shorthand for the scattered rules, hidden state, and stale assumptions that create that cost.

The rules below fit a one-file script, a library, and a system with independent releases. Scale the implementation to the consequences of getting it wrong. A malformed row in a throwaway report might justify a clear error message. The same row in a resumable import also needs a decision about what has already been committed.

[Project rules](#project-rules) · [Everyday design decisions](#everyday-design-decisions) · [Worked examples](#worked-examples) · [Applications by project type](#applications-by-project-type) · [Review and upkeep](#review-and-upkeep)

## Project rules

These nine rules can be copied into a repository's contributor guide or coding instructions.

1. **Describe the observable behavior.** State what a caller or user can rely on, including the boundary case that could change the answer. For a bug fix, identify an input that demonstrates the defect.
2. **Give each rule an authoritative home.** Put a decision where a maintainer would look for it. Have every path that promises the same behavior use that decision or verify its agreement with it. Keep independently changing policies separate.
3. **Make the code readable at the point of use.** Use the project's domain vocabulary, name units and meaningful states, and write control flow a reader can follow in execution order.
4. **Choose the simplest design that satisfies the actual constraints.** Reuse an existing implementation when its contract fits. Introduce an abstraction when you can name the invariant it protects, the detail it hides, or the real variation it serves.
5. **Make dependencies, effects, and ownership visible.** A caller should be able to discover what an operation reads or changes, which inputs affect its answer, and who releases any resource it acquires.
6. **Keep state valid across success and failure.** Enforce invariants where state changes. Decide what remains true after invalid input, interruption, concurrent access, or a repeated request whenever the operation permits those conditions.
7. **Account for existing consumers and data.** Preserve published behavior through internal changes. For intentional changes, identify who must migrate, what old data means, and how both sides will work during the transition.
8. **Verify the promise through a realistic entry point.** Choose the smallest reproducible check that would catch a plausible mistake. Exercise the actual boundary when correctness depends on storage, rendering, a compiler, or an external contract.
9. **Leave the next change easier to make.** Keep the diff focused, update affected examples and instructions, and remove obsolete paths once their obligations end. Record the reason for surprising constraints close to the decision they explain.

## Everyday design decisions

### Names, functions, and control flow

Read a few call sites before settling on a name or signature. At `schedule(job, 3, True)`, a reader has to guess whether `3` means seconds, retries, or total attempts. A call such as `schedule(job, max_attempts=3, run_immediately=True)` makes the choice reviewable. Here three total attempts allow two retries after the first run. Where the language lacks named arguments, an options value or two well-named operations can convey the same meaning.

Keep related steps visible together. A parser loop can be easier to understand in one function because the cursor, exit condition, and error position are all in view. Extract a step when its name expresses a meaningful decision or its contract lets the reader set those details aside. Function length can flag a difficult passage. Trace the variables a reader must hold in mind before deciding where to split it.

Use a guard clause when it disposes of an exceptional case and leaves the normal path easy to follow. Where outcomes are mutually exclusive, represent them explicitly. A file picker can be idle, reading, ready with a file, or failed with a reason. If a failed refresh can keep old data on screen, model the retained data as well. Let the real states determine the representation.

### Modules, objects, and abstraction

Start a module around a decision it can hide from callers. A file-format reader can own byte order and offsets while exposing records. Its callers can then survive a layout change. For an object, keep operations that must uphold the same invariant beside the state they control. A reservation with a fixed capacity is easier to protect when every adjustment goes through its reservation operation. [David Parnas on module boundaries](https://doi.org/10.1145/361598.361623)

| Principle | When it earns its place | How to apply it |
| --- | --- | --- |
| DRY, or Don't Repeat Yourself | Two paths implement the same product decision. | Ask whether one requirement change should update both paths together. Share that rule. Two unrelated settings that happen to equal 30 can keep distinct names and owners. |
| KISS and YAGNI | A proposal introduces a plugin, service, or configuration option for a hypothetical user. | Ship the smallest design that meets the known constraints. A second real format, an independently released consumer, or a known hardware target can justify an extension point today. |
| Single responsibility and cohesion | Presentation edits keep risking changes to a calculation. | Give the calculation an owner and let the presenter consume its result. Keep steps that always have to agree close enough to examine together. |
| Encapsulation and information hiding | Callers know table columns, encoding details, or the call sequence needed to keep state valid. | Offer an operation in the caller's vocabulary, such as `reserve_seat`. Put the consistency mechanism inside that operation. |
| Open/closed principle | Adding each supported format repeatedly changes a stable processing pipeline. | Give formats a small parsing contract if the pipeline genuinely treats their results alike. An explicit branch remains reasonable for a small, fixed set. |
| Liskov substitution | Several implementations promise to work through the same interface. | Run the same behavioral examples against each, including ordering, absence, and errors the caller relies on. Narrow the promise if an implementation cannot honor it. |
| Interface segregation and dependency inversion | A calculation imports an entire database SDK to read one value. | Pass the value when the caller already has it. When the calculation needs live access, depend on the narrow capability it uses. Keep database-specific types at the integration boundary. |
| Composition and inheritance | Several components need the same behavior. | Compose a formatter or policy when it can vary independently. Introduce a subtype when callers can rely on the full parent contract. |

A shared helper that gains a flag for every caller is worth reopening. Write down the promise each caller actually needs. Moving the divergent branches back to their callers can reveal a much smaller piece that all of them genuinely share. [Sandi Metz on recognizing a wrong abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)

Sometimes two implementations must agree across languages or deployment boundaries. A file format can have one authoritative specification, a reader in C++, and another in TypeScript. Maintain a shared set of input files with independently specified expected records. Both readers can follow their language's conventions while the fixtures expose disagreements.

### State, failures, and dependencies

| Design question | Practical default |
| --- | --- |
| Who owns this fact? | Choose an authoritative value and derive the others when practical. If a cached copy is necessary, define how fresh it must be, what invalidates it, and what happens while it is stale. |
| Where does input become trustworthy? | Parse external representations where they enter. Check domain invariants at the operation that changes state. A UI can give immediate validation feedback while the service independently enforces its permission and data rules. |
| What does failure tell the caller? | Distinguish absence, invalid input, and an unavailable dependency when the caller can act differently. Preserve the underlying cause for diagnosis. Report at the boundary that can add context or take action. |
| Which dependencies affect the answer? | Capture time, randomness, configuration, or I/O explicitly where their variation matters. Pass a receipt timestamp into a deadline calculation. Keep platform-specific clock setup at the edge. |
| Who closes or cancels the work? | Keep resource acquisition close to guaranteed cleanup using the language's scope or lifecycle mechanism. If ownership transfers, state who closes the file, cancels the timer, or releases the buffer. |
| Is a new dependency worth carrying? | Check what the standard library and project already provide. For a new package, weigh the implementation it replaces against its maintenance, upgrade, runtime, and distribution costs. |

Choose diagnostic fields while designing the failure path. An import error with a run ID, row number, and invalid field gives an operator a place to start. Keep tokens, credentials, and sensitive payloads out of ordinary logs. [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)

### When two principles pull in different directions

First rule out designs that break a promised behavior, data invariant, or resource budget. Among the viable designs, rehearse one likely future edit and choose the version that makes it easiest to find, implement, and verify. If both designs fare equally well, follow the existing project convention and favor the choice that costs less to reverse.

For example, a parser may need a less readable loop to meet a device's memory ceiling. Measure peak memory with the largest supported input, keep the optimized loop behind the existing parsing interface, and run the same format fixtures against it. A short comment can then explain the allocation the loop avoids and the measurement that justified the change.

## Worked examples

### One deadline shared by two entry points

A contest accepts submissions **strictly before** the closing instant. The web handler currently uses `received_at_ms <= closes_at_ms`. The bulk importer uses `received_at_ms < closes_at_ms`. Both look plausible in isolation. They disagree for exactly the input most likely to prompt an appeal.

Let the contest rule own that comparison. Each entry point supplies the original trusted receipt time in Unix milliseconds. Reading the current clock during import would change the fate of a submission that arrived on time.

```python
def is_submission_on_time(*, received_at_ms: int, closes_at_ms: int) -> bool:
    return received_at_ms < closes_at_ms


assert is_submission_on_time(received_at_ms=99, closes_at_ms=100)
assert not is_submission_on_time(received_at_ms=100, closes_at_ms=100)
assert not is_submission_on_time(received_at_ms=101, closes_at_ms=100)
```

The middle example catches the original disagreement. Exercise both entry points with a receipt at the deadline, then replay a receipt from millisecond 99 at millisecond 101. It still qualifies. This second check catches an importer using processing time even if its comparison is correct. Adopting the rule changes the web handler's previous result, so describe the fix explicitly. If historical contests published a different cutoff, preserve their policy when replaying their submissions.

### A one-file CSV converter

A local script converts one CSV into a named output file. A reasonable contract is that malformed input reports the row and field, returns a failure status, and preserves the last successful output. The implementation can remain one file. Parse and write to a temporary file in the destination directory, close it, then publish it using the platform's same-filesystem atomic replacement facility where supported. Clean up the temporary file on ordinary failure.

To verify the hard part, start with a known destination, feed the converter one valid row followed by a malformed row, and compare the destination with the original. Run a valid fixture as well. If the tool only streams to standard output, document that a failure can leave a partial stream and give callers a reliable failure status. That different promise permits a simpler implementation.

### A public SDK changes timeout units

An SDK's `timeout` option is measured in seconds. Users now need a 250-millisecond timeout. Silently changing the meaning of `timeout=2` would make existing calls behave differently even though they still compile.

1. Add an explicitly named `timeout_ms` option. Reject calls that supply both options and name both in the error.
2. Normalize either input to one internal duration at the entry point. Preserve the existing default and any special meaning of zero. If settings are stored on disk, keep reading the old representation.
3. Check an existing call with `timeout=2` produces 2,000 ms, a new call with `timeout_ms=250` produces 250 ms, and omitting both preserves the previous behavior. Keep cases for zero and conflicting inputs.
4. Update examples to the new form. Retire the old option when the published support policy permits it. If all callers are private and ship together, a coordinated change and a single verification run may be sufficient.

If old binaries also read the stored settings, consider the writer as well. A reader that understands only whole seconds cannot represent 250 ms. Enable subsecond writes after the relevant readers support them, or write a versioned format for compatible readers. This staged approach also applies to event schemas and database columns. [Danilo Sato on parallel change](https://martinfowler.com/bliki/ParallelChange.html)

### A worker that can receive the same job twice

A worker imports one record per message. Each message has a stable source identity. The service promises that redelivering the same record creates one local result. Consider the crash **after the database commits and before the worker acknowledges the message**. A retry loop alone leaves the outcome ambiguous.

Use a storage-enforced unique key such as `(import_id, source_row_id)` when that pair identifies one logical record. Commit the effect and its processing record atomically, or let the result itself serve as the processing record. Acknowledge after commit. For a valid duplicate, recognize the committed result and acknowledge the delivery. Retain that identity for the promised replay window. Reuse of the key with different contents can be a conflict in an immutable import. Verify simultaneous deliveries and a restart immediately after commit. Both should leave one correct result. [AWS Builders' Library on idempotent operations](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)

If the same operation must notify another system, the local transaction can record the outgoing message alongside the result. A dispatcher then delivers it. Delivery can repeat after a dispatcher crash, so establish a deduplication contract with the receiver or define how an uncertain delivery is reconciled. [AWS guidance on the transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## Applications by project type

| Where you are working | Decision that needs an owner | Check that exposes a real mistake |
| --- | --- | --- |
| Web, desktop, or mobile UI | The screen owns which request may update the current selection and which loading, error, and empty states users see. | Select A, then B. Resolve A last. The screen must still show B. Exercise the interaction with the supported keyboard or accessibility path as well. |
| Backend API | The operation that changes a record owns the permission check. The client can use the same policy to guide the UI. | Call the operation as a user who lacks permission. Check the response and the stored record. [OWASP on access control](https://owasp.org/Top10/2021/A01_2021-Broken_Access_Control/) |
| SDK, library, or CLI | The public contract includes defaults, units, errors, exit status, and output formats consumers parse. | Run a small existing consumer or shell pipeline against the new release and check its observable result. |
| Database migration or data pipeline | The migration defines what old rows mean, which writer owns updates, and where an interrupted run resumes. | Migrate a representative old fixture twice. Interrupt a batch and resume it. If live writers overlap, verify a backfill preserves a newer write. |
| Build system or infrastructure | Version-controlled inputs describe the intended result. Keep environment-specific values at the boundary. | Build from a clean checkout. For declarative infrastructure, inspect a second plan after apply in a disposable environment for unexpected changes. |
| Notebook or ML workflow | Inputs, preprocessing, splits, parameters, and randomness that affect the result are discoverable. | Run from a fresh process on a small fixed input. Check a meaningful output with a justified tolerance where computation is nondeterministic. |
| Embedded, real-time, or performance-sensitive code | The relevant device, load, memory ceiling, or deadline is part of the contract. | Compare representative and worst-case workloads on the intended target. For hard deadlines, include the timing analysis the system requires. |
| Smart contract or other persistent state machine | Each transition owns its authorization, units, rounding, and state invariants. | For a distribution rule, check that allocations plus the defined remainder equal the input. Include zero, rounding boundaries, and old state for supported upgrades. |
| Generated code or multi-package project | A schema or generator owns derived representations. Each independently released consumer owns its compatibility promise. | Regenerate from a clean checkout, check for unexpected differences, and exercise a supported consumer against the result. |

## Review and upkeep

### Choose evidence that matches the risk

| If the main risk is… | Prefer this evidence |
| --- | --- |
| A comparison, formula, or state transition is wrong | A small table of examples with independently chosen expected results. For a broad input space, add an invariant such as `decode(encode(x)) == x` and a known external example to catch matching mistakes in both directions. |
| Components disagree about a contract | A contract or integration check using the real serializer, database constraint, file reader, or supported consumer involved. |
| Individual parts pass while a workflow fails | A test through the normal user or program entry point, observing the result a caller would see. |
| Code is changing in an unfamiliar legacy area | Capture representative current behavior, then add a separate failing case for the intended change. Confirm which observed quirks callers actually depend on. |
| A faster implementation is harder to read | Record the budget and a baseline on a representative workload. Compare the candidate and keep a simple correctness reference or shared set of expected answers. |

Keep expected values independent of the implementation under test. A test that calls the production pricing function to compute its own expected total can agree with the same bug twice. Assert an interaction when the interaction itself is promised, such as sending one notification. Prefer visible outcomes for implementation details that may legitimately change. [Erik Kuefler on maintainable unit tests](https://abseil.io/resources/swe-book/html/ch12.html)

### Review a change

- **What behavior changes?** Give one input whose observable result distinguishes the intended behavior from a plausible mistake.
- **Where does the decision live?** If the requirement changes again, can the next engineer find every entry point affected?
- **Can a reader follow the normal path?** Identify who owns the important state changes and what detail each new layer lets callers ignore.
- **Where can the work stop halfway?** Explain what a caller observes and who owns cleanup or recovery.
- **Who already relies on this?** Check an existing caller, stored record, or deployed version that could see different behavior.
- **What evidence would catch a regression?** Make the relevant check reproducible from the project's documented setup.
- **What needs updating or retiring?** Check examples, defaults, and operating instructions. Give a long-lived workaround an owner and a concrete removal condition.

Distinguish a correctness problem from a style preference in review. “This importer uses the processing time. A submission received before closing can be rejected when replayed tomorrow” gives the author something to reproduce. Put agreed mechanical checks such as formatting, compilation, and fast tests behind a documented command that runs locally and in CI when available. A focused change can improve a difficult module while leaving unrelated cleanup for its own review. [Google's code review standard](https://google.github.io/eng-practices/review/reviewer/standard.html)

### Find the next maintenance problem worth fixing

Look at a recent bug fix or small feature that took unexpectedly long. Follow its diff and review discussion. Did engineers edit the same decision in three modules, reconstruct hidden setup, or debate whether an old flag could be removed? Pick the source of that delay and make one concrete improvement. A code edit, a test, and a documentation update can be a healthy coordinated change. Three independent edits to redefine the same deadline deserve investigation.

Reserve longer-lived exceptions for constraints someone can explain. For example, “Import owns the legacy timestamp reader while the archive still contains version 1 exports. Remove it after the inventory reaches zero and the supported restore window closes.” That gives a future maintainer a reason to keep the code today and evidence for deleting it later.
