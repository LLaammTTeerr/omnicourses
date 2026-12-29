# Class model

- Drawn from the code on `main` on 15 November 2026 (commit `47e4ba3`), not from the UI prototypes or the use-case specifications, and synchronized through 27 November 2026 (`academic-calendar`, `notifications`, `sharing`, `ProgramAdminController`, `CsvImportController`, the `RESTRICT` foreign-key rules on requirement groups, and the single-page app's `admin/`, `notifications/`, `sharing/` and `privacy/` modules). Every class, attribute, relation and method below exists in `src/`; each diagram names its source files.
- Where the built code differs from a use-case specification, the code is drawn and the difference is listed in [Design vs. use-case specification differences](design-differences.md).
- Level: this is the fourth C4 level (code) under the [software architecture document](architecture.md). The matching behaviour is in the [sequence diagrams](sequence-diagrams/README.md).

Contents: [1. Persistent domain model](#1-persistent-domain-model) · [2. Rule engine](#2-rule-engine) · [3. Services and controllers](#3-services-and-controllers) · [4. Single-page app modules](#4-single-page-app-modules) · [5. Features and decisions](#5-features-and-decisions)

Notation: the diagrams are Mermaid class diagrams, which GitHub renders. `?` after a type means the value may be null. An arrow from A to B with `1` and `0..*` reads "each A row references one B; a B has any number of A". The word after the colon is the foreign-key column and its delete rule.

## 1. Persistent domain model

Every table is a TypeORM entity; `synchronize` is off and the schema is made by the migrations in `src/backend/src/database/migrations/`. Attribute names are the entity's property names (the column is the same name in snake_case). `createdAt` and `updatedAt` are left out of the drawings: every entity has `createdAt` except `PlanPlacement`, `ProgramAdminGrant`, `GlobalAdminGrant` and `GuideText`, and the tables with `updatedAt` are `users`, `programs`, `curriculums`, `requirement_groups`, `courses`, `combined_minimums`, `course_prerequisite_lists`, `plans`, `onboarding_answers`, `guide_texts` and `academic_calendar`.

### 1.1 Users, sessions and the student record

Sources: `users/user.entity.ts`, `auth/session.entity.ts`, `onboarding/onboarding-answers.entity.ts`, `transcript/transcript-row.entity.ts`, `ai/ai-usage.entity.ts`; migrations `create-users-and-sessions`, `add-users-deletion-requested-at`, `add-users-student-id-and-class-name`, `create-onboarding-answers`, `create-transcript-rows`, `create-ai-usage`.

```mermaid
classDiagram
    direction LR
    class User {
        id : uuid PK
        email : varchar 254, unique, lowercased
        passwordHash : text? credential
        displayName : varchar 100
        studentId : varchar 8? 8 digits
        className : varchar 32?
        googleSub : varchar 255? unique, credential
        emailVerifiedAt : timestamptz?
        consentAt : timestamptz
        deletionRequestedAt : timestamptz?
        purgeAfter : timestamptz?
    }
    class Session {
        id : uuid PK
        userId : uuid FK
        tokenHash : char 64, unique, credential
        previousTokenHash : char 64?, credential
        userAgent : varchar 512?
        rotatedAt : timestamptz?
        expiresAt : timestamptz
        revokedAt : timestamptz?
    }
    class OnboardingAnswers {
        userId : uuid PK, FK
        programCode : varchar 50?
        cohortYear : smallint?
        targetGraduationTermYear : smallint?
        targetGraduationTermNumber : smallint?
        creditsPerTerm : integer?
        internshipTermYear : smallint?
        internshipTermNumber : smallint?
        noInternshipPlanned : boolean
        finishedAt : timestamptz?
    }
    class TranscriptRow {
        id : uuid PK
        userId : uuid FK
        courseCode : varchar 20
        courseName : varchar 255
        credits : smallint
        result : TranscriptResult
        grade : numeric 3,1 ?
        termYear : smallint
        termNumber : smallint
    }
    class AiUsage {
        id : uuid PK
        userId : uuid FK
        feature : varchar 50
        model : varchar 100
        inputTokens : integer
        outputTokens : integer
        latencyMs : integer
        succeeded : boolean
    }
    class TranscriptResult {
        <<enumeration>>
        graded
        in_progress
        exempt
        pass
        fail
    }
    Session "0..*" --> "1" User : user_id CASCADE
    OnboardingAnswers "0..1" --> "1" User : user_id CASCADE
    TranscriptRow "0..*" --> "1" User : user_id CASCADE
    AiUsage "0..*" --> "1" User : user_id CASCADE
    TranscriptRow ..> TranscriptResult
```

- `users` has a check that `deletion_requested_at` and `purge_after` are set and cleared together (`ck_users_deletion_pending`).
- Credential columns (`passwordHash`, `googleSub`, `tokenHash`) are named here and never read into a response: the account export leaves out every column whose name ends in `_hash`, `_token`, `_secret`, `_key`, `_password`, `_sub`, `_salt` or `_seed`, in snake_case or camelCase (`account/account-export.ts`, `isSecretColumn`). The session token itself is never stored, only its SHA-256.
- `TranscriptRow.courseCode` and `OnboardingAnswers.programCode` are plain values with no foreign key to `courses` or `programs`: a transcript may name a course the catalog does not have ([ADR 0007](adr/0007-transcript.md)).
- `AiUsage` has no `@ManyToOne` in the entity; its foreign key and `ON DELETE CASCADE` are in the `create-ai-usage` migration. Its rows hold no prompt or reply ([ADR 0003](adr/0003-language-model-scope.md)).

### 1.2 Curriculum, course catalog, prerequisites and offering terms

Sources: `curriculum/*.entity.ts`, `curriculum/course-rules.entities.ts`; migrations `create-curriculum-course-schema`, `create-curriculum-admin`, `add-audit-rules-to-curriculum`.

```mermaid
classDiagram
    class Program {
        id : uuid PK
        code : varchar 50, unique
        nameVi : varchar 255
        nameEn : varchar 255?
        faculty : varchar 100?
        trainingType : TrainingType?
    }
    class Curriculum {
        id : uuid PK
        programId : uuid FK
        cohortYear : integer 2000..2100
        code : varchar 50
        nameVi : varchar 255
        nameEn : varchar 255?
        language : varchar 10?
        totalCreditsMin : integer?
    }
    class RequirementGroup {
        id : uuid PK
        curriculumId : uuid FK
        name : varchar 255
        kind : RequirementGroupKind
        officialNotes : text?
        creditsTotal : integer?
        creditsTotalMin : integer?
    }
    class RequirementGroupCourse {
        requirementGroupId : uuid PK, FK
        courseCode : varchar 20 PK, FK
        countsTowardTotal : boolean
        countsTowardGpa : boolean
    }
    class Course {
        code : varchar 20 PK
        nameVi : varchar 255
        nameEn : varchar 255?
        credits : integer above 0
        theoryPeriods : integer?
        labPeriods : integer?
        exercisePeriods : integer?
        projectPeriods : integer?
    }
    class CombinedMinimum {
        id : uuid PK
        curriculumId : uuid FK
        name : varchar 255
        creditsMin : integer above 0
        officialNotes : text?
    }
    class CombinedMinimumGroup {
        combinedMinimumId : uuid PK, FK
        requirementGroupId : uuid PK, FK
    }
    class RequirementGroupOverflow {
        fromGroupId : uuid PK, FK
        toGroupId : uuid FK
    }
    class CoursePrerequisiteList {
        curriculumId : uuid PK, FK
        courseCode : varchar 20 PK, FK
    }
    class CoursePrerequisite {
        curriculumId : uuid PK, FK
        courseCode : varchar 20 PK, FK
        prerequisiteCode : varchar 20 PK, FK
    }
    class CourseOfferingTerm {
        curriculumId : uuid PK, FK
        courseCode : varchar 20 PK, FK
        termNumber : smallint PK, 1..3
    }
    Curriculum "0..*" --> "1" Program : program_id RESTRICT
    RequirementGroup "0..*" --> "1" Curriculum : curriculum_id CASCADE
    RequirementGroupCourse "0..*" --> "1" RequirementGroup : requirement_group_id CASCADE
    RequirementGroupCourse "0..*" --> "1" Course : course_code RESTRICT
    CombinedMinimum "0..*" --> "1" Curriculum : curriculum_id CASCADE
    CombinedMinimumGroup "1..*" --> "1" CombinedMinimum : combined_minimum_id CASCADE
    CombinedMinimumGroup "0..*" --> "1" RequirementGroup : requirement_group_id RESTRICT
    RequirementGroupOverflow "0..1" --> "1" RequirementGroup : from_group_id RESTRICT
    RequirementGroupOverflow "0..*" --> "1" RequirementGroup : to_group_id RESTRICT
    CoursePrerequisiteList "0..*" --> "1" Curriculum : curriculum_id CASCADE
    CoursePrerequisiteList "0..*" --> "1" Course : course_code RESTRICT
    CoursePrerequisite "0..*" --> "1" CoursePrerequisiteList : curriculum_id, course_code CASCADE
    CoursePrerequisite "0..*" --> "1" Course : prerequisite_code RESTRICT
    CourseOfferingTerm "0..*" --> "1" Curriculum : curriculum_id CASCADE
    CourseOfferingTerm "0..*" --> "1" Course : course_code RESTRICT
```

- `TrainingType` is `advanced`, `joint`, `high_quality` or `standard` (`TRAINING_TYPES`, `curriculum-rules.ts`); `RequirementGroupKind` is `compulsory` or `elective` (`REQUIREMENT_GROUP_KINDS`, `curriculum-rules.ts`). Both are held by check constraints, not PostgreSQL enums.
- Uniqueness: one curriculum per program and cohort (`uq_curriculums_program_cohort`); a requirement group's name and a combined minimum's name are unique in their curriculum.
- The course catalog is shared: a `Course` belongs to no curriculum, and `RequirementGroupCourse` links it into each one ([ADR 0005](adr/0005-curriculum-cohort-and-course-catalog.md)). The catalog side of every link is `RESTRICT`, so a course in use cannot be deleted.
- A `CoursePrerequisiteList` row with no `CoursePrerequisite` rows means "recorded as having no prerequisite"; no list row means "not recorded". The rule engine keeps the two apart ([ADR 0011](adr/0011-curriculum-administration.md)). A check forbids a course being its own prerequisite.
- `RequirementGroupOverflow`: a group sends its credits beyond its own minimum to at most one other group (its primary key is `fromGroupId`), never to itself ([ADR 0013](adr/0013-rule-engine-and-degree-audit.md)).
- The multiplicity `1..*` on `CombinedMinimumGroup` is what the seed writes; the schema itself allows zero.
- A curriculum has any number of `CourseOfferingTerm` rows: one per course and term (the primary key is `curriculum_id`, `course_code`, `term_number`), and none until an administrator records them (the seed writes none). The limit of 1 to 3 rows is per course within a curriculum: `term_number` is 1, 2 or 3 (`ck_course_offering_terms_term_number`), and the admin route takes at least one term (`SetOfferingTermsDto`). Neither arrow can show that limit.

### 1.3 Administration grants

Sources: `admin-access/admin-grant.entities.ts`; migration `create-curriculum-admin`.

```mermaid
classDiagram
    direction LR
    class User {
        id : uuid PK
    }
    class Program {
        id : uuid PK
    }
    class ProgramAdminGrant {
        userId : uuid PK, FK
        programId : uuid PK, FK
        grantedAt : timestamptz
        grantedBy : uuid? FK
    }
    class GlobalAdminGrant {
        userId : uuid PK, FK
        permission : GlobalPermission PK
        grantedAt : timestamptz
        grantedBy : uuid? FK
    }
    class GlobalPermission {
        <<enumeration>>
        catalog_maintainer
        access_manager
    }
    ProgramAdminGrant "0..*" --> "1" User : user_id CASCADE
    ProgramAdminGrant "0..*" --> "1" Program : program_id RESTRICT
    ProgramAdminGrant "0..*" --> "0..1" User : granted_by SET NULL
    GlobalAdminGrant "0..2" --> "1" User : user_id CASCADE
    GlobalAdminGrant "0..*" --> "0..1" User : granted_by SET NULL
    GlobalAdminGrant ..> GlobalPermission
```

A program administrator is a user with a `ProgramAdminGrant` for that program; a catalog maintainer and an access manager are users with the matching `GlobalAdminGrant`. No grant implies another (`missingPermission` in `admin-access/grants.ts`). `granted_by` is `SET NULL` because the row belongs to the recipient, not to the granter ([ADR 0004](adr/0004-account-export-and-deletion.md)).

### 1.4 Plans

Sources: `plans/plan.entity.ts`, `plans/plan-placement.entity.ts`; migration `create-plans`. `PlanShare` was added on 25 November 2026 from `sharing/plan-share.entity.ts`; migration `create-plan-shares`.

```mermaid
classDiagram
    direction LR
    class User {
        id : uuid PK
    }
    class Curriculum {
        id : uuid PK
    }
    class RequirementGroup {
        id : uuid PK
    }
    class Plan {
        id : uuid PK
        userId : uuid FK
        curriculumId : uuid FK
        name : varchar 100, not blank
    }
    class PlanPlacement {
        id : uuid PK
        planId : uuid FK
        userId : uuid FK
        termYear : smallint 2000..2100
        termNumber : smallint 1..3
        position : smallint from 0
        courseCode : varchar 20?
        requirementGroupId : uuid? FK
        slotCredits : smallint? 1..30
    }
    class PlanShare {
        id : uuid PK
        planId : uuid FK, unique
        userId : uuid FK
        shareToken : varchar 43, unique
        showName : boolean = false
        showTranscriptChecks : boolean = false
    }
    Plan "0..*" --> "1" User : user_id CASCADE
    Plan "0..*" --> "1" Curriculum : curriculum_id RESTRICT
    PlanPlacement "0..*" --> "1" Plan : plan_id, user_id CASCADE
    PlanPlacement "0..*" --> "1" User : user_id CASCADE
    PlanPlacement "0..*" --> "0..1" RequirementGroup : requirement_group_id RESTRICT
    PlanShare "0..1" --> "1" Plan : plan_id, user_id CASCADE
    PlanShare "0..*" --> "1" User : user_id CASCADE
```

- A placement is either a course (`courseCode` set) or a slot that holds credits for a requirement group until a course is chosen (`requirementGroupId` and `slotCredits` set); checks `ck_plan_placements_course_or_slot` and `ck_plan_placements_slot_credits` allow exactly one of the two.
- `position` is the order inside a term, unique per plan and term; a course is placed at most once in a plan (partial unique index `uq_plan_placements_course`).
- `PlanPlacement` carries its own `userId`, and its key to `plans` is the pair (`plan_id`, `user_id`), so a placement can never belong to another student's plan and the account export finds the rows directly ([ADR 0004](adr/0004-account-export-and-deletion.md), [ADR 0014](adr/0014-plan-model.md)).
- `PlanPlacement.courseCode` has no foreign key to `courses`; `PlansService.checkBoard` checks the code against the catalog on every save.
- `Plan.curriculumId` is `RESTRICT`: a plan keeps the curriculum it was made against.
- `PlanShare` is the live link of a shared plan (UC-09, [ADR 0010](adr/0010-public-pages-and-guide-content.md)): at most one row per plan, and no row means "not shared", because stopping a link deletes its row. Its key to `plans` is the pair (`plan_id`, `user_id`), like a placement's. `shareToken` is 32 random bytes in base64url; its column name ends in `_token`, so the account export never selects it. `showName` and `showTranscriptChecks` are the owner's two choices for the link, both off unless the owner turns them on: the display name, and the checks the rule engine decides from the owner's transcript.

### 1.5 Guides

Sources: `guides/guide.entity.ts`, `guides/guide-text.entity.ts`, `guides/guide-file.ts`; migration `create-guides`.

```mermaid
classDiagram
    direction LR
    class Guide {
        id : varchar 64 PK
        group : GuideGroup
    }
    class GuideText {
        guideId : varchar 64 PK, FK
        lang : GuideLang PK
        status : published or withdrawn
        version : integer
        changeNote : text
        lastCheckedOn : date
        lastCheckedBy : varchar 100
        title : varchar 200
        keywords : text array
        content : GuideContent jsonb
        contentHash : char 64
    }
    class GuideContent {
        <<interface>>
        summary : string
        when : text and announcement link
        appliesTo : string
        portal : name, url, account
        prepare : items?
        steps : items
        notes : items with source?
        citations : GuideCitation list?
        ifPortalDown : string?
        related : GuideLink list?
        portals : list?
    }
    GuideText "1..2" --> "1" Guide : guide_id CASCADE
    GuideText *-- GuideContent : content
```

A guide has one text per language (`vi`, `en`). Guide texts are written as files in `guides/content/` and stored by the seed (`seed-guides.ts`); a draft is never stored, so the stored status is `published` or `withdrawn` ([ADR 0010](adr/0010-public-pages-and-guide-content.md)). `contentHash` is a digest of the text for the seed's version check, not a credential. No guide table references `users`.

### 1.6 Academic calendar

Sources: `academic-calendar/academic-calendar-event.entity.ts`; migration `create-academic-calendar` ([ADR 0017](adr/0017-academic-calendar.md)).

```mermaid
classDiagram
    direction LR
    class User {
        id : uuid PK
    }
    class Program {
        id : uuid PK
    }
    class AcademicCalendarEvent {
        id : uuid PK
        programId : uuid FK
        academicYear : smallint 2000..2100
        term : smallint? 1..3
        kind : CalendarEventKind
        startsOn : date
        endsOn : date, not before startsOn
        title : varchar 255
        titleEn : varchar 255?
        sourceUrl : varchar 2048? https only
        notes : text?
        createdBy : uuid? FK
        updatedBy : uuid? FK
    }
    class CalendarEventKind {
        <<enumeration>>
        term_start
        term_end
        registration
        add_drop
        exam_period
        holiday
        other
    }
    AcademicCalendarEvent "0..*" --> "1" Program : program_id RESTRICT
    AcademicCalendarEvent "0..*" --> "0..1" User : created_by SET NULL
    AcademicCalendarEvent "0..*" --> "0..1" User : updated_by SET NULL
    AcademicCalendarEvent ..> CalendarEventKind
```

- The table is `academic_calendar`. One row is one school date of one program: a single day (`endsOn` equals `startsOn`) or a window of days, both inclusive. `term` is null for a date of the whole academic year; `academicYear` 2026 is 2026–2027 ([ADR 0009](adr/0009-term-encoding.md)).
- Checks: `ck_academic_calendar_kind` (the seven kinds), `ck_academic_calendar_term` (1, 2 or 3), `ck_academic_calendar_academic_year` (2000 to 2100), `ck_academic_calendar_range` (`ends_on >= starts_on`) and `ck_academic_calendar_source_url` (`source_url LIKE 'https://%'`). The index `ix_academic_calendar_program_starts_on` is on (`program_id`, `starts_on`).
- The dates are shared data of a program, not a student's record, so the table has no `user_id`. `created_by` and `updated_by` name the administrator who wrote the row. They are `ON DELETE SET NULL`, so purging that administrator's account keeps the dates for everyone else, and the account export does not read them ([ADR 0004](adr/0004-account-export-and-deletion.md)). The API never returns them.
- `program_id` is `RESTRICT`, like curricula and program grants: shared academic data is never deleted as a side effect.
- `startsOn` and `endsOn` are `date` columns, read as `YYYY-MM-DD` strings, never as a timestamp.
- Nothing is seeded, and no rule-engine function reads this table.

### 1.7 Delete rules in one table

| When this row is deleted | These rows go with it (`CASCADE`) | The delete is refused while these exist (`RESTRICT`) | These rows stay, with the column cleared (`SET NULL`) |
| --- | --- | --- | --- |
| `User` | `Session`, `OnboardingAnswers`, `TranscriptRow`, `AiUsage`, `Plan`, `PlanPlacement`, `PlanShare`, `Notification`, `ProgramAdminGrant` and `GlobalAdminGrant` the user holds | none | grants the user gave (`granted_by`); `AcademicCalendarEvent` rows the user created or last changed (`created_by`, `updated_by`) |
| `Program` | none | `Curriculum`, `ProgramAdminGrant`, `AcademicCalendarEvent` | none |
| `Curriculum` | `RequirementGroup`, `CombinedMinimum`, `CoursePrerequisiteList`, `CourseOfferingTerm` | `Plan` | none |
| `RequirementGroup` | `RequirementGroupCourse` | `PlanPlacement` slots; `CombinedMinimumGroup` (`combined_minimum_groups_requirement_group_id_fkey`); `RequirementGroupOverflow` (`requirement_group_overflows_from_group_id_fkey`, `requirement_group_overflows_to_group_id_fkey`) | none |
| `Course` | none | `RequirementGroupCourse`, `CoursePrerequisiteList`, `CoursePrerequisite`, `CourseOfferingTerm` | none |
| `Plan` | `PlanPlacement`, `PlanShare` | none | none |
| `Guide` | `GuideText` | none | none |

The account purge relies on the first row: one `DELETE FROM users` removes everything the student owns ([ADR 0004](adr/0004-account-export-and-deletion.md); `src/backend/test/account.e2e-spec.ts`, with the rules in `user-table-rules.ts`, fails on a table that would escape it).

Deleting an `AcademicCalendarEvent` deletes no `Notification` and clears nothing in one: the two tables have no foreign key between them (§1.8).

### 1.8 Notification inbox

Sources: `notifications/notification.entity.ts`, `notifications/notification-kinds.ts`; migration `create-notifications` ([ADR 0018](adr/0018-notification-inbox.md)).

```mermaid
classDiagram
    direction LR
    class User {
        id : uuid PK
    }
    class Notification {
        id : uuid PK
        userId : uuid FK
        kind : NotificationKind
        calendarEventId : uuid? no foreign key
        programCode : varchar 50?
        academicYear : smallint?
        term : smallint?
        startsOn : date?
        endsOn : date?
        title : varchar 255?
        titleEn : varchar 255?
        readAt : timestamptz?
    }
    class NotificationKind {
        <<enumeration>>
        registration_soon
        registration_open
        term_start
        transcript_changed
    }
    Notification "0..*" --> "1" User : user_id CASCADE
    Notification ..> NotificationKind
```

- The table is `notifications`. One row is one notification of one student. `user_id` is `ON DELETE CASCADE`, so the account export reads the rows and the purge deletes them ([ADR 0004](adr/0004-account-export-and-deletion.md)).
- `calendarEventId` holds the ID of the `AcademicCalendarEvent` (§1.6) that the notification announces. It has no foreign key on purpose: the notification stays when an administrator deletes the school date. `programCode`, `academicYear`, `term`, `startsOn`, `endsOn`, `title` and `titleEn` are a copy of that date, taken when the notification is made and never updated.
- `uq_notifications_user_event_kind` is unique on (`user_id`, `calendar_event_id`, `kind`): a student gets each notification of a school date once, also when the date moves. A `transcript_changed` row has no school date, and PostgreSQL treats NULLs as distinct, so the key does not limit it.
- Checks: `ck_notifications_kind` (the four kinds), `ck_notifications_event` (`calendar_event_id` is NULL exactly for `transcript_changed`) and `ck_notifications_snapshot` (the copy is all set, except the optional `term` and `title_en`, with a school date, and all NULL without one). The index `ix_notifications_user_created` is on (`user_id`, `created_at`, `id`).
- A row holds no sentence, no URL, no grade, no course code and no rule value. `createdAt` and `readAt` are written from the injected `Clock`, not from the database's time.

## 2. Rule engine

The rule engine is the set of pure functions in `src/backend/src/rules/` plus `RulesService`, which only loads their inputs ([ADR 0013](adr/0013-rule-engine-and-degree-audit.md)). It reads plain data, never entities, and has no route of its own.

### 2.1 Inputs

Sources: `curriculum/curriculum-rules.ts`, `transcript/transcript-entry.ts`, `terms/term.ts`, `rules/types.ts`, `rules/plan-issues.ts`.

```mermaid
classDiagram
    direction LR
    class CurriculumRules {
        <<interface>>
        programCode : string
        trainingType : TrainingType?
        cohortYear : number
        curriculumCode : string
        totalCreditsMin : number?
    }
    class CurriculumRuleGroup {
        <<interface>>
        id : string
        name : string
        kind : RequirementGroupKind
        creditsTotal : number?
        creditsTotalMin : number?
        overflowToGroupId : string?
    }
    class CurriculumRuleCourse {
        <<interface>>
        code : string
        nameVi : string
        nameEn : string?
        credits : number
        countsTowardTotal : boolean
        countsTowardGpa : boolean
    }
    class CurriculumRuleCombinedMinimum {
        <<interface>>
        id : string
        name : string
        creditsMin : number
        officialNotes : string?
        groupIds : string list
    }
    class CourseRules {
        <<interface>>
        prerequisites : Map of course code to codes
        offeringTerms : Map of course code to term numbers
    }
    class TranscriptEntry {
        <<interface>>
        courseCode : string
        courseName : string
        credits : number
        result : TranscriptResult
        grade : number?
    }
    class Term {
        <<interface>>
        year : number
        number : 1, 2 or 3
    }
    class BoardTerm {
        <<interface>>
    }
    class Placement {
        <<interface>>
        kind : course or slot
        courseCode : string?
        requirementGroupId : string?
        credits : number?
    }
    class CurriculumStanding {
        <<interface>>
    }
    class CourseStandingItem {
        <<interface>>
        code : string
        transcriptStatus : TranscriptCourseStatus?
        readiness : CourseReadiness?
        missingPrerequisites : string list
    }
    class PlanCheckInput {
        <<interface>>
        planId : string
        catalogCredits : Map of course code to credits
    }
    CurriculumRules *-- "0..*" CurriculumRuleGroup : groups
    CurriculumRules *-- "0..*" CurriculumRuleCombinedMinimum : combinedMinimums
    CurriculumRuleGroup *-- "0..*" CurriculumRuleCourse : courses
    TranscriptEntry *-- "1" Term : term
    BoardTerm *-- "1" Term : term
    BoardTerm *-- "0..*" Placement : placements
    CurriculumRules --|> CourseRules
    CurriculumStanding *-- "0..*" CourseStandingItem : courses
    PlanCheckInput --> "1" CurriculumRules : rules
    PlanCheckInput --> "0..*" TranscriptEntry : transcript
    PlanCheckInput --> "0..*" BoardTerm : terms
```

`CurriculumRulesReader.rulesFor(curriculumId)` builds `CurriculumRules` from the entities of §1.2, with the `CourseRules` of the curriculum, where a course absent from a map means "not recorded"; `TranscriptService.rowsFor(userId)` returns the `TranscriptEntry` list. `rules/coverage.ts` calls a curriculum course and the group it counts in a `CountedLink`; `Placement` is the plan board's, from `rules/types.ts`.

### 2.2 Degree audit result

Source: `rules/types.ts`, `rules/credit-caps.ts`. The HTTP classes in `audit/audit.dto.ts` (`DegreeAuditDto` and the others) implement these interfaces one to one, so the API contract cannot drift from the engine.

```mermaid
classDiagram
    class DegreeAudit {
        <<interface>>
        programCode : string
        trainingType : TrainingType?
        cohortYear : number
        curriculumCode : string
        asOfTerm : Term?
    }
    class CreditSummary {
        <<interface>>
        accumulated : number
        towardTotal : number
        inProgressTowardTotal : number
        totalRequired : number?
        remaining : number?
        yearLevel : 1 to 4
    }
    class GpaSummary {
        <<interface>>
        average : number?
        accumulatedAverage : number?
        accumulatedAverageFourPoint : number?
        classification : Classification?
        gradedCredits : number
    }
    class TermSummary {
        <<interface>>
        term : Term
        kind : TermKind?
        credits : number
        loadCredits : number
        passedCredits : number
        average : number?
        accumulatedAverage : number?
        cumulativeAccumulatedAverage : number?
        cumulativeAccumulatedAverageChange : number?
        cumulativeAccumulatedCredits : number
        cumulativeTowardTotal : number
        cumulativeYearLevel : 1 to 4
        cumulativeClassification : Classification?
        failedCourseCodes : string list
        inProgressCourseCodes : string list
    }
    class TermAttempt {
        <<interface>>
        code : string
        name : string
        credits : number
        result : TranscriptResult
        grade : number?
        passed : boolean
        inProgress : boolean
        requirementGroupId : string?
    }
    class CreditCaps {
        <<interface>>
        min : number?
        max : number
    }
    class CapViolation {
        <<interface>>
        rule : CapRule
        credits : number
        limit : number
        citation : string
        petition : string
    }
    class GroupCoverage {
        <<interface>>
        id : string
        name : string
        kind : RequirementGroupKind
        requiredCredits : number?
        passedCredits : number
        inProgressCredits : number
        overflowInCredits : number
        overflowOutCredits : number
        overflowToGroupId : string?
        remainingCredits : number?
        met : boolean
    }
    class CourseCoverage {
        <<interface>>
        code : string
        nameVi : string
        nameEn : string?
        credits : number
        countsTowardTotal : boolean
        countsTowardGpa : boolean
        status : CourseStatus
        result : TranscriptResult?
        grade : number?
        countedInGroupId : string?
    }
    class CombinedMinimumCoverage {
        <<interface>>
        id : string
        name : string
        creditsMin : number
        officialNotes : string?
        groupIds : string list
        credits : number
        inProgressCredits : number
        remainingCredits : number
        met : boolean
    }
    class UnmatchedCourse {
        <<interface>>
        code : string
        name : string
        credits : number
        result : TranscriptResult?
        grade : number?
        passed : boolean
        inProgress : boolean
    }
    class GraduationStatus {
        <<interface>>
        status : done or not_yet
    }
    class GraduationCondition {
        <<interface>>
        id : string
        kind : GraduationConditionKind
        subjectId : string?
        description : string
        citation : string
        status : ConditionStatus
    }
    class AuditWarning {
        <<interface>>
        code : AuditWarningCode
        courseCode : string
        message : string
        transcriptCredits : number list?
        curriculumCredits : number?
    }
    DegreeAudit *-- "1" CreditSummary : credits
    DegreeAudit *-- "1" GpaSummary : gpa
    DegreeAudit *-- "0..*" TermSummary : terms
    DegreeAudit *-- "0..*" GroupCoverage : groups
    DegreeAudit *-- "0..*" CombinedMinimumCoverage : combinedMinimums
    DegreeAudit *-- "0..*" UnmatchedCourse : unmatchedCourses
    DegreeAudit *-- "1" GraduationStatus : graduation
    DegreeAudit *-- "0..*" AuditWarning : warnings
    GroupCoverage *-- "0..*" CourseCoverage : courses
    TermSummary *-- "0..1" CreditCaps : caps
    TermSummary *-- "0..*" CapViolation : capViolations
    TermSummary *-- "0..*" TermAttempt : attempts
    GraduationStatus *-- "0..*" GraduationCondition : met, unmet, notChecked
```

Value sets (each a `const` array in the same files): `CourseStatus` = `passed`, `in_progress`, `failed`, `not_taken`, `counted_in_other_group`; `ConditionStatus` = `met`, `not_met`, `not_checked`; `GraduationConditionKind` = `requirement_group`, `combined_minimum`, `total_credits`, `no_prosecution_or_suspension`, `defence_education_certificate`, `foreign_language_standard`, `it_standard`, `study_time_limit` (`subjectId` is the group or combined minimum for the first two, null for the rest); `AuditWarningCode` = `credits_differ`, `same_term_attempts`, `not_in_curriculum`; `TermKind` = `main`, `summer`; `CapRule` = `below_minimum`, `above_maximum`; `Classification` (`rules/grades.ts`) = `excellent`, `very_good`, `good`, `fairly_good`, `average`, `weak`, `poor`.

A `CapViolation` never blocks anything: the regulation allows a load outside the credit caps by petition ([ADR 0012](adr/0012-credit-caps-by-training-type.md)).

### 2.3 Plan issues report

Source: `rules/types.ts` (the rule engine owns its result types; `RulesService` serves them, [ADR 0014](adr/0014-plan-model.md)). `plans/plan-issues.dto.ts` implements them for the API.

```mermaid
classDiagram
    direction LR
    class RulesService {
        issuesFor(plan, userId?) PlanIssuesReport
        issuesForBoards(plan, boards, userId?) PlanIssuesReport list
    }
    class PlanIssuesReport {
        <<interface>>
        planId : string
        trainingType : TrainingType?
    }
    class PlanIssue {
        <<interface>>
        code : PlanIssueCode
        kind : PlanIssueKind
        term : Term?
        position : number?
        courseCode : string?
        requirementGroupId : string?
        combinedMinimumId : string?
        missingCourseCodes : string list
        offeredTermNumbers : number list
        credits : number?
        limit : number?
        citation : string
        message : string
    }
    class PlanIssueKind {
        <<enumeration>>
        violation
        flag
        unknown
    }
    class PlanTermLoad {
        <<interface>>
        term : Term
        kind : TermKind?
        credits : number
        caps : CreditCaps?
    }
    class PlanCoverage {
        <<interface>>
        totalRequired : number?
        totalCredits : number
        totalRemaining : number?
        graduation : done or not_yet
    }
    class PlanGroupCoverage {
        <<interface>>
        id : string
        name : string
        kind : RequirementGroupKind
        requiredCredits : number?
        credits : number
        remainingCredits : number?
        met : boolean
    }
    class PlanCombinedMinimumCoverage {
        <<interface>>
        id : string
        name : string
        creditsMin : number
        credits : number
        remainingCredits : number
        met : boolean
    }
    RulesService ..> PlanIssuesReport : returns
    PlanIssuesReport *-- "0..*" PlanTermLoad : terms
    PlanIssuesReport *-- "0..*" PlanIssue : issues
    PlanIssuesReport *-- "1" PlanCoverage : coverage
    PlanCoverage *-- "0..*" PlanGroupCoverage : groups
    PlanCoverage *-- "0..*" PlanCombinedMinimumCoverage : combinedMinimums
    PlanIssue ..> PlanIssueKind
```

`PlanIssueCode` (`PLAN_ISSUE_CODES`) has fifteen values: `prerequisite_not_met`, `prerequisites_not_recorded`, `not_offered`, `offering_terms_not_recorded`, `load_below_minimum`, `load_above_maximum`, `caps_not_checked`, `load_not_checked`, `placed_twice`, `already_passed`, `already_in_progress`, `not_in_curriculum`, `credits_not_recorded`, `requirement_not_covered`, `past_term_no_attempt` (added 29 November 2026, decision R1, issues #240 and #308). A `violation` breaks an academic rule, a `flag` is worth the student's attention, and `unknown` means the data to check the rule is not recorded: it is never reported as a pass or a fail. No issue blocks a save.

### 2.4 Functions

Every function below is pure (no database, no clock, no model) and is exported from the file named. `src/rules/**` is held to 80 % statement coverage by `vitest.config.mts`.

| File in `rules/` | Function | Input → output | Rule it decides |
| --- | --- | --- | --- |
| `audit.ts` | `degreeAudit(rules, transcript, asOf?)` | `CurriculumRules`, `TranscriptEntry[]`, `Term` or null → `DegreeAudit` | The whole degree audit, of the rows up to `asOf` when given; composes the functions below |
| `attempts.ts` | `courseRecords(entries)`, `resolve(code, attempts)`, `courseStatus(record)`, `recordAsOf(record, term)`, `recordBefore(record, term)` | `TranscriptEntry[]` → `Map<string, CourseRecord>` | The official attempt of each course: the last completed one (QĐ 1175 Điều 14) |
| `attempts.ts` | `isCompleted(entry)`, `attemptPasses(entry)` | `TranscriptEntry` → `boolean` | Whether one attempt is finished, and whether it passes |
| `coverage.ts` | `placements(rules)` | `CurriculumRules` → course code → group it counts in | A course linked to several groups counts in exactly one |
| `coverage.ts` | `groupCoverage(rules, records, placed)` | → `GroupCoverage[]` | Credits passed, in progress, overflow and remaining per requirement group |
| `coverage.ts` | `combinedMinimumCoverage(rules, groups)` | → `CombinedMinimumCoverage[]` | Combined minimums over several groups |
| `graduation.ts` | `graduationStatus(groups, combined, credits)` | → `GraduationStatus` | Which conditions are met, unmet, or cannot be checked from the data (`NOT_CHECKED_CONDITIONS`) |
| `gpa.ts` | `weightedAverage(items)`, `fourPointAverage(items)` | `WeightedGrade[]` → `ExactAverage` or null | Điều 15 averages, kept as exact fractions |
| `grades.ts` | `isPassingGrade(grade)`, `fourPointTenths(grade)`, `classify(numerator, denominator, cohortYear)`, `yearLevel(accumulatedCredits)` | numbers → `boolean`, `Classification`, 1–4 | Pass mark, 4-point scale, classification, year level |
| `credit-caps.ts` | `termKind(trainingType, number)`, `creditCaps(trainingType, kind)`, `checkTermLoad(trainingType, number, courses)` | → `TermKind`, `CreditCaps`, `TermLoadCheck` | Main or summer term; the credit caps by training type; a term's load against them |
| `prerequisites.ts` | `checkPrerequisites(prerequisites, passedCodes)`; `passedOnly(records)` (the explorer) and `passedOrAssumedBefore(records, plannedEarlier, term)` (the planner) build `passedCodes` | → `PrerequisiteCheck`: `not_recorded`, `none`, `met`, or `not_met` with the missing codes | Prerequisites (Điều 3.1.c) |
| `prerequisites.ts` | `checkOfferingTerm(offeredTermNumbers, term)` | → `OfferingTermCheck`: `not_recorded`, `offered`, or `not_offered` with the offered term numbers | Offering terms |
| `plan-issues.ts` | `checkPlan(input)` | `PlanCheckInput` → `PlanIssuesReport` | Every issue of a plan board, each term's load, and the coverage the plan would reach; composes the functions above |

```mermaid
classDiagram
    direction LR
    class RulesService {
        +auditFor(userId, asOf?) AuditOutcome
        +issuesFor(plan, userId?) PlanIssuesReport
        +issuesForBoards(plan, boards, userId?) PlanIssuesReport list
    }
    class AuditOutcome {
        <<union>>
        ok with audit
        onboarding_required
        curriculum_not_found with programCode, cohortYear
    }
    class CourseRecord {
        <<interface>>
        code : string
        name : string
        attempts : TranscriptEntry list
        official : TranscriptEntry?
        passed : boolean
        inProgress : boolean
        sameTermAttempts : boolean
    }
    class TermLoadCheck {
        <<interface>>
        kind : TermKind?
        credits : number
        caps : CreditCaps?
        violations : CapViolation list
    }
    class CurriculumRulesReader {
        +rulesFor(curriculumId) CurriculumRules
        +courseRules(curriculumId) CourseRules
    }
    class TranscriptService {
        +rowsFor(userId) TranscriptEntry list
    }
    class OnboardingService {
        +cohortOf(userId) StudentCohort
    }
    class CurriculumService {
        +findCurriculumId(programCode, cohortYear) string
        +catalogCourses(codes) Map
    }
    RulesService ..> AuditOutcome : returns
    RulesService --> CurriculumRulesReader
    RulesService --> TranscriptService
    RulesService --> OnboardingService
    RulesService --> CurriculumService
    RulesService ..> CourseRecord : degreeAudit builds
    RulesService ..> TermLoadCheck : checkTermLoad returns
```

Source: `rules/rules.service.ts`, `rules/rules.module.ts`. `RulesModule` provides `RulesService`; `plans` and `sharing` inject it directly. `RulesService` holds no rule: it loads the inputs and calls `degreeAudit` and `checkPlan`. A spec (`rules.service.spec.ts`) fails when a pure file of `rules/` imports framework, database or HTTP code.

## 3. Services and controllers

One Nest module per feature folder (`src/backend/src/features.ts` lists them). Three global guards run before every controller method, in this order: `AddressThrottlerGuard` (600 requests a minute per route from one address; 10 on a route marked `@Throttle(PASSWORD_LIMIT)`), `AuthGuard`, then `RequesterThrottlerGuard` (120 requests a minute per route for each signed-in student, or from one address on a public route) (`app.module.ts`, `auth/rate-limit.guards.ts`, `auth/rate-limits.ts`). A global `ValidationPipe` (`whitelist`, `transform`) checks every DTO (`bootstrap.ts`). All paths below are under `/api`.

### 3.1 Users, authentication and account

Sources: `auth/`, `users/`, `account/`.

```mermaid
classDiagram
    direction LR
    class AuthGuard {
        +canActivate(context) boolean
    }
    class AuthController {
        +signUp(dto, userAgent) AuthResultDto
        +signIn(dto, userAgent) AuthResultDto
        +refresh(session) AuthResultDto
        +signOut(session)
        +sessions(user, session) SessionDto list
        +revoke(user, id)
    }
    class AuthService {
        +signUp(dto, userAgent) AuthResultDto
        +signIn(dto, userAgent) AuthResultDto
        +verifyPassword(user, password) boolean
        +authenticate(token) user and session
        +refresh(session) AuthResultDto
        +signOut(session)
        +listSessions(userId, currentId) SessionDto list
        +revoke(userId, sessionId)
        +revokeAllWithin(manager, userId)
        -issue(user, userAgent)
    }
    class UsersController {
        +me(user) UserDto
        +updateMe(user, dto) UserDto
    }
    class UsersService {
        +findByEmail(email) User
        +create(fields) User
        +updateProfile(userId, fields) User
        +markDeletionRequestedWithin(manager, userId, at, purgeAfter)
        +cancelDeletion(userId, now) boolean
    }
    class AccountController {
        +export(user) AccountExportDto
        +delete(user, dto) DeletionScheduledDto
    }
    class AccountService {
        +export(userId) AccountExportDto
        +requestDeletion(user, password) DeletionScheduledDto
    }
    class AccountPurgeService {
        +onApplicationBootstrap()
        +onModuleDestroy()
        +purge(now) number
    }
    AuthGuard --> AuthService : authenticate
    AuthController --> AuthService
    AuthService --> UsersService
    AuthService --> Session : Repository
    UsersService --> User : Repository
    AccountController --> AccountService
    AccountService --> UsersService
    AccountService --> AuthService
    AccountService --> SharingService : stopAllWithin
    AccountService --> DataSource : transaction, catalog queries
    AccountPurgeService --> User : Repository
    class Session
    class User
    class SharingService
    class DataSource
```

| Controller | Routes |
| --- | --- |
| `AuthController` (`auth`) | `POST /auth/sign-up` and `POST /auth/sign-in` (public, password limit), `POST /auth/refresh`, `POST /auth/sign-out`, `GET /auth/sessions`, `DELETE /auth/sessions/{id}` |
| `UsersController` (`users`) | `GET /users/me` |
| `AccountController` (`users/me`) | `GET /users/me/export`, `DELETE /users/me` (password limit) |

### 3.2 Student record, curriculum, degree audit and plans

Sources: `onboarding/`, `transcript/`, `curriculum/`, `audit/`, `rules/`, `plans/`.

```mermaid
classDiagram
    class OnboardingController {
        +get(user) OnboardingDto
        +save(user, dto) OnboardingDto
    }
    class OnboardingService {
        +answersFor(userId) OnboardingDto
        +cohortOf(userId) StudentCohort
        +userIdsByProgram(programCodes, onlyUserId) Map
        +save(userId, dto) OnboardingDto
    }
    class TranscriptController {
        +get(user) TranscriptDto
        +replace(user, dto) TranscriptDto
    }
    class TranscriptService {
        +rowsFor(userId) TranscriptEntry list
        +onSaved(listener)
        +replace(userId, rows) TranscriptEntry list
    }
    class CurriculumController {
        +listPrograms() ProgramListDto
        +getCurriculum(program, cohort) CurriculumDto
        +getCourse(code) CourseDetailDto
    }
    class CurriculumService {
        +listPrograms() ProgramDto list
        +findCurriculum(programCode, cohortYear) CurriculumDto
        +getCurriculum(programCode, cohortYear) CurriculumDto
        +findCourse(code) CourseDetailDto
        +getCourse(code) CourseDetailDto
        +findCurriculumId(programCode, cohortYear) string
        +catalogCourses(codes) Map
        +curriculumLabels(curriculumId) CurriculumLabels?
        +requirementGroupIds(curriculumId) Set
    }
    class CurriculumRulesReader {
        +rulesFor(curriculumId) CurriculumRules
        +courseRules(curriculumId) CourseRules
    }
    class AuditController {
        +get(user, query) DegreeAuditDto
    }
    class RulesService {
        +auditFor(userId, asOf?) AuditOutcome
        +issuesFor(plan, userId?) PlanIssuesReport
        +issuesForBoards(plan, boards, userId?) PlanIssuesReport list
    }
    class PlansController {
        +list(user) PlanListDto
        +create(user, dto) PlanDto
        +get(user, id) PlanDto
        +issuesOf(user, id) PlanIssuesDto
        +previewIssues(user, id, dto) PlanIssuesDto
        +previewDrops(user, id, dto) PlanDropReportsDto
        +rename(user, id, dto) PlanDto
        +duplicate(user, id, dto) PlanDto
        +replacePlacements(user, id, dto) PlanDto
        +delete(user, id)
    }
    class PlansService {
        +list(userId) PlanListItemDto list
        +find(userId, planId) PlanDto?
        +get(userId, planId) PlanDto
        +create(userId, input) PlanDto
        +rename(userId, planId, name) PlanDto
        +duplicate(userId, planId, name) PlanDto
        +replacePlacements(userId, planId, terms) PlanDto
        +withBoard(userId, planId, terms) PlanDto
        +dropBoards(userId, planId, terms, placement, targets)
        +delete(userId, planId)
        -checkBoard(curriculumId, terms)
    }
    OnboardingController --> OnboardingService
    TranscriptController --> TranscriptService
    CurriculumController --> CurriculumService
    CurriculumService --> CurriculumRulesReader
    AuditController --> RulesService
    RulesService --> OnboardingService
    RulesService --> TranscriptService
    RulesService --> CurriculumRulesReader
    RulesService --> CurriculumService
    PlansController --> PlansService
    PlansController --> RulesService
    PlansService --> CurriculumService
```

Each service reaches its own tables through TypeORM repositories (left out of the drawing): `OnboardingService` → `OnboardingAnswers`; `TranscriptService` → `TranscriptRow`; `CurriculumService` → `Program`, `Curriculum`, `Course`, `RequirementGroupCourse`; `CurriculumRulesReader` → `Curriculum`, `CombinedMinimum`, `RequirementGroupOverflow`, `CoursePrerequisiteList`, `CourseOfferingTerm`; `PlansService` → `Plan`, `PlanPlacement`. No service in this diagram reads another module's data from its tables: `RulesService` and `PlansService` go through the services drawn. The one statement on another module's table is a row lock: `TranscriptService` locks the student's `users` row while it replaces the transcript and selects no column. Outside this diagram, `AccountService` reads every table with a `user_id` by design ([ADR 0004](adr/0004-account-export-and-deletion.md), section 3.1), and the curriculum administration services write the curriculum tables (section 3.3).

| Controller | Routes |
| --- | --- |
| `OnboardingController` | `GET`, `PUT /users/me/onboarding` |
| `TranscriptController` | `GET`, `PUT /users/me/transcript` |
| `CurriculumController` | `GET /programs`, `GET /programs/{program}/curricula/{cohort}`, `GET /courses/{code}` |
| `AuditController` | `GET /users/me/audit` |
| `PlansController` | `GET`, `POST /plans`; `GET`, `PATCH`, `DELETE /plans/{id}`; `GET`, `POST /plans/{id}/issues`; `POST /plans/{id}/issues/drops`; `POST /plans/{id}/duplicate`; `PUT /plans/{id}/placements` |

### 3.3 Curriculum administration

Sources: `curriculum-admin/`, `admin-access/` ([ADR 0011](adr/0011-curriculum-administration.md)); the single-page app screens are in `src/frontend/src/admin/` (§4).

```mermaid
classDiagram
    direction LR
    class CurriculumAdminController {
        +programs(user) AdminProgramListDto
        +grants(user) UserGrantsDto
        +createGroup()
        +updateGroup()
        +deleteGroup()
        +linkCourse()
        +unlinkCourse()
        +setPrerequisites()
        +clearPrerequisites()
        +setOfferingTerms()
        +clearOfferingTerms()
    }
    class ProgramAdminController {
        +createProgram(user, dto) ProgramDetailsDto
        +updateProgram(user, programId, dto) ProgramDetailsDto
        +listCohorts(user, programId) CohortListDto
        +createCohort(user, programId, dto) CohortDetailsDto
        +getCohort(user, programId, curriculumId) CohortDetailsDto
        +updateCohort(user, programId, curriculumId, dto) CohortDetailsDto
    }
    class CatalogAdminController {
        +create(user, dto) CourseDto
        +update(user, courseCode, dto) CourseDto
        +delete(user, courseCode)
    }
    class CsvImportController {
        +previewCatalog(user, dto) CatalogImportPreviewDto
        +confirmCatalog(user, dto) ImportResultDto
        +previewLinks(user, programId, curriculumId, dto) GroupLinkImportPreviewDto
        +confirmLinks(user, programId, curriculumId, dto) ImportResultDto
    }
    class AccessAdminController {
        +programs(user) AccessProgramListDto
        +grants(user, userId) UserGrantsDto
        +grantProgram()
        +revokeProgram()
        +grantGlobal()
        +revokeGlobal()
    }
    class CurriculumAdminService {
        +editablePrograms(callerId)
        +ownGrants(callerId) UserGrantsDto
        +createGroup(callerId, programId, curriculumId, dto)
        +updateGroup(callerId, programId, curriculumId, groupId, dto)
        +deleteGroup(callerId, programId, curriculumId, groupId)
        +linkCourse(callerId, programId, curriculumId, groupId, rawCode)
        +unlinkCourse(callerId, programId, curriculumId, groupId, rawCode)
        +setPrerequisites(callerId, programId, curriculumId, rawCode, dto)
        +clearPrerequisites(callerId, programId, curriculumId, rawCode)
        +setOfferingTerms(callerId, programId, curriculumId, rawCode, dto)
        +clearOfferingTerms(callerId, programId, curriculumId, rawCode)
    }
    class ProgramAdminService {
        +createProgram(callerId, dto) ProgramDetailsDto
        +updateProgram(callerId, programId, dto) ProgramDetailsDto
        +listCohorts(callerId, programId) CohortDetailsDto list
        +getCohort(callerId, programId, curriculumId) CohortDetailsDto
        +createCohort(callerId, programId, dto) CohortDetailsDto
        +updateCohort(callerId, programId, curriculumId, dto) CohortDetailsDto
    }
    class CatalogAdminService {
        +createCourse(callerId, dto) CourseDto
        +updateCourse(callerId, rawCode, dto) CourseDto
        +deleteCourse(callerId, rawCode)
    }
    class CsvImportService {
        +previewCatalog(callerId, dto) CatalogImportPreviewDto
        +confirmCatalog(callerId, dto) ImportResultDto
        +previewLinks(callerId, programId, curriculumId, dto) GroupLinkImportPreviewDto
        +confirmLinks(callerId, programId, curriculumId, dto) ImportResultDto
        +validationRevision() string
    }
    class AccessAdminService {
        +programs(callerId)
        +grantsOf(callerId, userId) UserGrantsDto
        +grantProgram(callerId, userId, programId)
        +revokeProgram(callerId, userId, programId)
        +grantGlobal(callerId, userId, permission)
        +revokeGlobal(callerId, userId, permission)
    }
    class AdminWriteService {
        +run(callerId, need, write)
        +runForRecipient(callerId, recipientId, write)
        +read(callerId, need, read)
    }
    class Need {
        <<union>>
        program id
        global permission
    }
    CurriculumAdminController --> CurriculumAdminService
    ProgramAdminController --> ProgramAdminService
    CatalogAdminController --> CatalogAdminService
    CsvImportController --> CsvImportService
    AccessAdminController --> AccessAdminService
    CurriculumAdminService --> AdminWriteService
    ProgramAdminService --> AdminWriteService
    CatalogAdminService --> AdminWriteService
    CsvImportService --> AdminWriteService
    CsvImportService --> CatalogAdminService
    CsvImportService --> CurriculumAdminService
    AccessAdminService --> AdminWriteService
    AdminWriteService ..> Need : checks grants against
    AdminWriteService --> DataSource : one transaction per write or snapshot read
    class DataSource
```

`AdminWriteService.run` (and `runForRecipient`, which also locks the recipient row in UUID order) opens a transaction, takes the advisory write lock (`lockAdminWrite`), refuses a caller whose account is scheduled for deletion, reads the caller's grants (`grantsOf`) and answers 403 `permission_required` when `missingPermission` finds the `Need` uncovered; only then does the write run. `AdminWriteService.read` checks the same grants inside a `REPEATABLE READ`, `READ ONLY` transaction without taking the write lock (used by cohort detail reads and CSV previews). `prerequisite-cycle.ts` refuses a prerequisite cycle. The first access manager is granted from a shell by `bootstrap-cli.ts` (`bootstrapAccessManager`), never over HTTP.

| Controller | Routes |
| --- | --- |
| `CurriculumAdminController` | `GET /admin/programs`, `GET /admin/grants`; under `/admin/programs/{programId}/cohorts/{curriculumId}`: `POST /requirement-groups`, `PATCH`, `DELETE /requirement-groups/{groupId}`, `PUT`, `DELETE /requirement-groups/{groupId}/courses/{courseCode}`, `PUT`, `DELETE /courses/{courseCode}/prerequisites`, `PUT`, `DELETE /courses/{courseCode}/offering-terms` |
| `ProgramAdminController` | `POST /admin/programs`; `PATCH /admin/programs/{programId}`; `GET`, `POST /admin/programs/{programId}/cohorts`; `GET`, `PATCH /admin/programs/{programId}/cohorts/{curriculumId}` |
| `CatalogAdminController` | `POST /admin/catalog/courses`, `PATCH`, `DELETE /admin/catalog/courses/{courseCode}` |
| `CsvImportController` | `POST /admin/catalog/imports/preview`, `POST /admin/catalog/imports/confirm`; `POST /admin/programs/{programId}/cohorts/{curriculumId}/imports/preview`, `POST /admin/programs/{programId}/cohorts/{curriculumId}/imports/confirm` |
| `AccessAdminController` | `GET /admin/access/programs`, `GET /admin/access/users/{userId}/grants`, `PUT`, `DELETE /admin/access/users/{userId}/programs/{programId}`, `PUT`, `DELETE /admin/access/users/{userId}/global/{permission}` |

### 3.4 Guides, health and the AI gateway

Sources: `guides/`, `health/`, `ai/`.

```mermaid
classDiagram
    direction LR
    class GuidesController {
        +list() GuideListDto
        +get(id) GuideDto
    }
    class GuidesService {
        +list() GuideListItemDto list
        +get(id) GuideDto
    }
    class HealthController {
        +check() HealthDto
    }
    class HealthService {
        +check() HealthDto
    }
    class LlmService {
        <<abstract>>
        +structured(request) T
        +chat(request) ChatEvent stream
    }
    class GatewayLlmService {
        -preflight(model)
        -unavailable(error) AiUnavailableError
        -releaseIfUnbilled(usageId, failure, billedTurns)
        -finish(usageId, usage, started, succeeded)
    }
    class FakeLlmService
    class AiCostGuard {
        +reserve(context, model) string
        +finish(id, result)
        +release(id)
    }
    class ModelClient {
        <<abstract>>
        +complete(request)
        +stream(request) ModelStreamEvent stream
    }
    class OpenRouterModelClient
    class AiUnavailableError
    GuidesController --> GuidesService
    GuidesService --> GuideText : Repository
    GuidesService ..> Clock : today in Vietnam
    HealthController --> HealthService
    GatewayLlmService --|> LlmService
    FakeLlmService --|> LlmService
    GatewayLlmService --> ModelClient : null without an API key
    GatewayLlmService --> AiCostGuard
    GatewayLlmService ..> AiUnavailableError : every failure
    OpenRouterModelClient --|> ModelClient
    AiCostGuard --> AiUsage : Repository
    class GuideText
    class Clock
    class AiUsage
```

- `GuidesController`: `GET /guides`, `GET /guides/{id}`, both `@Public()`. `HealthController`: `GET /health`, public.
- The AI gateway is built and exported (`AiModule` exports `LlmService`), and F8's advisor (`src/backend/src/advisor/`, not drawn here) injects it; F6's goal box is not built. `FakeLlmService` (`ai/testing/`) replaces the gateway in unit tests. `AiUnavailableError` is a 503 `ai_unavailable` ([ADR 0003](adr/0003-language-model-scope.md)).

### 3.5 Academic calendar

Sources: `academic-calendar/` ([ADR 0017](adr/0017-academic-calendar.md)).

```mermaid
classDiagram
    direction LR
    class AcademicCalendarController {
        +list(user, query) AcademicCalendarDto
        +create(user, programId, dto) AcademicCalendarEventDto
        +update(user, programId, eventId, dto) AcademicCalendarEventDto
        +remove(user, programId, eventId)
    }
    class AcademicCalendarService {
        +list(callerId, query) AcademicCalendarDto
        +create(callerId, programId, dto) AcademicCalendarEventDto
        +update(callerId, programId, eventId, dto) AcademicCalendarEventDto
        +remove(callerId, programId, eventId)
        +startingOn(days, kinds) CalendarEventStart list
        -onboardingProgram(userId)
    }
    class AcademicCalendarDto {
        program : CalendarProgramDto?
        events : AcademicCalendarEventDto list
    }
    class AdminWriteService {
        +run(callerId, need, write, otherUserIds)
    }
    AcademicCalendarController --> AcademicCalendarService
    AcademicCalendarService --> AdminWriteService : every write
    AcademicCalendarService --> DataSource : reads
    AcademicCalendarService ..> AcademicCalendarDto
    AcademicCalendarService ..> AcademicCalendarEvent
    class DataSource
    class AcademicCalendarEvent
```

- Reading: any signed-in user. `AcademicCalendarQueryDto` takes `program` (a program code), `academicYear`, `from` and `to`. Without `program`, the service reads the caller's program from `onboarding_answers.program_code`; with none, it answers `program: null` and no events. An unknown program code is 404 `not_found`, and `to` before `from` is 400 `validation_failed`. `from` and `to` keep every date that overlaps the range. The events come ordered by `startsOn`, `endsOn`, `title` and `id`.
- Writing: a program administrator of that program. Each write runs inside `AdminWriteService.run` with the need `{ program: programId }`, so it uses F12's grant check, write lock and error codes, and has no guard of its own ([ADR 0011](adr/0011-curriculum-administration.md)). `AcademicCalendarModule` imports `CurriculumAdminModule`, which exports `AdminWriteService`. `StrictBody` refuses a body field that `CreateCalendarEventDto` or `UpdateCalendarEventDto` does not declare.
- Checks before a write: `IsCalendarDate` refuses a date that is not a real `YYYY-MM-DD` day; `datesProblem` refuses an `endsOn` before `startsOn` and a `startsOn` outside the academic year's two calendar years; `sourceUrl` must start with lowercase `https://`. `eventIn` answers 404 for an event of another program. `eventDto` leaves out `createdBy` and `updatedBy`.
- In the single-page app, `calendar/` (`CalendarView`, §4) reads the dates for students and `admin/` (`CalendarAdmin`, at `/admin/calendar`) calls the write routes.
- `startingOn` has no route. It is the read-only method the notification inbox calls (§3.6): the dates of the given kinds whose first day is one of the given days, in every program, as `CalendarEventStart` (the program code, the kind, the days and the titles; no notes, no source link, no actor ID). `AcademicCalendarModule` exports the service for it.

| Controller | Routes |
| --- | --- |
| `AcademicCalendarController` | `GET /academic-calendar`; `POST /admin/programs/{programId}/calendar-events`; `PATCH`, `DELETE /admin/programs/{programId}/calendar-events/{eventId}` |

### 3.6 Notification inbox

Sources: `notifications/`, `config/clock.ts`, `transcript/transcript-change.ts` ([ADR 0018](adr/0018-notification-inbox.md)).

```mermaid
classDiagram
    direction LR
    class NotificationsController {
        +list(user, query) NotificationListDto
        +unreadCount(user) UnreadCountDto
        +markAllRead(user) UnreadCountDto
        +markRead(user, id) NotificationDto
    }
    class NotificationsService {
        +onModuleInit()
        +createDue(onlyUserId) number
        +list(userId, query) NotificationListDto
        +unreadCount(userId) UnreadCountDto
        +markRead(userId, id) NotificationDto
        +markAllRead(userId) UnreadCountDto
        -transcriptSaved(tx, save)
    }
    class NotificationSchedule {
        +onApplicationBootstrap()
        +onModuleDestroy()
        +tick()
    }
    class Clock {
        +now() Date
    }
    class NotificationDto {
        id : uuid
        kind : NotificationKind
        createdAt : Date
        readAt : Date?
        event : NotificationEventDto?
        links : NotificationLink list
    }
    class TranscriptSave {
        userId : string
        wasEmpty : boolean
        changed : boolean
    }
    class AcademicCalendarService {
        +startingOn(days, kinds) CalendarEventStart list
    }
    class OnboardingService {
        +userIdsByProgram(programCodes, onlyUserId) Map
    }
    class TranscriptService {
        +onSaved(listener)
    }
    NotificationsController --> NotificationsService
    NotificationSchedule --> NotificationsService : createDue, on a timer
    NotificationSchedule --> Clock
    NotificationsService --> Clock
    NotificationsService --> AcademicCalendarService : dates that start today or in 7 days
    NotificationsService --> OnboardingService : students of a program
    NotificationsService --> TranscriptService : registers a listener
    NotificationsService ..> TranscriptSave
    NotificationsService ..> NotificationDto
    NotificationsService ..> Notification
    class Notification
```

- `createDue` creates every notification that is due on today's day in Vietnam (`vietnamDate(clock.now())`) and does not exist yet. `notificationsDue` (in `notification-kinds.ts`) is strict: `registration_soon` only on the day 7 days before a `registration` date starts, `registration_open` and `term_start` only on the first day. A day that has passed makes nothing.
- Recipients: the students whose saved onboarding program is the date's program at that moment, without the accounts waiting for deletion. One `INSERT … SELECT … ON CONFLICT DO NOTHING` per school date and kind writes all their rows. Each statement runs on its own: one that fails is counted, logged by its kind only (`failureKind` in `common/failure-kind.ts`), and tried again at the next run.
- Two callers run `createDue`. `NotificationSchedule` runs it for everyone when the app starts and then on a timer: every 10 minutes, and at 00:00 in Vietnam when that comes first (`msUntilNextRun`). The timer is unref'd and stops when the app closes. `list` and `unreadCount` run it first for the caller alone, so a school date entered for today shows at once; if that run fails, the read still answers from the stored rows.
- The transcript: `TranscriptService.replace` (§3.2) calls its listeners inside the save's transaction with a `TranscriptSave`. The service writes one `transcript_changed` row through that transaction when `changed` is true and `wasEmpty` is false. A save that fails leaves no row, and the listener is never given a transcript row.
- Reading: the caller's own notifications only; no route takes a user ID. `list` orders by `createdAt` then `id`, both descending, and takes the filters `unread` and `kind`, `limit` (default 50, at most 100) and `before` (the ID of the last notification of the previous page). `NotificationDto.links` holds keys (`calendar`, `planner`, `audit`), never a URL. Another student's ID, an unknown ID and a malformed ID (`notificationIdPipe`) all answer 404 `not_found`.
- `markRead` and `markAllRead` can be repeated without effect: `readAt` keeps the first time.
- In the single-page app, `notifications/` (§4) renders the inbox at `/notifications` (`NotificationsView`) and the unread badge (`UnreadBadge`, fed by `useUnread`).

| Controller | Routes |
| --- | --- |
| `NotificationsController` | `GET /notifications`; `GET /notifications/unread-count`; `POST /notifications/read-all`; `POST /notifications/{id}/read` |

### 3.7 Plan sharing

Sources: `sharing/` (`sharing.controller.ts`, `sharing.service.ts`, `shared-plan.ts`, `sharing.module.ts`; [ADR 0010](adr/0010-public-pages-and-guide-content.md), amendment of 25 November 2026).

```mermaid
classDiagram
    direction LR
    class PlanShareController {
        +state(user, id) PlanShareStateDto
        +share(user, id, dto) PlanShareDto
        +stop(user, id)
    }
    class SharedPlansController {
        +read(token) SharedPlanDto
    }
    class SharingService {
        +shareOf(userId, planId) PlanShareDto?
        +share(userId, planId, choices) PlanShareDto
        +stop(userId, planId)
        +stopAllWithin(manager, userId)
        +read(token) SharedPlanDto
    }
    class PlansService {
        +get(userId, planId) PlanDto
        +find(userId, planId) PlanDto?
    }
    class CurriculumService {
        +catalogCourses(codes) Map
        +curriculumLabels(curriculumId) CurriculumLabels?
    }
    class RulesService {
        +issuesFor(plan, userId?) PlanIssuesReport
    }
    PlanShareController --> SharingService
    SharedPlansController --> SharingService
    SharingService --> PlansService
    SharingService --> CurriculumService
    SharingService --> RulesService
    SharingService --> DataSource : transaction, queries
    SharingService ..> PlanShare
    class DataSource
    class PlanShare
```

- Owner routes (`PlanShareController`): behind sign-in; `PlansService.get(userId, planId)` checks ownership and answers 404 when the plan does not belong to the caller. `PUT /plans/{id}/share` runs in a transaction with `FOR SHARE` on `users` (refusing an account with `deletion_requested_at` set) and upserts `plan_shares` (`ON CONFLICT (plan_id) DO UPDATE`), keeping an existing token and updating only the explicitly supplied booleans (`showName`, `showTranscriptChecks`). Both `GET` and `PUT` send `Cache-Control: no-store`. `DELETE` deletes the `plan_shares` row so the link stops working at once.
- Public read (`SharedPlansController`): `@Public()`. Middleware `sharedPlanHeaders` (`sharing.module.ts`) sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on every `/shared-plans` response before guards run. A token that does not match `^[A-Za-z0-9_-]{43}$`, a stopped link, a deleted plan, or an owner waiting for deletion all answer the same `404` (`NotSharedDto`). When `showTranscriptChecks` is `false`, `RulesService.issuesFor(plan, null)` checks the plan without reading the transcript and `sharedPlan()` lists the four omitted codes in `issueCodesNotShown`; when `true`, the owner's transcript-backed issues and requirement `coverage` are included, with names in place of IDs and never a grade.
- Account deletion: `AccountService.requestDeletion` (§3.1) calls `SharingService.stopAllWithin(manager, user.id)` in the transaction that revokes every session, permanently deleting all `plan_shares` rows of the user.

| Controller | Routes |
| --- | --- |
| `PlanShareController` (`plans/{id}/share`) | `GET`, `PUT`, `DELETE /plans/{id}/share` |
| `SharedPlansController` (`shared-plans`) | `GET /shared-plans/{token}` (public) |

## 4. Single-page app modules

The Vue app has no classes of its own apart from `HttpError`; each feature folder in `src/frontend/src/` holds views (`<script setup>` single-file components), an `api.ts` with the calls and the response types, and sometimes a Pinia store or pure helper modules. The response types come from `api-contract.generated.ts`, which is written from `src/backend/openapi.json`; five folders still write theirs by hand and check them in `api.spec.ts` (architecture.md, API types).

| Folder | Views | Store or composable | API module (functions) | Pure helpers |
| --- | --- | --- | --- | --- |
| `/` (root) | `App.vue`, `views/HomeView.vue` with `landing/` | `async-load.ts` (`useAsyncLoad`, `useAttempt`, `reportFailure`), `locale.ts` | `api.ts`: `send`, `request`, `statusOf`, `HttpError` | `router.ts`, `terms.ts` |
| `auth/` | `SignInView`, `SignUpView` | `store.ts`: `useAuth` (`start`, `signIn`, `signUp`, `signOut`, `authed`, `clear`) | `signUp`, `signIn`, `refresh`, `signOut`, `listSessions`, `revokeSession` | `redirect.ts`, `password-strength.ts` |
| `onboarding/` | `OnboardingView`, `StudySettings`, `GoalFields` | `store.ts`: `useOnboarding` (`load`, `save`) | `fetchOnboarding`, `saveOnboarding` | `answers.ts` |
| `transcript/` | `TranscriptView` | `codes.ts`: `useTranscriptCodes` | `fetchTranscript`, `saveTranscript` | `rows.ts` (`DraftRow`, `problems`, `toRow`, `fromRow`, `blankRow`), `paste.ts` (deterministic grades-table parser and diff), `draft.ts` (`useTranscriptDraft`, `autoFill`) |
| `audit/` | `AuditView`, `AuditGate` | `present.ts`: `useAudit` | `fetchAudit` | `present.ts` (`shownGroups`, `conditionLabel`, `formatScore`) |
| `dashboard/` | `DashboardView` (composes the audit, the calendar, notifications, onboarding and plans) | none | none (calls the other features' API modules) | `dashboard.ts` (`Dashboard`, `segments`, `scaleOf`, `sparkPoints`, `termShort`, `calendarEnd`), `messages.ts` (`DASHBOARD_MESSAGES`) |
| `curriculum/`, `explorer/` | `ExplorerView`, `CourseDrawer` | none | `fetchPrograms`, `fetchCurriculum`, `fetchCourse` | `curriculum/present.ts` (`matches`, `orderGroups`, `groupColour`, readiness states and unlocks) |
| `plans/` | `PlannerEntry`, `PlansView`, `PlanEditorView`, `IssuesPanel`, `StatusStrip`, `PlanTabs`, dialogs; `IssueCard`, `IssueCounts`, `UnknownIssueList`, `CapMeter` (presentational, shared with `sharing/SharedPlanView`) | `session.ts` (`usePlanSession`, `useDropPreview`), `present.ts` (`usePlanCourses`, `usePlanView`) | `fetchPlans`, `createPlan`, `fetchPlan`, `renamePlan`, `duplicatePlan`, `deletePlan`, `savePlacements`, `fetchPlanIssues`, `previewPlanIssues`, `previewPlanDrops` | `board.ts` (`Board`, `boardOf`, `boardBody`, `moveTile`, `attachIssues`, `dropVerdict`), `issue-view.ts` (`ISSUE_KINDS_SHOWN`, `KIND_STYLE`, `strongest`, `BAR_CODES`, `METER_HEADROOM_CREDITS`, `toneOf`, `capOf`, `meter`, `clause`; types only, shared with `sharing/`), `actions.ts`, `drag.ts`, `flip.ts`, `lock.ts`, `last-plan.ts` |
| `sharing/` | `SharePlanDialog`, `SharedPlanView` | none | `sharing/api.ts`: owner share state/create/update/stop (`/plans/{id}/share`) and public read (`/shared-plans/{token}`) | `messages.ts`, `view.ts` (`buildRowViews`, `curriculumMeta`, `issueLists`, `wordIssue`: the shared page's rows and tiles) |
| `account/` | `SettingsView`, `DeleteAccountDialog` | none | `exportAccount`, `deleteAccount`, `saveFile` | `user-agent.ts` |
| `privacy/` | `PrivacyView` | none | none | `messages.ts` (`PRIVACY_MESSAGES`, `PRIVACY_UPDATED_ON`) |
| `guides/` | `GuidesView`, `GuideView` | none | `fetchGuides`, `fetchGuide` | `pick-text.ts`, `search.ts` |
| `calendar/` | `CalendarView` (week and month views at `/calendar`) | none | `fetchAcademicCalendar` | `dates.ts` (`mondayOf`, `sundayOf`, `thursdayOf`, `weekDays`, `dayOfMonth`, `daysFromTo`, `isWeekend`, `monthDays`, `monthWeeks`, `academicYearOf`, `termWeek`, `eventsByDay`), `present.ts` (`EVENT_KIND_GROUP`, `eventTitle`, `otherEventTitle`, `spanIn`) |
| `notifications/` | `NotificationsView`, `UnreadBadge` | `store.ts`: `useUnread` (`count`, `refresh`, `set`, `UNREAD_POLL_MS`), `useUnreadPolling` | `fetchNotifications`, `fetchUnreadCount`, `markRead`, `markAllRead` | `messages.ts` (`eventLine`) |
| `admin/` | `AdminView`, `CurriculumAdmin` (its parts `CurriculumBanner`, `RequirementGroups`, `GroupCourses`), `CatalogAdmin`, `ImportAdmin`, `AccessAdmin`, `CalendarAdmin`, dialogs (`ProgramDialog`, `CohortDialog`, `GroupDialog`, `CourseDialog`, `PrerequisitesDialog`, `OfferingTermsDialog`, `ConfirmDialog`, `ProblemNote`, `FieldErrors`) | `access.ts`: `useAdminAccess` (`load`, `holds`), `useGrantsFollowSession`; `grants.ts`: the grant types and `fetchOwnGrants`; `store.ts`: `useProgramPicker`; `saved-document.ts`: `useSavedDocument`; `course-links.ts`: `useCourseLinks`; `program-dialogs.ts`: `useProgramDialogs`; `write.ts`: `useWrites`, `useAdminDialog`, `settleWrite`, `stayWhileBusy` | `fetchAdminPrograms`, `createProgram`, `updateProgram`, `fetchCohorts`, `createCohort`, `fetchCohort`, `updateCohort`, `createGroup`, `updateGroup`, `deleteGroup`, `linkCourse`, `unlinkCourse`, `setPrerequisites`, `clearPrerequisites`, `setOfferingTerms`, `clearOfferingTerms`, `createCourse`, `updateCourse`, `deleteCourse`, `fetchAccessPrograms`, `fetchUserGrants`, `grantProgram`, `revokeProgram`, `grantGlobal`, `revokeGlobal`, `previewCatalogImport`, `confirmCatalogImport`, `previewLinkImport`, `confirmLinkImport`, calendar-event admin writes | `sections.ts`, `errors.ts`, `forms.ts`, `problem.ts`, `csv-file.ts` |

`useAuth().authed(call)` (and `requestAsUser`) runs an API call with the session token and clears the session on a 401; `App.vue` then sends the student to sign-in. The router guard (`router.ts`, `onboardingFirst`) sends a signed-in student whose onboarding is unfinished to `/onboarding` before any private page except `/settings` and `/admin`.

## 5. Features and decisions

| Class group | Section | Features | Decided in |
| --- | --- | --- | --- |
| `User`, `Session`, `AuthService`, `AuthGuard`, `UsersService` | 1.1, 3.1 | F1 | [ADR 0002](adr/0002-authentication-and-sessions.md) |
| `AccountService`, `AccountPurgeService`, the `user_id` delete rules | 1.7, 3.1 | F1, privacy NFR | [ADR 0004](adr/0004-account-export-and-deletion.md) |
| `OnboardingAnswers`, `OnboardingService` | 1.1, 3.2 | F1 (program, cohort and planning goal) | No ADR of its own; its terms follow [ADR 0009](adr/0009-term-encoding.md), and [ADR 0013](adr/0013-rule-engine-and-degree-audit.md) decides how the degree audit reads it |
| `TranscriptRow`, `TranscriptEntry`, `TranscriptService` | 1.1, 2.1, 3.2 | F2 | [ADR 0007](adr/0007-transcript.md) |
| `Program`, `Curriculum`, `RequirementGroup`, `RequirementGroupCourse`, `Course`, `CurriculumService` | 1.2, 3.2 | F4, and the data under F3, F5, F12 | [ADR 0005](adr/0005-curriculum-cohort-and-course-catalog.md) |
| `CombinedMinimum`, `CombinedMinimumGroup`, `RequirementGroupOverflow`, `CurriculumRulesReader`, `DegreeAudit` and its parts, `degreeAudit`, `AuditController` | 1.2, 2.2, 2.4, 3.2 | F3 | [ADR 0013](adr/0013-rule-engine-and-degree-audit.md) |
| `CreditCaps`, `CapViolation`, `creditCaps`, `checkTermLoad`, `Program.trainingType` | 2.2, 2.4 | F3, F5 | [ADR 0012](adr/0012-credit-caps-by-training-type.md) |
| `Term`, `termYear` and `termNumber` columns | 1.1, 1.4, 2.1 | F2, F3, F5 | [ADR 0009](adr/0009-term-encoding.md) |
| `Plan`, `PlanPlacement`, `BoardTerm`, `Placement`, `PlansService`, `RulesService`, `PlanIssuesReport`, `checkPlan` | 1.4, 2.3, 2.4, 3.2 | F5 (and the copy a what-if scenario of F7 starts from) | [ADR 0014](adr/0014-plan-model.md); [ADR 0015](adr/0015-rule-engine-in-the-browser.md) for where the drag preview runs |
| `CoursePrerequisiteList`, `CoursePrerequisite`, `CourseOfferingTerm`, `CurriculumRulesReader`, `checkPrerequisites`, `checkOfferingTerm` | 1.2, 2.4 | F4, F5, F12 | [ADR 0011](adr/0011-curriculum-administration.md) |
| `ProgramAdminGrant`, `GlobalAdminGrant`, `AdminWriteService`, the five administration services and controllers, `AdminView` and its sections | 1.3, 3.3, 4 | F12 | [ADR 0011](adr/0011-curriculum-administration.md) |
| `Guide`, `GuideText`, `GuideContent`, `GuidesService` | 1.5, 3.4 | F11 | [ADR 0010](adr/0010-public-pages-and-guide-content.md) |
| `AiUsage`, `LlmService`, `GatewayLlmService`, `AiCostGuard`, `ModelClient` | 1.1, 3.4 | F6 goal box and F8 (the gateway) | [ADR 0003](adr/0003-language-model-scope.md) |
| `AcademicCalendarEvent`, `AcademicCalendarService`, `AcademicCalendarController`, `CalendarView`, `CalendarAdmin` | 1.6, 3.5, 4 | F10 school dates (the dates, `/calendar` and `/admin/calendar`) | [ADR 0017](adr/0017-academic-calendar.md) |
| `Notification`, `NotificationsService`, `NotificationSchedule`, `NotificationsController`, `Clock`, `TranscriptSave`, `NotificationsView`, `UnreadBadge`, `useUnread` | 1.8, 3.6, 4 | F10 notification inbox | [ADR 0018](adr/0018-notification-inbox.md) |
| `PlanShare`, `SharingService`, `PlanShareController`, `SharedPlansController`, `SharePlanDialog`, `SharedPlanView` | 1.4, 1.7, 3.7, 4 | F9 shared plans | [ADR 0010](adr/0010-public-pages-and-guide-content.md), amendment of 25 November 2026 |

Which features have an API and a screen is in the [README feature table](../../README.md#what-is-built). The stack these classes are written in is [ADR 0001](adr/0001-technology-stack.md); how they are tested in a browser is [ADR 0008](adr/0008-browser-testing.md).
