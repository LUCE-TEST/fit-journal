export const VISION_PRESETS = {
  dashscope: {
    label: '阿里云百炼 · 通义千问 VL',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen3-vl-plus',
  },
  zhipu: {
    label: '智谱开放平台 · GLM-4V-Flash（免费）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4v-flash',
  },
  custom: {
    label: '自定义 OpenAI 兼容视觉接口',
    baseUrl: '',
    model: '',
  },
};

export function maskApiKey(key) {
  const s = String(key || '').trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 5)}****${s.slice(-4)}`;
}

function round1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function toNumberOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseVisionNutritionJson(rawContent) {
  const text = String(rawContent || '').trim();
  if (!text) {
    throw new Error('视觉模型未返回有效内容');
  }

  // 优先剥离 ```json ... ``` 代码块或抓取首个 JSON 对象
  let jsonStr = text;
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenceMatch) {
    jsonStr = fenceMatch[1].trim();
  } else {
    const braceStart = text.indexOf('{');
    const braceEnd = text.lastIndexOf('}');
    if (braceStart >= 0 && braceEnd > braceStart) {
      jsonStr = text.slice(braceStart, braceEnd + 1);
    }
  }

  let data;
  try {
    data = JSON.parse(jsonStr);
  } catch {
    throw new Error('视觉模型返回格式无法解析为 JSON，请重试或换一张清晰照片');
  }

  const rawBasis = String(data.basisType || data.basis_type || 'per_100g');
  const basisType =
    rawBasis === 'per_100ml' || rawBasis === 'per_serving'
      ? rawBasis
      : 'per_100g';

  const servingSizeG =
    basisType === 'per_serving'
      ? toNumberOrNull(data.servingSizeG ?? data.serving_size_g)
      : 100;

  const energyKj = toNumberOrNull(data.energyKj ?? data.energy_kj);
  const rawKcal = toNumberOrNull(data.caloriesKcal ?? data.calories_kcal);
  const carbsG = round1(toNumberOrNull(data.carbsG ?? data.carbs_g) ?? 0);
  const proteinG = round1(toNumberOrNull(data.proteinG ?? data.protein_g) ?? 0);
  const fatG = round1(toNumberOrNull(data.fatG ?? data.fat_g) ?? 0);

  const macroKcal = Math.round(carbsG * 4 + proteinG * 4 + fatG * 9);
  const caloriesKcal =
    rawKcal !== null && rawKcal > 0
      ? Math.round(rawKcal)
      : energyKj !== null && energyKj > 0
        ? Math.round(energyKj / 4.184)
        : macroKcal;

  const warnings = [];
  if (carbsG === 0 && proteinG === 0 && fatG === 0 && caloriesKcal === 0) {
    warnings.push('未能从图中提取到有效营养数值，请确认照片包含营养成分表');
  } else if (caloriesKcal > 0 && macroKcal > 0) {
    const diffRatio =
      Math.abs(caloriesKcal - macroKcal) / Math.max(caloriesKcal, 1);
    if (diffRatio > 0.25 && Math.abs(caloriesKcal - macroKcal) > 30) {
      warnings.push(
        `标注热量 (${caloriesKcal} kcal) 与三大营养素估算值 (${macroKcal} kcal) 存在偏差，请核对后保存`
      );
    }
  }

  const rawCategory = String(data.category || '').trim();
  let category =
    rawCategory === 'staple' ||
    rawCategory === 'meat_egg' ||
    rawCategory === 'vegetable'
      ? rawCategory
      : null;
  if (!category) {
    if (
      /西兰花|生菜|油麦菜|菠菜|黄瓜|番茄|西红柿|圣女果|青菜|蔬菜/.test(
        String(data.name || '')
      )
    ) {
      category = 'vegetable';
    } else if (carbsG * 4 >= proteinG * 4 && carbsG * 4 >= fatG * 9) {
      category = 'staple';
    } else {
      category = 'meat_egg';
    }
  }

  return {
    name: String(data.name || '').trim(),
    brand: String(data.brand || '').trim(),
    category,
    basisType,
    servingSizeG,
    energyKj: energyKj !== null ? Math.round(energyKj) : null,
    caloriesKcal,
    carbsG,
    proteinG,
    fatG,
    warnings,
  };
}

const NUTRITION_VISION_PROMPT = `你是一个专业的中国预包装食品标签（GB 28050）与烘焙贴纸营养成分表识别助手。
请仔细读取图片中的食品名称、品牌和「营养成分表」，严格忽略右侧的「NRV% / 营养素参考值%」百分比列，只提取左侧实际的营养素数值。

请只输出一个纯 JSON 对象（不要任何多余解释），字段如下：
{
  "name": "食品名称（如 榴莲千层、全麦吐司；看不清填空字符串）",
  "brand": "品牌名称（如 Angelia 安旗、桂格；没有则填空字符串）",
  "category": "staple 或 meat_egg 或 vegetable（主食/谷物/米面/面包/甜点填 staple；肉蛋奶/蛋白/坚果油脂填 meat_egg；蔬菜菌菇填 vegetable）",
  "basisType": "per_100g 或 per_100ml 或 per_serving",
  "servingSizeG": 100,
  "energyKj": 数字或null（表格中的千焦 kJ 数值，若表里只有千卡则填null）,
  "caloriesKcal": 整数（千卡 kcal 数值；若原表只写了千焦 kJ，请按 energyKj / 4.184 四舍五入换算成 kcal）,
  "carbsG": 数字（碳水化合物克数，纯数字）,
  "proteinG": 数字（蛋白质克数，纯数字）,
  "fatG": 数字（脂肪克数，纯数字）
}

注意：
1. 若表头写「每100g / 每100克」，basisType 填 "per_100g"，servingSizeG 填 100；
2. 若表头写「每100mL / 每100毫升」，basisType 填 "per_100ml"，servingSizeG 填 100；
3. 若表头写「每份（XX克）」或「每支/每包」，basisType 填 "per_serving"，servingSizeG 填对应克数（不知道填 null）；
4. 绝对不要把 NRV% 百分比当成克数！确保数值与标签完全一致。`;

export async function recognizeNutritionWithVision({
  imageDataUrl,
  baseUrl,
  apiKey,
  model,
  fetchImpl = fetch,
}) {
  const endpoint = `${String(baseUrl || '').replace(/\/+$/, '')}/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 600,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: NUTRITION_VISION_PROMPT },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    let json = {};
    try {
      json = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      // ignore non-json error text
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('视觉模型 API Key 无效或无权限，请检查 Key 是否填写正确');
      }
      if (res.status === 429) {
        throw new Error('视觉模型请求过于频繁或额度不足，请稍后再试');
      }
      const msg =
        json?.error?.message ||
        json?.message ||
        `视觉模型接口返回错误 (${res.status})`;
      throw new Error(msg);
    }

    const content = json?.choices?.[0]?.message?.content;
    const textContent = Array.isArray(content)
      ? content
          .map((part) => (typeof part?.text === 'string' ? part.text : ''))
          .join('\n')
      : String(content || '');

    const parsed = parseVisionNutritionJson(textContent);
    return {
      ...parsed,
      model,
      rawText: textContent,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI 视觉识别超时（35 秒），请重试或裁剪图片后再试');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
