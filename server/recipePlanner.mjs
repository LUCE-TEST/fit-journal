import { matchServerCuratedRecipes } from './recipeCatalog.mjs';

export function parseRecipePlanJson(rawContent) {
  const text = String(rawContent || '').trim();
  if (!text) {
    throw new Error('大模型未返回有效菜谱内容');
  }

  let jsonStr = text;
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenceMatch) {
    jsonStr = fenceMatch[1].trim();
  } else {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      jsonStr = text.slice(start, end + 1);
    }
  }

  const data = JSON.parse(jsonStr);
  const rawMeals = Array.isArray(data.meals) ? data.meals : [];
  const defaultTitles = {
    breakfast: '营养早餐',
    lunch: '均衡午餐',
    dinner: '轻脂晚餐',
  };

  const meals = ['breakfast', 'lunch', 'dinner'].map((mealType) => {
    const found = rawMeals.find((m) => m && m.mealType === mealType) || {};
    const dishes = Array.isArray(found.dishes)
      ? found.dishes
          .filter((d) => d && d.name)
          .map((d) => ({
            name: String(d.name).trim(),
            ingredients: Array.isArray(d.ingredients)
              ? d.ingredients.map((x) => String(x).trim()).filter(Boolean)
              : [],
            prepMinutes: Math.max(3, Math.round(Number(d.prepMinutes || 12))),
            steps: Array.isArray(d.steps)
              ? d.steps.map((s) => String(s).trim()).filter(Boolean)
              : [],
            tips: d.tips ? String(d.tips).trim() : '',
          }))
      : [];

    return {
      mealType,
      mealName: String(found.mealName || defaultTitles[mealType]).trim(),
      riceNote: found.riceNote ? String(found.riceNote).trim() : '',
      dishes,
    };
  });

  return {
    summary: String(data.summary || '已根据所选主食、肉蛋与蔬菜规划今日减脂三餐').trim(),
    meals,
  };
}

function isRawRiceName(name) {
  const s = String(name || '');
  if (/熟|米饭|炒饭|粥|挂面|面条|吐司|面包|贝果|燕麦|红薯|紫薯|土豆|玉米|山药|芋头|南瓜/.test(s)) {
    return false;
  }
  return /生大米|生米|粳米|籼米|香米|糙米|黑米|大米/.test(s);
}

export function buildFallbackRecipePlan({
  staples = [],
  meatEggs = [],
  vegetables = [],
  riceWaterRatio = 1.5,
  fallbackReason,
}) {
  const ratio =
    Number.isFinite(Number(riceWaterRatio)) && Number(riceWaterRatio) > 0
      ? Number(riceWaterRatio)
      : 1.5;

  const s1 = staples[0] || { name: '全麦主食', amountG: 150 };
  const m1 = meatEggs[0] || { name: '低脂瘦肉/鸡胸', amountG: 150 };
  const m2 = meatEggs[1] || m1;
  const v1 = vegetables[0] || { name: '清炒时蔬', amountG: 150 };
  const v2 = vegetables[1] || v1;

  const totalRawRiceG = staples
    .filter((s) => isRawRiceName(s.name))
    .reduce((sum, s) => sum + Number(s.amountG || 0), 0);

  const lunchRiceG = totalRawRiceG > 0 ? Math.round(totalRawRiceG * 0.55) : 0;
  const dinnerRiceG = totalRawRiceG > 0 ? Math.max(0, Math.round(totalRawRiceG - lunchRiceG)) : 0;

  const m1Breakfast = Math.max(1, Math.round(Number(m2.amountG || 100) * 0.4));
  const m1Lunch = Math.max(50, Math.round(Number(m1.amountG || 150) * 0.55));
  const m1Dinner = Math.max(50, Math.round(Number(m1.amountG || 150) * 0.45));

  const vLunchG = Math.max(100, Math.round(Number(v1.amountG || 150)));
  const vDinnerG = Math.max(100, Math.round(Number(v2.amountG || 150)));

  const allFoodNames = [...staples, ...meatEggs, ...vegetables]
    .map((x) => x && x.name)
    .filter(Boolean);
  const matchedCurated = matchServerCuratedRecipes(allFoodNames).filter(
    (r) => r.tier === 'ready' || r.tier === 'almost'
  );
  const curatedMain = matchedCurated.find(
    (r) => r.role === 'main_meat' || r.role === 'main_staple'
  );
  const curatedVeg = matchedCurated.find((r) => r.role === 'veg_side');
  const curatedSoup = matchedCurated.find((r) => r.role === 'soup');

  const formatCuratedDish = (recipe, fallbackIngredients) => {
    const tipsParts = [];
    if (recipe.tips) tipsParts.push(recipe.tips);
    if (Array.isArray(recipe.spiceTips) && recipe.spiceTips.length > 0) {
      tipsParts.push(recipe.spiceTips[0]);
    }
    return {
      name: `${recipe.name}（收藏 ${recipe.code}）`,
      ingredients:
        recipe.hitNames && recipe.hitNames.length > 0
          ? [...fallbackIngredients, `命中收藏菜谱：${recipe.hitNames.join('、')}`]
          : fallbackIngredients,
      prepMinutes: recipe.prepMinutes || 20,
      steps: recipe.steps,
      tips: tipsParts.join(' · '),
    };
  };

  const lunchDishes = [];
  if (curatedMain) {
    lunchDishes.push(
      formatCuratedDish(curatedMain, [`${m1.name} ${m1Lunch}g`, '基础调料适量'])
    );
  } else {
    lunchDishes.push({
      name: `少油香煎/嫩炒 ${m1.name}`,
      ingredients: [
        `${m1.name} ${m1Lunch}g`,
        '蒜末 2 瓣、生抽 1 勺、料酒半勺、白胡椒粉适量',
      ],
      prepMinutes: 15,
      steps: [
        `${m1.name} 顺纹理切成均匀薄片或小块，加生抽、料酒、蒜末与少许淀粉拌匀腌制 8 分钟。`,
        '不粘锅刷薄油（约 3~5g）中火加热，下入食材滑炒或双面煎至微焦全熟即可出锅。',
      ],
      tips: '先腌制 8 分钟可锁住水分，不干柴更下饭。',
    });
  }

  if (curatedVeg) {
    lunchDishes.push(
      formatCuratedDish(curatedVeg, [`${v1.name} ${vLunchG}g`, '蒜末、少许基础调味'])
    );
  } else {
    lunchDishes.push({
      name: `蒜蓉快炒 ${v1.name}`,
      ingredients: [
        `${v1.name} ${vLunchG}g`,
        '蒜片 2 瓣、盐 1 小撮、清水 2 勺',
      ],
      prepMinutes: 8,
      steps: [
        `${v1.name} 洗净切适口大小，硬茎类（如西兰花、土豆片）先焯水 1 分钟。`,
        '热锅爆香蒜片，大火快炒 2 分钟，沿锅边淋 2 勺清水加盐调味翻匀出锅。',
      ],
      tips: '采用“水油焖炒”法可以大幅减少用油，饱腹感强。',
    });
  }

  const dinnerDishes = [];
  if (curatedSoup) {
    dinnerDishes.push(
      formatCuratedDish(curatedSoup, [`${m1.name} ${m1Dinner}g`, `${v2.name} ${vDinnerG}g`])
    );
  } else {
    dinnerDishes.push({
      name: `鲜嫩葱姜/清炖 ${m1.name}`,
      ingredients: [
        `${m1.name} ${m1Dinner}g`,
        '姜丝、葱段、薄盐生抽 1 勺',
      ],
      prepMinutes: 15,
      steps: [
        `${m1.name} 切条或小块，与姜丝冷水下锅或少油轻煸变色。`,
        '加少许清水小火焖熟至入味，出锅前撒葱花并滴少许生抽即可。',
      ],
      tips: '晚餐肉类控制辛辣重油，配合爬楼梯锻炼后吸收恢复更温和。',
    });
    dinnerDishes.push({
      name: `清鲜白灼/凉拌 ${v2.name}`,
      ingredients: [
        `${v2.name} ${vDinnerG}g`,
        '香醋/生抽 1 勺、蒜末、小米辣可选',
      ],
      prepMinutes: 6,
      steps: [
        `${v2.name} 洗净改刀，水开后加几滴油下锅焯熟（瓜类 2 分钟、叶菜 40 秒）捞出控水。`,
        '淋上提前调好的蒜末薄盐生抽汁拌匀即可开吃。',
      ],
      tips: '晚餐蔬菜用白灼/凉拌几乎零额外油脂，有助稳住全天脂肪预算。',
    });
  }

  const curatedNames = [curatedMain, curatedVeg, curatedSoup]
    .filter(Boolean)
    .map((r) => `${r.code} ${r.name}`);

  const meals = [
    {
      mealType: 'breakfast',
      mealName: '元气启动早餐',
      riceNote: '',
      dishes: [
        {
          name: `快手温水/煎蒸${m2.name}配${s1.name}`,
          ingredients: [
            `${s1.name}（约全日 25% 份额）`,
            `${m2.name} 约 ${m1Breakfast}g`,
            '黑胡椒/海盐少许',
          ],
          prepMinutes: 10,
          steps: [
            `将 ${m2.name} 处理至熟（鸡蛋冷水下锅水开后焖煮 7 分钟，奶类/酸奶可直接配餐）。`,
            `搭配适量 ${s1.name}（若早餐选主食为生大米，建议将米饭集中安排在午晚餐，早餐配少量蛋奶更省时）。`,
          ],
          tips: '早晨优先补充优质蛋白开启代谢，主食按全天计划拆出约 20%~25%。',
        },
      ],
    },
    {
      mealType: 'lunch',
      mealName: curatedMain ? '收藏硬菜稳碳水午餐' : '高蛋白稳碳水午餐',
      riceNote:
        lunchRiceG > 0
          ? `蒸米饭（系数 ×${ratio}）：${lunchRiceG}g 生米淘净加 ${Math.round(lunchRiceG * ratio)}g 清水，蒸熟约 ${Math.round(lunchRiceG * ratio)}g`
          : '',
      dishes: lunchDishes,
    },
    {
      mealType: 'dinner',
      mealName: curatedSoup ? '暖胃鲜汤轻脂晚餐' : '清淡易消化减脂晚餐',
      riceNote:
        dinnerRiceG > 0
          ? `蒸米饭（系数 ×${ratio}）：${dinnerRiceG}g 生米淘净加 ${Math.round(dinnerRiceG * ratio)}g 清水，蒸熟约 ${Math.round(dinnerRiceG * ratio)}g`
          : '',
      dishes: dinnerDishes,
    },
  ];

  return {
    summary:
      curatedNames.length > 0
        ? `已优先采用你的抖音收藏菜谱（${curatedNames.join('、')}），结合 ${staples.map((s) => s.name).join('、') || '主食'}、${meatEggs.map((m) => m.name).join('、') || '肉蛋'}、${vegetables.map((v) => v.name).join('、') || '蔬菜'} 规划早中晚三餐。`
        : `已根据你选配的 ${staples.map((s) => s.name).join('、') || '主食'}、${meatEggs.map((m) => m.name).join('、') || '肉蛋'} 与 ${vegetables.map((v) => v.name).join('、') || '蔬菜'} 生成早中晚三餐家常做法。`,
    source: 'builtin',
    fallbackReason,
    meals,
  };
}

export async function generateDailyRecipePlan({
  staples = [],
  meatEggs = [],
  vegetables = [],
  targets = {},
  riceWaterRatio = 1.5,
  visionConfig,
}) {
  if (!visionConfig || !visionConfig.configured || !visionConfig.apiKey || !visionConfig.baseUrl) {
    return buildFallbackRecipePlan({
      staples,
      meatEggs,
      vegetables,
      riceWaterRatio,
      fallbackReason: '未配置云端大模型密钥，已自动使用内置家常减脂菜谱引擎生成',
    });
  }

  const endpoint = `${visionConfig.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const ratio =
    Number.isFinite(Number(riceWaterRatio)) && Number(riceWaterRatio) > 0
      ? Number(riceWaterRatio)
      : 1.5;

  const allFoodNames = [...staples, ...meatEggs, ...vegetables]
    .map((x) => x && x.name)
    .filter(Boolean);
  const matchedCurated = matchServerCuratedRecipes(allFoodNames).slice(0, 5);
  const curatedBlock =
    matchedCurated.length > 0
      ? [
          '',
          '用户「抖音美食菜单」中已匹配到以下收藏菜谱，请在午晚餐中优先推荐这些菜名、沿用其关键做法与注意事项，并结合下方给出的当日克重合理分配：',
          ...matchedCurated.map((r) => {
            const tierLabel =
              r.tier === 'ready'
                ? '可直接开做'
                : r.tier === 'almost'
                  ? '差 1 味'
                  : '部分匹配';
            const spice = r.spiceTips?.length ? `｜去腥：${r.spiceTips[0]}` : '';
            return `- ${r.code} ${r.name}（${tierLabel}，${r.prepMinutes}分钟）：步骤=${r.steps.join(' ')}｜提醒=${r.tips}${spice}`;
          }),
        ].join('\n')
      : '';

  const systemPrompt = [
    '你是一位精通中国家常菜、营养搭配与减脂控卡的私厨营养师。',
    '请根据用户今天选配的【主食类】【肉蛋类】【蔬菜类】食材及建议总量，合理分配为今日三餐（早餐、午餐、晚餐），列出可落地的菜名、精准用量和简洁步骤做法。',
    '规则：',
    '1. 严格围绕用户给出的食材来做菜，可加日常基础调料（盐、生抽、蒜末、姜丝、葱花、黑胡椒、少量油），不要擅自引入无关昂贵食材。',
    `2. 如果主食中含有生米/生大米/糙米，务必计算蒸米加水量：生米克数 × ${ratio} = 加水量(g)，并写在对应餐次的 riceNote 字段中；对非生米食物不要套用蒸米公式。`,
    '3. 早餐要快手（5-10 分钟），午晚餐注重少油高蛋白且美味下饭。',
    '4. 必须严格输出合法 JSON，不要包含 Markdown 代码块之外的多余文字，字段格式：',
    '{',
    '  "summary": "今日三餐分配总览一句话",',
    '  "meals": [',
    '    {',
    '      "mealType": "breakfast" | "lunch" | "dinner",',
    '      "mealName": "餐次主题名",',
    '      "riceNote": "若有生米则写生米重与加水克数，没有则空字符串",',
    '      "dishes": [',
    '        {',
    '          "name": "菜名",',
    '          "ingredients": ["鸡胸肉 120g", "西兰花 150g"],',
    '          "prepMinutes": 12,',
    '          "steps": ["步骤1", "步骤2"],',
    '          "tips": "减脂少油小贴士"',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n') + curatedBlock;

  const userPayload = {
    targets,
    riceWaterRatio: ratio,
    staples: staples.map((f) => ({ name: f.name, amountG: f.amountG })),
    meatEggs: meatEggs.map((f) => ({ name: f.name, amountG: f.amountG })),
    vegetables: vegetables.map((f) => ({ name: f.name, amountG: f.amountG })),
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${visionConfig.apiKey}`,
        },
        body: JSON.stringify({
          model: visionConfig.model,
          temperature: 0.65,
          max_tokens: 1800,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: JSON.stringify(userPayload) },
          ],
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    const rawBody = await res.text();
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${rawBody.slice(0, 120)}`);
    }
    const json = JSON.parse(rawBody);
    const content = json?.choices?.[0]?.message?.content;
    const parsed = parseRecipePlanJson(content);
    return {
      ...parsed,
      source: 'ai',
      model: visionConfig.model,
    };
  } catch (err) {
    return buildFallbackRecipePlan({
      staples,
      meatEggs,
      vegetables,
      riceWaterRatio: ratio,
      fallbackReason: `云端 AI 暂不可用（${err instanceof Error ? err.message : '网络超时'}），已自动切换内置家常菜谱生成`,
    });
  }
}
