import { describe, expect, it } from 'vitest';
import {
  MASTER_FOOD_CATALOG,
  QUICK_VEGETABLE_IDS,
  toFoodInput,
} from './masterFoodCatalog';

describe('MASTER_FOOD_CATALOG integrity', () => {
  it('contains >= 80 foods across staple, meat_egg, and vegetable', () => {
    expect(MASTER_FOOD_CATALOG.length).toBeGreaterThanOrEqual(80);
    const staples = MASTER_FOOD_CATALOG.filter((f) => f.category === 'staple');
    const meats = MASTER_FOOD_CATALOG.filter((f) => f.category === 'meat_egg');
    const vegs = MASTER_FOOD_CATALOG.filter((f) => f.category === 'vegetable');

    expect(staples.length).toBeGreaterThanOrEqual(20);
    expect(meats.length).toBeGreaterThanOrEqual(25);
    expect(vegs.length).toBeGreaterThanOrEqual(25);
  });

  it('has unique IDs and names, non-negative numbers, and physically valid per_100g macros', () => {
    const ids = new Set<string>();
    const names = new Set<string>();

    for (const entry of MASTER_FOOD_CATALOG) {
      expect(ids.has(entry.id)).toBe(false);
      expect(names.has(entry.name)).toBe(false);
      ids.add(entry.id);
      names.add(entry.name);

      expect(entry.caloriesKcal).toBeGreaterThanOrEqual(0);
      expect(entry.carbsG).toBeGreaterThanOrEqual(0);
      expect(entry.proteinG).toBeGreaterThanOrEqual(0);
      expect(entry.fatG).toBeGreaterThanOrEqual(0);

      if (entry.basisType === 'per_100g' || entry.basisType === 'per_100ml') {
        expect(entry.carbsG + entry.proteinG + entry.fatG).toBeLessThanOrEqual(102);
      }

      const converted = toFoodInput(entry);
      expect(converted.name).toBe(entry.name);
      expect(converted.category).toBe(entry.category);
      expect(converted.source).toBe('manual');
    }

    for (const qid of QUICK_VEGETABLE_IDS) {
      expect(ids.has(qid)).toBe(true);
    }
  });
});
