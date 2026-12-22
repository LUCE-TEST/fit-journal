// Zero-dependency curated recipe catalog synced from 抖音美食菜单.md
export const SERVER_MEAT_SPICE_GUIDES = {
  pork: '猪肉去腥本命香料：八角（冷水下锅沸腾后 30 秒加八角，腥味转肉香）',
  beef: '牛肉去腥本命香料：胡椒（炒牛肉出锅前撒黑胡椒，炖牛肉早放白胡椒）',
  lamb: '羊肉去腥本命香料：草果（炖羊肉前 15 分钟加拍裂草果分解膻味）',
  chicken: '鸡肉去腥本命香料：花椒（炖鸡最后 20 分钟加花椒）',
  fish: '鱼肉/海鲜去腥本命香料：白芷/紫苏（炖汤前 10 分钟加白芷，红烧用紫苏）',
};

export const SERVER_RECIPE_CATALOG = [
  {
    code: '#05',
    name: '西红柿土豆炖牛腩',
    role: 'main_meat',
    prepMinutes: 150,
    meatTypes: ['beef'],
    pairsWithRice: true,
    coreSlots: [
      ['牛腩', '牛肉', '牛腱', '牛里脊', '牛上脑', '肥牛', '酱牛肉'],
      ['西红柿', '番茄', '圣女果'],
      ['土豆', '马铃薯'],
    ],
    steps: [
      '牛腩冷水焯水洗净，西红柿去皮切小块。',
      '炒香葱姜八角干辣椒，下牛腩炒干水气，加生抽、西红柿、老抽、蚝油煮开加水小火炖 2 小时。',
      '下土豆、洋葱、胡萝卜再炖半小时，大火收汁调味撒葱花香菜。',
    ],
    tips: '尽量不用铁锅炖（防铁锈味），推荐砂锅或不锈钢锅。',
  },
  {
    code: '#06',
    name: '牛肉炖土豆',
    role: 'main_meat',
    prepMinutes: 75,
    meatTypes: ['beef'],
    pairsWithRice: true,
    coreSlots: [
      ['牛肉', '牛腩', '牛腱', '牛里脊', '牛上脑', '肥牛', '酱牛肉'],
      ['土豆', '马铃薯'],
    ],
    steps: [
      '牛肉切大块冷水加料酒焯 3–5 分钟，温水洗净；土豆胡萝卜切滚刀块。',
      '热油炒香葱姜八角香叶桂皮干辣椒，煸干牛肉沿锅边喷料酒，加老抽生抽蚝油与开水、山楂/醋炖 50 分钟（高压锅约 20 分钟）。',
      '土豆煎至边角透明后倒入同炖并加胡萝卜，调味收汁约 20 分钟。',
    ],
    tips: '焯水用温水洗，炖煮加开水，肉质更软嫩。',
  },
  {
    code: '#15',
    name: '菠萝烧排骨',
    role: 'main_meat',
    prepMinutes: 45,
    meatTypes: ['pork'],
    pairsWithRice: true,
    coreSlots: [
      ['排骨', '肋排', '小排', '猪排'],
      ['菠萝', '凤梨'],
    ],
    steps: [
      '菠萝切块先下锅炒香备用；排骨泡出血水沥干。',
      '烧油放姜片炒排骨微黄，加生抽、冰糖、老陈醋与没过排骨的清水，大火焖 8 分钟。',
      '加入菠萝转小火焖 10–30 分钟至软烂收汁，装盘撒熟芝麻。',
    ],
    tips: '中途注意观察汤汁量，防含糖汁糊锅。',
  },
  {
    code: '#09',
    name: '自制烤肉（烤牛肉腌制方法）',
    role: 'main_meat',
    prepMinutes: 25,
    meatTypes: ['beef', 'pork'],
    pairsWithRice: true,
    coreSlots: [
      ['牛肉', '牛里脊', '牛腩', '牛腱', '牛上脑', '肥牛', '梅花肉', '猪梅花肉', '猪里脊'],
      ['洋葱', '皮牙子', '圆葱'],
    ],
    steps: [
      '肉片与洋葱、香菜及烤肉腌料提前抓拌腌制入味。',
      '直接用煎锅或烤盘煎烤至熟即可。',
    ],
    tips: '没烤盘也能直接用不粘煎锅煎。',
  },
  {
    code: '#11',
    name: '避风塘大虾',
    role: 'main_meat',
    prepMinutes: 20,
    meatTypes: ['fish'],
    pairsWithRice: true,
    coreSlots: [['大虾', '虾仁', '基围虾', '青虾', '对虾', '明虾', '虾']],
    steps: [
      '大虾放姜片、料酒腌制后裹淀粉，煎前挑出姜片。',
      '下锅煎炒至酥脆，再下配料与适量成品避风塘炒料翻匀出锅。',
    ],
    tips: '成品避风塘料偏咸，切勿再额外加盐和鸡精，并酌情减量。',
  },
  {
    code: '#12',
    name: '肉末土豆拌饭',
    role: 'main_meat',
    prepMinutes: 18,
    meatTypes: ['pork'],
    pairsWithRice: true,
    coreSlots: [
      ['土豆', '马铃薯'],
      ['肉末', '肉馅', '猪里脊', '猪后腿', '猪肉', '梅花肉', '瘦肉'],
    ],
    steps: [
      '土豆切块，用淀粉、生抽、老抽调好料汁。',
      '不粘锅中小火将土豆煎至两面金黄焦香，再与肉末、料汁炒匀拌饭。',
    ],
    tips: '煎土豆用不粘锅不易粘锅成型更好。',
  },
  {
    code: '#13',
    name: '肉末土豆丁',
    role: 'main_meat',
    prepMinutes: 18,
    meatTypes: ['pork'],
    pairsWithRice: true,
    coreSlots: [
      ['土豆', '马铃薯'],
      ['肉末', '肉馅', '猪里脊', '猪后腿', '猪肉', '梅花肉', '瘦肉'],
    ],
    steps: [
      '土豆切丁摊平用中火慢煎至焦黄（切忌频繁扒拉）。',
      '下肉末同炒入味，出锅撒葱花。',
    ],
    tips: '中火摊平定型后再晃锅颠面，别用小火以免炒碎。',
  },
  {
    code: '#14',
    name: '香辣土豆烧豆角',
    role: 'veg_side',
    prepMinutes: 20,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [
      ['土豆', '马铃薯'],
      ['豆角', '四季豆', '豇豆', '芸豆', '荷兰豆'],
    ],
    steps: ['豆角与土豆切配后焖烧彻底熟透，少放酱油收汁出锅。'],
    tips: '注意控制酱油用量避免颜色发深发咸。',
  },
  {
    code: '#02',
    name: '新疆正宗辣皮子滚肉拌面',
    role: 'main_staple',
    prepMinutes: 30,
    meatTypes: ['lamb'],
    pairsWithRice: false,
    coreSlots: [
      ['羊肉', '羊腿', '羊后腿'],
      ['挂面', '面条', '拉条子', '荞麦面', '拌面', '手工面'],
      ['西红柿', '番茄', '圣女果'],
    ],
    steps: [
      '羊后腿肉切片腌制后先炒，再依次炒皮牙子、姜葱、西红柿与辣皮子。',
      '加酱油和水烧煮，下青椒翻炒，出锅前沿锅边淋醋拌面。',
    ],
    tips: '辣皮子可选安集海线椒或焉耆辣皮子。',
  },
  {
    code: '#04',
    name: '蒜蓉油麦菜',
    role: 'veg_side',
    prepMinutes: 8,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [['油麦菜']],
    steps: [
      '油麦菜提前焯水防发苦，调好万能素炒汁（盐、味精、蚝油、松鲜鲜、生粉，不放生抽）。',
      '爆香蒜末后大火快炒（先梗后叶），淋料汁锁水出锅。',
    ],
    tips: '不放生抽防止蔬菜发黑，焯水可去苦味。',
  },
  {
    code: '#07',
    name: '蒜蓉茼蒿',
    role: 'veg_side',
    prepMinutes: 8,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [['茼蒿']],
    steps: ['蒜蓉大火快炒茼蒿，淋入生粉与松鲜鲜料汁勾薄芡锁水出锅。'],
    tips: '生粉勾薄芡是不出汤不发黑的关键。',
  },
  {
    code: '#10',
    name: '红烧冬瓜',
    role: 'veg_side',
    prepMinutes: 15,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [['冬瓜']],
    steps: ['冬瓜切块先焯水，再下锅加酱油、鸡精、味精焖烧入味。'],
    tips: '不要直接生炒冬瓜，先焯水更易烧透入味。',
  },
  {
    code: '#16',
    name: '西葫芦炒鸡蛋',
    role: 'veg_side',
    prepMinutes: 12,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [
      ['西葫芦'],
      ['鸡蛋', '全蛋', '蛋清', '鸡蛋白', '土鸡蛋'],
    ],
    steps: [
      '蛋液加少许水淀粉炒嫩盛出；木耳先焯，西葫芦短时间焯水。',
      '合炒西葫芦、木耳、胡萝卜与嫩鸡蛋调味出锅。',
    ],
    tips: '蛋液加少许水淀粉更嫩滑，西葫芦焯水勿过久防软烂。',
  },
  {
    code: '#01',
    name: '白菜炖豆腐',
    role: 'soup',
    prepMinutes: 15,
    meatTypes: [],
    pairsWithRice: true,
    coreSlots: [
      ['小白菜', '大白菜', '白菜', '娃娃菜'],
      ['豆腐', '北豆腐', '南豆腐', '老豆腐', '嫩豆腐'],
    ],
    steps: [
      '豆腐切小块加盐泡水；鸡蛋煎金黄后加开水煮开。',
      '放豆腐煮 2 分钟调味，再下白菜煮 3 分钟，撒葱花枸杞出锅。',
    ],
    tips: '豆腐提前泡盐水不易碎且更入味。',
  },
  {
    code: '#08',
    name: '冬瓜抱排骨（排骨冬瓜汤）',
    role: 'soup',
    prepMinutes: 80,
    meatTypes: ['pork'],
    pairsWithRice: true,
    coreSlots: [
      ['排骨', '肋排', '小排', '猪排'],
      ['冬瓜'],
    ],
    steps: [
      '排骨加白酒浸泡后焯水，煸炒微黄后加开水炖 1 小时。',
      '下 1 厘米厚冬瓜片再炖 10 分钟，出锅前加盐、胡椒粉、枸杞与葱花。',
    ],
    tips: '务必加开水炖汤才能出奶白汤。',
  },
  {
    code: '#17',
    name: '排骨玉米汤（铁锅炖奶白汤）',
    role: 'soup',
    prepMinutes: 60,
    meatTypes: ['pork'],
    pairsWithRice: true,
    coreSlots: [
      ['排骨', '肋排', '小排', '猪排'],
      ['玉米', '甜玉米'],
    ],
    steps: [
      '排骨凉水浸泡半小时，冷水焯水用原汤撇沫（不过凉水），热油加葱姜炕微黄。',
      '加开水大火煮 10 分钟出奶白汤，捞葱小火煮 30 分钟，下玉米胡萝卜小枣调味煮 10 分钟，撒白胡椒味精香菜蒜黄出锅。',
    ],
    tips: '切忌过凉水；热油炕黄 + 开水 + 大火 10 分钟是出奶白汤关键。',
  },
];

export function matchServerCuratedRecipes(foodNames = []) {
  const names = foodNames
    .map((n) => String(n || '').trim().toLowerCase())
    .filter(Boolean);
  if (names.length === 0) return [];

  const matched = [];
  for (const recipe of SERVER_RECIPE_CATALOG) {
    let hitCount = 0;
    const hitNames = [];
    for (const slotKeywords of recipe.coreSlots) {
      const found = names.find((foodName) =>
        slotKeywords.some((kw) => foodName.includes(kw.toLowerCase()))
      );
      if (found) {
        hitCount += 1;
        hitNames.push(found);
      }
    }
    const missingCount = recipe.coreSlots.length - hitCount;
    if (hitCount === 0) continue;
    const tier = missingCount === 0 ? 'ready' : missingCount === 1 ? 'almost' : 'partial';
    const score =
      (tier === 'ready' ? 1000 : tier === 'almost' ? 500 : 200) +
      (hitCount / recipe.coreSlots.length) * 100 +
      hitCount * 20;
    matched.push({
      ...recipe,
      tier,
      score,
      hitNames,
      spiceTips: (recipe.meatTypes || [])
        .map((t) => SERVER_MEAT_SPICE_GUIDES[t])
        .filter(Boolean),
    });
  }

  matched.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
  return matched;
}
