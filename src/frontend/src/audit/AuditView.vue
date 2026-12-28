<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import PrintButton from '../components/PrintButton.vue';
import { runThenFocus } from '../focus.js';
import { RouterLink, useRoute } from 'vue-router';
import { courseName, localGroupName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { termName } from '../terms.js';
import type { CourseCoverage, DegreeAudit, GraduationCondition, GroupCoverage } from './api.js';
import AuditGate from './AuditGate.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { combinedNamesOf, conditionFor, conditionLabel, formatScore, groupName, hasCreditsLeftOutOfLoad, hasPassedCreditsLeftOut, notPassedByStatus, shownGroups, unfinishedOptions, useAudit, withoutOwnCondition } from './present.js';

const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);

const retry = runThenFocus(reload, heading);

const route = useRoute();
watch(
  () => [status.value, route.hash] as const,
  async ([loaded, hash]) => {
    if (loaded !== 'loaded' || !hash) return;
    await nextTick();
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  },
  { immediate: true },
);

const score = (value: number | null) => formatScore(value, locale.lang) ?? '–';

function outcome(course: Pick<CourseCoverage, 'grade' | 'result'>): string {
  if (course.grade !== null) return score(course.grade);
  if (course.result === 'exempt' || course.result === 'pass' || course.result === 'fail') return m.value.results[course.result];
  return '–';
}

function missingLine(a: DegreeAudit, group: GroupCoverage): string {
  if (withoutOwnCondition(a, group)) {
    const names = combinedNamesOf(a, group.id);
    return names.length ? m.value.seeCombined(names.join(', ')) : m.value.noMinimum;
  }
  if (group.met) return m.value.nothingMissing;
  const parts: string[] = [];
  if (group.remainingCredits) parts.push(m.value.missingCredits(group.remainingCredits));
  if (group.inProgressCredits) parts.push(group.remainingCredits ? m.value.inProgress(group.inProgressCredits) : m.value.awaiting(group.inProgressCredits));
  const options = unfinishedOptions(group, locale.lang);
  if (options) parts.push(options);
  for (const { status: courseStatus, codes } of notPassedByStatus(group)) parts.push(`${m.value.statuses[courseStatus]}: ${codes.join(', ')}`);
  return parts.join(' · ');
}

const groupCondition = (a: DegreeAudit, id: string) => conditionFor(a, 'requirement_group', id);
const combinedCondition = (a: DegreeAudit, id: string) => conditionFor(a, 'combined_minimum', id);
const stateGlyph = (condition: GraduationCondition) => (condition.status === 'met' ? '✓' : condition.status === 'not_met' ? '○' : '?');

usePageTitle(() => m.value.auditTitle);
</script>

<template>
  <div class="page audit-page">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.auditTitle }}</h1>
        <p>{{ m.auditLead }}</p>
        <p v-if="audit" class="small t3" data-test="who">{{ m.curriculum(audit.curriculumCode, audit.credits.yearLevel) }}</p>
      </div>
      <div class="head-actions">
        <RouterLink class="btn" :to="{ name: 'grades' }">{{ m.gradesTitle }}</RouterLink>
        <RouterLink class="btn" :to="{ name: 'transcript' }"><Icon name="file" size="sm" />{{ m.openTranscript }}</RouterLink>
        <PrintButton />
      </div>
    </header>

    <AuditGate :status="status" :data="data" @retry="retry">
      <template #default="{ audit: a }">
        <section id="graduation" class="card au-summary" aria-labelledby="au-graduation-title">
          <h2 id="au-graduation-title" class="sr-only">{{ m.graduation }}</h2>
          <div class="au-sum-row">
            <div class="au-fig" data-test="graduation">
              <span class="label">{{ m.graduation }}</span>
              <span :class="['chip', a.graduation.status === 'done' ? 'ok' : 'warn']" data-test="graduation-status">
                <Icon :name="a.graduation.status === 'done' ? 'check' : 'alert'" size="sm" />
                {{ a.graduation.status === 'done' ? m.graduationDone : m.graduationNotYet }}
              </span>
            </div>
            <div class="au-fig" data-test="credits">
              <span class="label">{{ m.creditsTitle }}</span>
              <b data-test="credits-toward-total">{{ m.creditsOf(a.credits.towardTotal, a.credits.totalRequired) }}</b>
              <span class="small t2">
                <template v-if="a.credits.remaining !== null"><span data-test="credits-remaining">{{ m.remaining(a.credits.remaining) }}</span> · </template>
                <span data-test="credits-in-progress">{{ m.inProgress(a.credits.inProgressTowardTotal) }}</span>
              </span>
              <span class="small t2" data-test="credits-accumulated">{{ m.accumulated(a.credits.accumulated) }}</span>
              <span v-if="a.credits.accumulated > a.credits.towardTotal" class="small t2" data-test="credits-excluded">
                {{ m.creditsExcluded(a.credits.accumulated - a.credits.towardTotal) }}
              </span>
            </div>
            <div class="au-fig" data-test="gpa">
              <span class="label">{{ m.gpaTitle }}</span>
              <dl class="au-dl small">
                <dt>{{ m.average }}</dt><dd data-test="gpa-average">{{ score(a.gpa.average) }}</dd>
                <dt>{{ m.accumulatedAverage }}</dt><dd data-test="gpa-accumulated-average">{{ score(a.gpa.accumulatedAverage) }}</dd>
                <dt>{{ m.fourPoint }}</dt><dd data-test="gpa-four-point">{{ score(a.gpa.accumulatedAverageFourPoint) }}</dd>
                <dt>{{ m.classification }}</dt><dd data-test="gpa-classification">{{ a.gpa.classification ? m.classifications[a.gpa.classification] : '–' }}</dd>
              </dl>
            </div>
          </div>

          <div class="au-conditions">
            <div v-if="a.graduation.unmet.length" data-test="conditions-unmet">
              <h3>{{ m.unmetTitle }}</h3>
              <ul>
                <li v-for="c in a.graduation.unmet" :key="c.id"><span class="state todo" aria-hidden="true">{{ stateGlyph(c) }}</span> {{ conditionLabel(a, c, m, locale.lang) }} <span class="cite">{{ c.citation }}</span></li>
              </ul>
            </div>
            <div v-if="a.graduation.met.length" data-test="conditions-met">
              <h3>{{ m.metTitle }}</h3>
              <ul>
                <li v-for="c in a.graduation.met" :key="c.id"><span class="state ok" aria-hidden="true">{{ stateGlyph(c) }}</span> {{ conditionLabel(a, c, m, locale.lang) }} <span class="cite">{{ c.citation }}</span></li>
              </ul>
            </div>
            <div v-if="a.graduation.notChecked.length" data-test="conditions-not-checked">
              <h3>{{ m.notCheckedTitle }}</h3>
              <p class="small t2">{{ m.notCheckedText }}</p>
              <ul>
                <li v-for="c in a.graduation.notChecked" :key="c.id"><span class="state" aria-hidden="true">{{ stateGlyph(c) }}</span> {{ conditionLabel(a, c, m, locale.lang) }} <span class="cite">{{ c.citation }}</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section
          v-for="{ group, colour, glyph } in shownGroups(a)"
          :id="`group-${group.id}`"
          :key="group.id"
          :class="['card', 'au-group', groupClass(colour)]"
          :aria-labelledby="`au-group-${group.id}`"
          data-test="group"
          :data-group="group.id"
        >
          <div class="au-group-head">
            <span class="glyph" aria-hidden="true">{{ glyph }}</span>
            <div class="au-group-title">
              <h2 :id="`au-group-${group.id}`">{{ localGroupName(group, locale.lang) }}</h2>
              <p class="small t3">
                {{ m.kinds[group.kind] }} ·
                <template v-if="group.requiredCredits !== null">{{ m.groupCredits(group.passedCredits, group.requiredCredits) }}</template>
                <template v-else>{{ combinedNamesOf(a, group.id).length ? m.noMinimumIn(combinedNamesOf(a, group.id).join(', ')) : m.noMinimum }}</template>
                <template v-if="group.inProgressCredits"> · {{ m.inProgress(group.inProgressCredits) }}</template>
              </p>
              <p v-if="group.overflowInCredits || group.overflowOutCredits" class="small t2">
                <template v-if="group.overflowInCredits">{{ m.overflowIn(group.overflowInCredits) }}</template>
                <template v-if="group.overflowInCredits && group.overflowOutCredits"> · </template>
                <template v-if="group.overflowOutCredits">{{ m.overflowOut(group.overflowOutCredits, groupName(a, group.overflowToGroupId, locale.lang)) }}</template>
              </p>
            </div>
            <span v-if="withoutOwnCondition(a, group)" class="chip" data-test="group-state">{{ m.byCombined }}</span>
            <span v-else :class="['chip', group.met ? 'ok' : 'warn']" data-test="group-state">{{ group.met ? `✓ ${m.met}` : `○ ${m.notMet}` }}</span>
          </div>

          <div class="au-missing" data-test="missing">
            <p><b>{{ m.missing }}:</b>{{ ` ${missingLine(a, group)}` }}</p>
            <span v-if="groupCondition(a, group.id)" class="cite">{{ m.citation }}: {{ groupCondition(a, group.id)!.citation }}</span>
          </div>

          <div class="table-wrap">
            <table class="table au-courses" :aria-label="m.courseTable(localGroupName(group, locale.lang))">
              <thead>
                <tr>
                  <th scope="col">{{ m.code }}</th>
                  <th scope="col">{{ m.course }}</th>
                  <th scope="col" class="r">{{ m.credits }}</th>
                  <th scope="col">{{ m.status }}</th>
                  <th scope="col" class="r">{{ m.grade }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="course in group.courses" :key="course.code" :class="`st-${course.status}`" :data-test="`course-${course.code}`">
                  <td><span class="code">{{ course.code }}</span></td>
                  <td class="au-course-name">
                    {{ courseName(course, locale.lang) }}
                    <template v-if="!course.countsTowardTotal">{{ ' ' }}<span class="chip">{{ m.outsideTotal }}</span></template>
                    <template v-if="!course.countsTowardGpa">{{ ' ' }}<span class="chip">{{ m.outsideGpa }}</span></template>
                  </td>
                  <td class="r" :data-label="m.credits">{{ course.credits }}</td>
                  <td class="au-course-status" :data-label="m.status">
                    <span :class="['status', course.status]">{{ m.statuses[course.status] }}</span>
                    <span v-if="groupName(a, course.countedInGroupId, locale.lang)" class="small t3">
                      · {{ m.countedIn(groupName(a, course.countedInGroupId, locale.lang)!) }}
                    </span>
                  </td>
                  <td class="r" :data-label="m.grade">{{ outcome(course) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-if="a.combinedMinimums.length" class="card" aria-labelledby="au-combined-title">
          <h2 id="au-combined-title">{{ m.combinedTitle }}</h2>
          <ul class="au-list">
            <li v-for="combined in a.combinedMinimums" :id="`combined-${combined.id}`" :key="combined.id" data-test="combined">
              <div class="au-list-head">
                <b>{{ combined.name }}</b>
                <span :class="['chip', combined.met ? 'ok' : 'warn']">{{ combined.met ? `✓ ${m.met}` : `○ ${m.notMet}` }}</span>
              </div>
              <p class="small t2">
                {{ m.combinedCredits(combined.credits, combined.creditsMin)
                }}<template v-if="combined.inProgressCredits"> · {{ m.inProgress(combined.inProgressCredits) }}</template
                ><template v-if="!combined.met && combined.remainingCredits"> · {{ m.missing }}: {{ m.missingCredits(combined.remainingCredits) }}</template>
              </p>
              <p class="small t3">{{ m.combinedOf(combined.groupIds.map((id) => groupName(a, id, locale.lang) ?? id).join(', ')) }}</p>
              <p v-if="combined.officialNotes" class="small t3">{{ combined.officialNotes }}</p>
              <span v-if="combinedCondition(a, combined.id)" class="cite">{{ m.citation }}: {{ combinedCondition(a, combined.id)!.citation }}</span>
            </li>
          </ul>
        </section>

        <section v-if="a.terms.length" class="card flush" aria-labelledby="au-terms-title">
          <div class="card-head"><h2 id="au-terms-title">{{ m.termsTitle }}</h2></div>
          <div class="table-wrap">
            <table class="table au-terms" data-test="terms">
              <thead>
                <tr>
                  <th scope="col">{{ m.term }}</th>
                  <th scope="col" class="r">{{ m.load }}</th>
                  <th scope="col" class="r" :title="m.passedHint" data-test="term-passed-header">{{ m.passed }}</th>
                  <th scope="col" class="r">{{ m.termAverage }}</th>
                  <th scope="col" class="r">{{ m.cumulative }}</th>
                  <th scope="col">{{ m.status }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in a.terms" :key="`${t.term.year}-${t.term.number}`" :data-test="`term-${t.term.year}-${t.term.number}`">
                  <td class="au-term-name">
                    <b>{{ termName(t.term, locale.lang) }}</b>
                    <span v-if="t.kind" class="small t3"><br />{{ m.termKinds[t.kind] }}<template v-if="t.caps"> · {{ m.caps(t.caps.min, t.caps.max) }}</template></span>
                  </td>
                  <td class="r" :data-label="m.load">
                    <span data-test="term-credits">{{ t.loadCredits }}</span>
                    <span v-if="hasCreditsLeftOutOfLoad(t)" class="small t3" data-test="term-exempt-note"><br />{{ m.exemptNotCounted }}</span>
                  </td>
                  <td class="r" :data-label="m.passed">
                    <span data-test="term-passed">{{ t.passedCredits }}</span>
                    <span v-if="hasPassedCreditsLeftOut(t)" class="small t3" data-test="term-passed-note"><br />{{ m.passedHint }}</span>
                  </td>
                  <td class="r" :data-label="m.termAverage" data-test="term-average">{{ score(t.average) }}</td>
                  <td class="r" :data-label="m.cumulative" data-test="term-cumulative">{{ score(t.cumulativeAccumulatedAverage) }}</td>
                  <td class="au-term-status" :data-label="m.status">
                    <span v-if="t.capViolations.length === 0 && t.caps" class="small t3">{{ m.noViolation }}</span>
                    <div v-for="v in t.capViolations" :key="v.rule" class="au-violation" data-test="cap-violation">
                      <span class="chip warn">{{ m.capRules[v.rule](v.credits, v.limit) }}</span>
                      <span class="cite">{{ v.citation }}</span>
                      <span class="small t3" data-test="cap-route">{{ m.capRoutes[v.rule] }}</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-if="a.unmatchedCourses.length" class="card" aria-labelledby="au-unmatched-title" data-test="unmatched">
          <h2 id="au-unmatched-title">{{ m.unmatchedTitle }}</h2>
          <p class="small t2">{{ m.unmatchedText }}</p>
          <ul class="au-list">
            <li v-for="course in a.unmatchedCourses" :key="course.code">
              <span><span class="code">{{ course.code }}</span>{{ ` ${course.name} · ${m.creditsShort(course.credits)} · ${outcome(course)}` }}</span>
            </li>
          </ul>
        </section>

        <section v-if="a.warnings.length" class="card" aria-labelledby="au-warnings-title" data-test="warnings">
          <h2 id="au-warnings-title">{{ m.warningsTitle }}</h2>
          <ul class="au-list">
            <li v-for="w in a.warnings" :key="`${w.code}-${w.courseCode}`" class="small">{{ m.warnings[w.code](w) }}</li>
          </ul>
        </section>

        <p class="small t3">{{ m.engineNote }}</p>
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.audit-page .au-sum-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
.au-fig { display: grid; gap: 6px; align-content: start; min-width: 0; }
.au-fig .label { font-size: 13px; font-weight: 650; color: var(--ink-3); }
.au-fig > b { font-size: 22px; letter-spacing: -0.02em; }
.au-fig .chip { white-space: normal; min-height: 30px; padding: 4px 12px; justify-self: start; }
.au-dl { display: grid; grid-template-columns: auto auto; gap: 2px 12px; margin: 0; justify-content: start; }
.au-dl dt { color: var(--ink-3); }
.au-dl dd { margin: 0; font-weight: 650; }
.au-conditions { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px; margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--line); }
.au-conditions h3 { margin-bottom: 6px; }
.au-conditions ul { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 6px; font-size: 14px; }
.au-conditions li { overflow-wrap: anywhere; }
.audit-page .state { font-weight: 650; color: var(--ink-3); }
.audit-page .state.ok { color: color-mix(in oklab, var(--ok) 80%, var(--ink)); }
.audit-page .state.todo { color: color-mix(in oklab, var(--warn) 80%, var(--ink)); }
.audit-page .cite {
  display: inline-block; font-size: 12px; font-weight: 600; color: var(--ink-3); padding: 0 6px; border-radius: 6px;
  border: 1px solid var(--edge); white-space: normal; overflow-wrap: anywhere;
}
.au-group { display: grid; gap: 12px; }
.audit-page :is(#graduation, .au-group, .au-list > li[id]) { scroll-margin-top: 16px; }
.au-group-head { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }
.au-group-title { flex: 1 1 160px; min-width: 0; display: grid; gap: 2px; }
.au-group-title h2 { overflow-wrap: anywhere; }
.au-group-head > .chip { white-space: nowrap; }
.au-missing { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; justify-content: space-between; font-size: 14px; padding: 10px 12px; border-radius: 10px; background: var(--c-soft); }
.au-courses td { padding: 8px 12px; }
.au-courses .chip { margin-left: 6px; min-height: 20px; font-size: 11.5px; }
.au-courses .status { font-weight: 650; font-size: 13px; }
.au-courses .status.passed { color: color-mix(in oklab, var(--ok) 80%, var(--ink)); }
.au-courses .status.failed { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.au-courses .status.in_progress { color: var(--c-ink); }
.au-courses .status.not_taken, .au-courses .status.counted_in_other_group { color: var(--ink-3); }
.au-list { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 12px; }
.au-list > li { display: grid; gap: 4px; justify-items: start; overflow-wrap: anywhere; }
.au-list-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.au-violation { display: grid; gap: 4px; justify-items: start; }
.au-violation + .au-violation { margin-top: 8px; }
.au-violation .chip { white-space: normal; }
.audit-page .page-head > div:first-child { flex: 1 1 360px; }
@media screen and (max-width: 760px) {
  .audit-page .au-sum-row { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 680px) {
  :is(.au-courses, .au-terms) thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  :is(.au-courses, .au-courses tbody, .au-terms, .au-terms tbody) { display: block; }
  .au-courses tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; padding: 10px 0; border-top: 1px solid var(--line); }
  .au-courses tbody tr:first-child { border-top: 0; }
  .au-terms tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; padding: 12px 16px; border-top: 1px solid var(--line); }
  .au-terms tbody tr:first-child { border-top: 0; }
  :is(.au-courses, .au-terms) td { display: block; padding: 0; border: 0; text-align: left; min-width: 0; }
  :is(.au-courses, .au-terms) td[data-label]::before { content: attr(data-label) ': '; color: var(--ink-3); font-size: 12.5px; font-weight: 600; }
  .au-courses td:first-child, .au-courses td.au-course-name, .au-courses td.au-course-status { grid-column: 1 / -1; }
  .au-courses td.au-course-name { font-weight: 600; overflow-wrap: anywhere; }
  .au-terms td.au-term-name, .au-terms td.au-term-status { grid-column: 1 / -1; }
  .au-terms td.au-term-status:empty { display: none; }
}
@media print {
  .audit-page .page-head p:not(.t3) { display: none; }
  .au-conditions { margin-top: 10px; padding-top: 10px; }
  .au-conditions ul { gap: 0; }
  .au-term-name b { white-space: nowrap; }
}
</style>
