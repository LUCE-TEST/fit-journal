import type { DietFormula, MacroTargets } from '../../types/domain';

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

const WEIGHT_ALIASES = new Set(['weight', 'w', '体重']);
const ALLOWED_FUNCTIONS = new Set(['round', 'max', 'min', 'abs']);

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < input.length && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') {
          dotCount++;
          if (dotCount > 1) {
            throw new Error(`数字格式无效: "${numStr}."`);
          }
        }
        numStr += input[i];
        i++;
      }
      if (numStr === '.') {
        throw new Error('孤立的小数点 "." 无效');
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) {
        throw new Error(`数值超出范围: ${numStr}`);
      }
      tokens.push({ type: 'number', value });
      continue;
    }

    if (/[a-zA-Z_\u4e00-\u9fa5]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_\u4e00-\u9fa5]/.test(input[i])) {
        ident += input[i];
        i++;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    // 支持中文乘除号与中文括号常见输入
    if (ch === '×') {
      tokens.push({ type: 'op', value: '*' });
      i++;
      continue;
    }
    if (ch === '÷') {
      tokens.push({ type: 'op', value: '/' });
      i++;
      continue;
    }
    if (ch === '（') {
      tokens.push({ type: 'paren', value: '(' });
      i++;
      continue;
    }
    if (ch === '）') {
      tokens.push({ type: 'paren', value: ')' });
      i++;
      continue;
    }
    if (ch === '，') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    throw new Error(`公式中包含不支持的字符: "${ch}"`);
  }

  return tokens;
}

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly weightKg: number
  ) {}

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error('公式不能为空');
    }
    const result = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error('公式末尾存在无法解析的多余符号');
    }
    if (!Number.isFinite(result)) {
      throw new Error('计算结果无效（非有限数字）');
    }
    return result;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        this.consume();
        const right = this.parseTerm();
        left = t.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.value === '*' || t.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        if (t.value === '/') {
          if (right === 0) {
            throw new Error('公式中出现除以 0 的运算');
          }
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const t = this.peek();
    if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
      this.consume();
      const val = this.parseUnary();
      return t.value === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const t = this.peek();
    if (!t) {
      throw new Error('公式不完整，缺少数值或变量');
    }

    if (t.type === 'number') {
      this.consume();
      return t.value;
    }

    if (t.type === 'ident') {
      this.consume();
      if (WEIGHT_ALIASES.has(t.value)) {
        return this.weightKg;
      }
      if (ALLOWED_FUNCTIONS.has(t.value)) {
        const next = this.peek();
        if (next?.type !== 'paren' || next.value !== '(') {
          throw new Error(`函数 ${t.value} 后需要紧跟括号 ()`);
        }
        this.consume(); // '('
        const args: number[] = [this.parseExpression()];
        while (this.peek()?.type === 'comma') {
          this.consume();
          args.push(this.parseExpression());
        }
        const close = this.peek();
        if (close?.type !== 'paren' || close.value !== ')') {
          throw new Error(`函数 ${t.value} 缺少右括号 ")"`);
        }
        this.consume();
        return this.applyFunction(t.value, args);
      }
      throw new Error(`未知变量 "${t.value}"，请使用 weight 代表体重(kg)`);
    }

    if (t.type === 'paren' && t.value === '(') {
      this.consume();
      const val = this.parseExpression();
      const close = this.peek();
      if (close?.type !== 'paren' || close.value !== ')') {
        throw new Error('括号未正确闭合，缺少 ")"');
      }
      this.consume();
      return val;
    }

    throw new Error('公式语法有误，请检查括号或运算符位置');
  }

  private applyFunction(name: string, args: number[]): number {
    switch (name) {
      case 'round':
        return Math.round(args[0]);
      case 'abs':
        return Math.abs(args[0]);
      case 'max':
        return Math.max(...args);
      case 'min':
        return Math.min(...args);
      default:
        throw new Error(`不支持的函数: ${name}`);
    }
  }
}

export function validateFormulaExpression(expr: string, sampleWeightKg = 65): {
  valid: boolean;
  error?: string;
  sampleResult?: number;
} {
  try {
    const val = evaluateFormulaExpression(expr, sampleWeightKg);
    return { valid: true, sampleResult: val };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : '公式解析失败',
    };
  }
}

export function evaluateFormulaExpression(expr: string, weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new Error('体重必须为大于 0 的有效数字');
  }
  const tokens = tokenize(expr);
  const parser = new Parser(tokens, weightKg);
  const raw = parser.parse();
  if (raw < 0) {
    throw new Error('营养素计算结果不能为负数，请调整公式');
  }
  return Math.round(raw * 10) / 10;
}

export function calculateMacroTargets(
  formula: Pick<DietFormula, 'carbsExpr' | 'proteinExpr' | 'fatExpr'>,
  weightKg: number
): MacroTargets {
  const carbsG = Math.round(evaluateFormulaExpression(formula.carbsExpr, weightKg));
  const proteinG = Math.round(evaluateFormulaExpression(formula.proteinExpr, weightKg));
  const fatG = Math.round(evaluateFormulaExpression(formula.fatExpr, weightKg));
  const caloriesKcal = Math.round(carbsG * 4 + proteinG * 4 + fatG * 9);
  return {
    carbsG,
    proteinG,
    fatG,
    caloriesKcal,
  };
}

/**
 * 如果表达式形如 "weight * 2.2" 或 "2.2 * weight"，提取其单倍系数用于快捷系数模式回显。
 */
export function extractSimpleMultiplier(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, '').toLowerCase();
  const matchA = /^(?:weight|w|体重)\*([0-9]+(?:\.[0-9]+)?)$/.exec(cleaned);
  if (matchA) return Number(matchA[1]);
  const matchB = /^([0-9]+(?:\.[0-9]+)?)\*(?:weight|w|体重)$/.exec(cleaned);
  if (matchB) return Number(matchB[1]);
  return null;
}

export const DEFAULT_FORMULA_PRESETS: Array<Omit<DietFormula, 'id' | 'createdAt'>> = [
  {
    name: '标准减脂（均衡）',
    description: '适合稳步减脂期：中等碳水 + 高蛋白 + 适中脂肪',
    mode: 'multiplier',
    carbsExpr: 'weight * 2.0',
    proteinExpr: 'weight * 1.8',
    fatExpr: 'weight * 0.7',
    isPreset: true,
  },
  {
    name: '低碳燃脂日',
    description: '适合控糖/低活动量日：降低碳水，提高蛋白质饱腹感',
    mode: 'multiplier',
    carbsExpr: 'weight * 1.2',
    proteinExpr: 'weight * 2.0',
    fatExpr: 'weight * 0.8',
    isPreset: true,
  },
  {
    name: '高碳恢复日',
    description: '适合大运动量或碳循环高碳日，补充肌糖原',
    mode: 'multiplier',
    carbsExpr: 'weight * 3.5',
    proteinExpr: 'weight * 1.6',
    fatExpr: 'weight * 0.6',
    isPreset: true,
  },
  {
    name: '日常维持',
    description: '适合体重达标后的日常均衡保持',
    mode: 'multiplier',
    carbsExpr: 'weight * 3.0',
    proteinExpr: 'weight * 1.6',
    fatExpr: 'weight * 0.9',
    isPreset: true,
  },
];
