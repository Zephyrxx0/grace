import { describe, it } from 'vitest';
import { useFreshCampaign } from './helpers';
import {
  finalBoardCheck, step1Seed, step2PlanAndApprove, step3ClaimPickup, step4UrgentNeed,
  step5CancelPine, step6RevisedPlan, step7PartialReceive, step8Resolve, type Seq,
} from './sequence-steps';

useFreshCampaign();

describe('backend sequence over HTTP', () => {
  it('plan → claim/pickup → need change → cancel → replan → partial receive → resolve', async () => {
    const s = { tokens: {}, rev: 0, movements: 0, tasks: {}, availNorth: 0 } as unknown as Seq;
    await step1Seed(s);
    await step2PlanAndApprove(s);
    await step3ClaimPickup(s);
    await step4UrgentNeed(s);
    await step5CancelPine(s);
    await step6RevisedPlan(s);
    await step7PartialReceive(s);
    await step8Resolve(s);
    await finalBoardCheck(s);
  });
});
