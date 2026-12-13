export interface PlayedCases<Case, Outcome> {
  outcomeOf(c: Case): Promise<Outcome>;
  everyOutcome(): Promise<Outcome[]>;
}

export function playEachCaseOnce<Case extends { id: string }, Outcome>(cases: readonly Case[], play: (c: Case) => Promise<Outcome>): PlayedCases<Case, Outcome> {
  const outcomes = new Map<string, Promise<Outcome>>();
  const outcomeOf = (c: Case): Promise<Outcome> => {
    const outcome = outcomes.get(c.id) ?? play(c);
    outcomes.set(c.id, outcome);
    return outcome;
  };
  const everyOutcome = async (): Promise<Outcome[]> => {
    const all: Outcome[] = [];
    for (const c of cases) all.push(await outcomeOf(c));
    return all;
  };
  return { outcomeOf, everyOutcome };
}
