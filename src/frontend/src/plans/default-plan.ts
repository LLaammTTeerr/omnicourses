import { createPlan, type CreatePlanBody, type Plan } from './api.js';

type DefaultPlanMaker = (userId: string, body: CreatePlanBody) => Promise<Plan>;
type Making = { userId: string; made: Promise<Plan>; madeAt: number | null };

let making: Making | null = null;
let plansMade = 0;

export function defaultPlanMakerBeforeListing(): DefaultPlanMaker {
  const listedAfter = plansMade;
  const reusable = (userId: string) => making?.userId === userId && (making.madeAt === null || making.madeAt > listedAfter);
  return (userId, body) => {
    if (reusable(userId)) return making!.made;
    const mine: Making = { userId, made: createPlan(body), madeAt: null };
    making = mine;
    mine.made.then(
      () => (mine.madeAt = ++plansMade),
      () => {
        if (making === mine) making = null;
      },
    );
    return mine.made;
  };
}
