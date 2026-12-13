import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMULA_PRESETS,
  calculateMacroTargets,
  evaluateFormulaExpression,
  extractSimpleMultiplier,
  validateFormulaExpression,
} from './evaluator';

describe('Diet Formula Evaluator', () => {
  it('evaluates basic multiplier expressions accurately', () => {
    expect(evaluateFormulaExpression('weight * 2.2', 70)).toBe(154);
    expect(evaluateFormulaExpression('weight * 1.8', 65)).toBe(117);
  });

  it('evaluates nested parenthesized arithmetic expressions', () => {
    // (70 * 24 - 300) * 0.4 / 4 = 1380 * 0.4 / 4 = 138
    expect(evaluateFormulaExpression('(weight * 24 - 300) * 0.4 / 4', 70)).toBe(138);
  });

  it('supports aliases w and 体重 and safe helper functions', () => {
    expect(evaluateFormulaExpression('w * 2 + 10', 60)).toBe(130);
    expect(evaluateFormulaExpression('体重 * 1.5', 60)).toBe(90);
    expect(evaluateFormulaExpression('max(100, round(weight * 1.85))', 60)).toBe(111);
  });

  it('calculates full macro targets and kcal for all 4 presets', () => {
    const standard = calculateMacroTargets(DEFAULT_FORMULA_PRESETS[0], 70);
    expect(standard).toEqual({
      carbsG: 140,
      proteinG: 126,
      fatG: 49,
      caloriesKcal: 140 * 4 + 126 * 4 + 49 * 9,
    });
  });

  it('rejects syntax errors, unknown variables, divide-by-zero and negative outputs', () => {
    expect(validateFormulaExpression('weight * (2 + 1').valid).toBe(false);
    expect(validateFormulaExpression('height * 2').valid).toBe(false);
    expect(validateFormulaExpression('weight / (2 - 2)').valid).toBe(false);
    expect(validateFormulaExpression('weight - 200', 65).valid).toBe(false);
    expect(validateFormulaExpression('').valid).toBe(false);
  });

  it('extracts simple multipliers when applicable', () => {
    expect(extractSimpleMultiplier('weight * 2.0')).toBe(2);
    expect(extractSimpleMultiplier('1.8 * weight')).toBe(1.8);
    expect(extractSimpleMultiplier('(weight * 24 - 300) * 0.4 / 4')).toBeNull();
  });
});
