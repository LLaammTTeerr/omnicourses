import { createPlan, type CreatePlanBody, type Plan } from './api.js';

let making: { userId: string; made: Promise<Plan> } | null = null;

export function makeDefaultPlan(userId: string, body: CreatePlanBody): Promise<Plan> {
  if (making?.userId === userId) return making.made;
  const mine = { userId, made: createPlan(body) };
  making = mine;
  const settle = () => {
    if (making === mine) making = null;
  };
  mine.made.then(settle, settle);
  return mine.made;
}
