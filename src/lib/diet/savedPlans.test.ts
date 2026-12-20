import { describe, expect, it } from 'vitest';
import {
  computeBudgetDelta,
  scalePlanItemByAmount,
} from './savedPlans';
import { getNextCupMl } from '../water/waterSchedule';

describe('savedPlans helpers', () => {
  it('computes budget delta accurately when plan exceeds remaining calories', () => {
    const res = computeBudgetDelta(1513, 1402, 0);
    expect(res.remainingBefore).toBe(1402);
    expect(res.delta).toBe(111);
    expect(res.isOver).toBe(true);
    expect(res.afterRemaining).toBe(-111);
  });

  it('computes remaining calories when plan fits budget', () => {
    const res = computeBudgetDelta(620, 1402, 400);
    expect(res.remainingBefore).toBe(1002);
    expect(res.delta).toBe(-382);
    expect(res.isOver).toBe(false);
    expect(res.afterRemaining).toBe(382);
  });

  it('scales per_100g and per_serving items cleanly', () => {
    const rice = scalePlanItemByAmount(
      {
        id: 'f1',
        name: '熟白米饭',
        basisType: 'per_100g',
        servingSizeG: 100,
        caloriesKcal: 116,
        carbsG: 25.6,
        proteinG: 2.6,
        fatG: 0.3,
      },
      150
    );
    expect(rice.amountG).toBe(150);
    expect(rice.servings).toBeNull();
    expect(rice.caloriesKcal).toBe(174);
    expect(rice.carbsG).toBe(38.4);

    const egg = scalePlanItemByAmount(
      {
        id: 'f2',
        name: '水煮全蛋',
        basisType: 'per_serving',
        servingSizeG: 50,
        caloriesKcal: 72,
        carbsG: 0.6,
        proteinG: 6.3,
        fatG: 4.8,
      },
      2
    );
    expect(egg.amountG).toBe(100);
    expect(egg.servings).toBe(2);
    expect(egg.caloriesKcal).toBe(144);
    expect(egg.proteinG).toBe(12.6);
  });
});

describe('getNextCupMl', () => {
  it('returns exact remainder on final cup so 8x310 leaves 330mL instead of 20mL gap', () => {
    const r = getNextCupMl(2500, 8, 2170, 7);
    expect(r.avgCupMl).toBe(310);
    expect(r.nextMl).toBe(330);
    expect(r.isFinalRemainder).toBe(true);
  });

  it('returns exact remainder when remaining is less than one average cup', () => {
    const r = getNextCupMl(2500, 8, 2480, 8);
    expect(r.nextMl).toBe(20);
    expect(r.isFinalRemainder).toBe(true);
  });

  it('returns average cup during normal progress', () => {
    const r = getNextCupMl(2500, 8, 620, 2);
    expect(r.nextMl).toBe(310);
    expect(r.isFinalRemainder).toBe(false);
  });
});
