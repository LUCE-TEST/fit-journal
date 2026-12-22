import type { FoodCategory } from '../types/domain';

export type RecipeCategory =
  | 'stew_meat'
  | 'seafood_rice'
  | 'noodle_staple'
  | 'stirfry_veg'
  | 'warm_soup';

export type RecipeDishRole = 'main_meat' | 'main_staple' | 'veg_side' | 'soup';

export type MeatSpiceType = 'pork' | 'beef' | 'lamb' | 'chicken' | 'fish';

export interface RecipeIngredientSlot {
  key: string;
  label: string;
  category: FoodCategory;
  keywords: string[];
  masterFoodId: string;
  isCore: boolean;
}

export interface CuratedRecipe {
  id: string;
  code: string;
  name: string;
  category: RecipeCategory;
  categoryLabel: string;
  role: RecipeDishRole;
  highlight: string;
  author: string;
  duration: string;
  prepMinutes: number;
  douyinUrl: string;
  pairsWithRice: boolean;
  meatTypes: MeatSpiceType[];
  ingredients: RecipeIngredientSlot[];
  seasonings: string;
  prepSteps: string[];
  cookSteps: string[];
  seasonSteps: string[];
  notes: string[];
}

export interface MeatSpiceGuide {
  type: MeatSpiceType;
  meatLabel: string;
  odorSource: string;
  spice: string;
  timing: string;
}

export const RECIPE_CATEGORY_LABELS: Record<RecipeCategory, string> = {
  stew_meat: '硬菜炖烧',
  seafood_rice: '下饭海鲜',
  noodle_staple: '特色主食',
  stirfry_veg: '清爽素炒',
  warm_soup: '暖胃鲜汤',
};

export const MEAT_SPICE_GUIDES: MeatSpiceGuide[] = [
  {
    type: 'pork',
    meatLabel: '猪肉',
    odorSource: '脂肪',
    spice: '八角',
    timing: '冷水下锅煮到沸腾后 30 秒加八角，将腥味转化为肉香',
  },
  {
    type: 'beef',
    meatLabel: '牛肉',
    odorSource: '肌红蛋白',
    spice: '黑胡椒 / 白胡椒',
    timing: '中和酸类物质并嫩肉；炒牛肉用黑胡椒（出锅前撒），炖牛肉用白胡椒（早放慢渗）',
  },
  {
    type: 'lamb',
    meatLabel: '羊肉',
    odorSource: '挥发性脂肪酸',
    spice: '草果',
    timing: '炖羊肉前 15 分钟加拍裂的草果，分解膻味',
  },
  {
    type: 'chicken',
    meatLabel: '鸡肉',
    odorSource: '骨髓',
    spice: '花椒',
    timing: '炖鸡最后 20 分钟加花椒',
  },
  {
    type: 'fish',
    meatLabel: '鱼肉 / 海鲜',
    odorSource: '三甲胺',
    spice: '白芷 / 紫苏',
    timing: '炖鱼汤前 10 分钟加白芷；红烧鱼用紫苏',
  },
];

export const COOKING_WINE_TIP =
  '料酒应在高温炒制时沿锅边/锅底淋入，借锅气让腥味随酒精充分挥发；切勿在低温炖煮中久煮以免「锁腥」。葱、姜、蒜适合在前期焯水、煸炒阶段辅助去腥。';

export const RECIPE_CATALOG: CuratedRecipe[] = [
  // =========================================================================
  // 一、硬菜炖烧 · 肉类主菜
  // =========================================================================
  {
    id: 'recipe-05-tomato-potato-beef-brisket',
    code: '#05',
    name: '西红柿土豆炖牛腩',
    category: 'stew_meat',
    categoryLabel: '硬菜炖烧',
    role: 'main_meat',
    highlight: '浓汤软烂、保姆级定量教程，汤汁浓稠、下饭硬菜。',
    author: '村驴',
    duration: '03:09',
    prepMinutes: 150,
    douyinUrl: 'https://www.douyin.com/video/7516718898206969145',
    pairsWithRice: true,
    meatTypes: ['beef'],
    ingredients: [
      {
        key: 'beef_brisket',
        label: '牛腩 / 牛肉',
        category: 'meat_egg',
        keywords: ['牛腩', '牛肉', '牛腱', '牛里脊', '牛上脑', '肥牛', '酱牛肉'],
        masterFoodId: 'master-meat-beef-brisket',
        isCore: true,
      },
      {
        key: 'tomato',
        label: '西红柿',
        category: 'vegetable',
        keywords: ['西红柿', '番茄', '圣女果'],
        masterFoodId: 'master-veg-tomato',
        isCore: true,
      },
      {
        key: 'potato',
        label: '土豆',
        category: 'staple',
        keywords: ['土豆', '马铃薯'],
        masterFoodId: 'master-staple-potato',
        isCore: true,
      },
      {
        key: 'onion',
        label: '洋葱',
        category: 'vegetable',
        keywords: ['洋葱', '皮牙子', '圆葱'],
        masterFoodId: 'master-veg-onion',
        isCore: false,
      },
      {
        key: 'carrot',
        label: '胡萝卜',
        category: 'vegetable',
        keywords: ['胡萝卜'],
        masterFoodId: 'master-veg-carrot',
        isCore: false,
      },
    ],
    seasonings: '大葱、姜、八角、干辣椒、生抽、老抽、蚝油、味精、糖、盐（可加山楂助软烂）',
    prepSteps: [
      '选牛腩，冷水下锅焯水后洗净备用。',
      '西红柿去皮切小块。',
      '备好大葱、姜、八角、干辣椒、土豆、洋葱、胡萝卜。',
    ],
    cookSteps: [
      '炒香大葱、姜、八角、干辣椒。',
      '下牛腩炒干水气。',
      '加入生抽、西红柿、老抽、蚝油，煮开后加水。',
      '转小火炖 2 小时。',
      '加入土豆、洋葱、胡萝卜，再炖半小时。',
      '大火收汁，调味后出锅，可撒香菜或葱花点缀。',
    ],
    seasonSteps: [
      '炒肉阶段依次加入生抽、老抽、蚝油。',
      '出锅前加味精、糖、盐调味，撒香菜或葱花点缀。',
    ],
    notes: [
      '尽量不要用铁锅炖，油膜没养好的铁锅炖出来会有一股铁锈味，建议使用砂锅、玻璃锅或不锈钢锅。',
      '可用牛上脑替代牛腩，或加几片山楂助牛肉软烂。',
    ],
  },
  {
    id: 'recipe-06-beef-stew-potato',
    code: '#06',
    name: '牛肉炖土豆',
    category: 'stew_meat',
    categoryLabel: '硬菜炖烧',
    role: 'main_meat',
    highlight: '软嫩鲜香、入味下饭的经典硬菜（课代表完整 10 步笔记）。',
    author: '吕小厨爱美食',
    duration: '05:45',
    prepMinutes: 75,
    douyinUrl: 'https://www.douyin.com/video/7237051021736938789',
    pairsWithRice: true,
    meatTypes: ['beef'],
    ingredients: [
      {
        key: 'beef',
        label: '牛肉',
        category: 'meat_egg',
        keywords: ['牛肉', '牛腩', '牛腱', '牛里脊', '牛上脑', '肥牛', '酱牛肉'],
        masterFoodId: 'master-meat-beef-shank',
        isCore: true,
      },
      {
        key: 'potato',
        label: '土豆',
        category: 'staple',
        keywords: ['土豆', '马铃薯'],
        masterFoodId: 'master-staple-potato',
        isCore: true,
      },
      {
        key: 'carrot',
        label: '胡萝卜',
        category: 'vegetable',
        keywords: ['胡萝卜'],
        masterFoodId: 'master-veg-carrot',
        isCore: false,
      },
    ],
    seasonings:
      '大块葱、姜、八角、香叶、桂皮、干辣椒、料酒、老抽、生抽、蚝油、山楂或醋、精盐、鸡精、胡椒粉、食用油、开水',
    prepSteps: [
      '牛肉切块（不要太小）；土豆、胡萝卜切滚刀块。',
      '准备大块葱、姜、八角、香叶、桂皮、干辣椒。',
      '牛肉洗净冷水下锅，撒料酒，水开焯 3–5 分钟后捞出，用温水洗净。',
    ],
    cookSteps: [
      '热油下小料（葱、姜、八角、香叶、桂皮、干辣椒）炒香。',
      '下牛肉煸炒至无水气，调味大火翻炒融合。',
      '加开水没过牛肉，放几片山楂或几滴醋。',
      '先炖 3–5 分钟后盖盖炖 50 多分钟（或高压锅压约 20 分钟），挑出料渣。',
      '另起锅下油煎炒土豆块至边角透明，倒入牛肉锅并加胡萝卜。',
      '调味后扣盖再炖约 20 分钟收汁，装盘撒小香葱。',
    ],
    seasonSteps: [
      '煸炒牛肉后沿锅边喷料酒，加老抽、生抽、少许蚝油翻炒。',
      '加开水后放几片山楂或几滴醋助软烂。',
      '加入土豆和胡萝卜后，加精盐、鸡精、胡椒粉调味。',
    ],
    notes: [
      '牛肉切块不宜太小；焯水后用温水洗净，炖煮加开水。',
      '高压锅可先压 20 分钟，再加土豆、胡萝卜压 10 分钟；电饭煲按煲汤键约 2 小时。',
    ],
  },
  {
    id: 'recipe-15-pineapple-braised-ribs',
    code: '#15',
    name: '菠萝烧排骨',
    category: 'stew_meat',
    categoryLabel: '硬菜炖烧',
    role: 'main_meat',
    highlight: '果香酸甜、软烂脱骨，解决在家做又干又硬没有果香的痛点。',
    author: '吕小厨爱美食',
    duration: '06:12',
    prepMinutes: 45,
    douyinUrl: 'https://www.douyin.com/video/7488275122818665762',
    pairsWithRice: true,
    meatTypes: ['pork'],
    ingredients: [
      {
        key: 'pork_ribs',
        label: '排骨',
        category: 'meat_egg',
        keywords: ['排骨', '肋排', '小排', '猪排'],
        masterFoodId: 'master-meat-pork-ribs',
        isCore: true,
      },
      {
        key: 'pineapple',
        label: '菠萝 / 凤梨',
        category: 'vegetable',
        keywords: ['菠萝', '凤梨'],
        masterFoodId: 'master-veg-pineapple',
        isCore: true,
      },
    ],
    seasonings: '姜片、熟芝麻、食用油、生抽、冰糖（或白糖）、老陈醋、清水',
    prepSteps: [
      '凤梨/菠萝切块，先下锅炒一下备用。',
      '排骨泡出血水后沥干；姜切片。',
    ],
    cookSteps: [
      '起锅烧油放姜片，下排骨炒至微微发黄。',
      '调味并加水（没过排骨多一点点）。',
      '盖锅盖先大火焖 8 分钟。',
      '加入炒好的菠萝块炒匀，盖盖转小火焖 10 分钟（原视频另有小火咕嘟 30 分钟环节）。',
      '汤汁所剩不多时，小火慢翻炒收汁，装盘撒熟芝麻。',
    ],
    seasonSteps: [
      '排骨炒微黄后加生抽炒匀。',
      '加水后放入冰糖（或白糖）与老陈醋焖煮。',
      '出锅装盘撒熟芝麻。',
    ],
    notes: [
      '原视频「咕嘟 30 分钟」环节使用的是小火。',
      '焖煮中途注意观察汤汁量，防止含糖汤汁烧干糊锅。',
    ],
  },
  {
    id: 'recipe-09-homemade-bbq-beef',
    code: '#09',
    name: '自制烤肉（烤牛肉腌制方法）',
    category: 'stew_meat',
    categoryLabel: '硬菜炖烧',
    role: 'main_meat',
    highlight: '在家复刻烤肉店风味，干净又卫生，煎锅也能轻松做。',
    author: '小博博爱做菜',
    duration: '00:31',
    prepMinutes: 25,
    douyinUrl: 'https://www.douyin.com/video/7317539724195941682',
    pairsWithRice: true,
    meatTypes: ['beef', 'pork'],
    ingredients: [
      {
        key: 'bbq_meat',
        label: '牛肉 / 梅花肉',
        category: 'meat_egg',
        keywords: ['牛肉', '牛里脊', '牛腩', '牛腱', '牛上脑', '肥牛', '梅花肉', '猪梅花肉', '猪里脊'],
        masterFoodId: 'master-meat-beef-tenderloin',
        isCore: true,
      },
      {
        key: 'onion',
        label: '洋葱',
        category: 'vegetable',
        keywords: ['洋葱', '皮牙子', '圆葱'],
        masterFoodId: 'master-veg-onion',
        isCore: true,
      },
    ],
    seasonings: '香菜、烤肉腌料（如齐齐哈尔拌肉/煨肉料；具体配比详见原视频）',
    prepSteps: ['肉片与洋葱、香菜及腌料拌匀腌制（具体切配与抓拌方式见原视频）。'],
    cookSteps: ['可用烤盘烤制，或直接用煎锅煎熟。'],
    seasonSteps: ['以提前腌制入味为主（具体调料顺序与用量详见原视频）。'],
    notes: [
      '没有烤盘也可以直接用煎锅煎熟。',
      '部分从业做法不建议烤肉腌制加料酒，可按口味选择。',
    ],
  },

  // =========================================================================
  // 二、海鲜 & 超级下饭菜
  // =========================================================================
  {
    id: 'recipe-11-typhoon-shelter-shrimp',
    code: '#11',
    name: '避风塘大虾',
    category: 'seafood_rice',
    categoryLabel: '下饭海鲜',
    role: 'main_meat',
    highlight: '酥脆蒜香、外酥里嫩、做法简单，适合家常解馋。',
    author: '阿毛宅宅',
    duration: '00:33',
    prepMinutes: 20,
    douyinUrl: 'https://www.douyin.com/video/7545477633162071353',
    pairsWithRice: true,
    meatTypes: ['fish'],
    ingredients: [
      {
        key: 'shrimp',
        label: '大虾 / 虾仁',
        category: 'meat_egg',
        keywords: ['大虾', '虾仁', '基围虾', '青虾', '对虾', '明虾', '虾'],
        masterFoodId: 'master-meat-shrimp',
        isCore: true,
      },
      {
        key: 'onion',
        label: '洋葱',
        category: 'vegetable',
        keywords: ['洋葱', '皮牙子', '圆葱'],
        masterFoodId: 'master-veg-onion',
        isCore: false,
      },
    ],
    seasonings: '葱、姜、小米辣、料酒、淀粉、成品避风塘炒料',
    prepSteps: [
      '大虾放姜片、料酒等拌匀腌制，并裹淀粉。',
      '煎虾前将姜片等腌料挑出。',
    ],
    cookSteps: [
      '挑出腌料后下锅煎/炒大虾至酥脆，再下配料与避风塘炒料翻炒均匀。',
    ],
    seasonSteps: [
      '腌制阶段用料酒、姜片去腥。',
      '成菜使用成品避风塘炒料调味，不要额外加盐和鸡精。',
    ],
    notes: [
      '1 斤虾配 1 整包成品避风塘炒料会非常咸，务必酌情减量，且不要再放盐或鸡精。',
      '煎虾前把姜片等料挑出，避免煎糊发苦。',
    ],
  },
  {
    id: 'recipe-12-minced-meat-potato-rice',
    code: '#12',
    name: '肉末土豆拌饭',
    category: 'seafood_rice',
    categoryLabel: '下饭海鲜',
    role: 'main_meat',
    highlight: '焦香土豆搭配肉末，快手下饭拌饭利器。',
    author: '小陈同学～',
    duration: '00:21',
    prepMinutes: 18,
    douyinUrl: 'https://www.douyin.com/video/7584285209085513012',
    pairsWithRice: true,
    meatTypes: ['pork'],
    ingredients: [
      {
        key: 'potato',
        label: '土豆',
        category: 'staple',
        keywords: ['土豆', '马铃薯'],
        masterFoodId: 'master-staple-potato',
        isCore: true,
      },
      {
        key: 'minced_meat',
        label: '肉末 / 瘦肉',
        category: 'meat_egg',
        keywords: ['肉末', '肉馅', '猪里脊', '猪后腿', '猪肉', '梅花肉', '瘦肉'],
        masterFoodId: 'master-meat-pork-tenderloin',
        isCore: true,
      },
      {
        key: 'rice',
        label: '米饭',
        category: 'staple',
        keywords: ['大米', '米饭', '生米', '粳米', '糙米', '黑米'],
        masterFoodId: 'master-staple-raw-rice',
        isCore: false,
      },
    ],
    seasonings: '淀粉、生抽、老抽（完整比例见原视频）',
    prepSteps: ['土豆切块；用淀粉、生抽、老抽等调好料汁。'],
    cookSteps: ['土豆中小火煎至两面金黄焦香，再与肉末、料汁炒匀拌饭。'],
    seasonSteps: ['使用提前调兑的生抽、老抽、淀粉料汁调味勾芡。'],
    notes: ['建议煎土豆时使用不粘锅，普通锅容易粘锅或煎面不成型。'],
  },
  {
    id: 'recipe-13-minced-meat-potato-dice',
    code: '#13',
    name: '肉末土豆丁',
    category: 'seafood_rice',
    categoryLabel: '下饭海鲜',
    role: 'main_meat',
    highlight: '不知道吃什么时的快手救星，简单好吃、超级下饭。',
    author: '吕小厨爱美食',
    duration: '04:16',
    prepMinutes: 18,
    douyinUrl: 'https://www.douyin.com/video/7156525325525241119',
    pairsWithRice: true,
    meatTypes: ['pork'],
    ingredients: [
      {
        key: 'potato',
        label: '土豆',
        category: 'staple',
        keywords: ['土豆', '马铃薯'],
        masterFoodId: 'master-staple-potato',
        isCore: true,
      },
      {
        key: 'minced_meat',
        label: '肉末 / 瘦肉',
        category: 'meat_egg',
        keywords: ['肉末', '肉馅', '猪里脊', '猪后腿', '猪肉', '梅花肉', '瘦肉'],
        masterFoodId: 'master-meat-pork-tenderloin',
        isCore: true,
      },
      {
        key: 'onion',
        label: '洋葱',
        category: 'vegetable',
        keywords: ['洋葱', '皮牙子', '圆葱'],
        masterFoodId: 'master-veg-onion',
        isCore: false,
      },
    ],
    seasonings: '葱花（完整调料详见原视频）',
    prepSteps: ['土豆切丁（切完可不洗）；准备肉末、葱花，也可按喜好加豌豆、洋葱。'],
    cookSteps: ['土豆丁放锅里摊平用中火慢煎至焦黄，再与肉末同炒，出锅撒葱花。'],
    seasonSteps: ['原视频未提供文字调味明细，可按家常生抽/少许盐调味。'],
    notes: [
      '煎土豆丁不要一直扒拉，摊平用中火煎（别用小火，否则容易碎掉还不焦黄）；防粘可晃锅，定型后再颠锅翻面。',
    ],
  },
  {
    id: 'recipe-14-spicy-potato-green-beans',
    code: '#14',
    name: '香辣土豆烧豆角',
    category: 'seafood_rice',
    categoryLabel: '下饭海鲜',
    role: 'veg_side',
    highlight: '酱香浓郁、粉粉糯糯、香辣下饭的经典拌饭菜（成品参考）。',
    author: '大阳拌饭',
    duration: '00:12',
    prepMinutes: 20,
    douyinUrl: 'https://www.douyin.com/video/7641177202600859634',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'potato',
        label: '土豆',
        category: 'staple',
        keywords: ['土豆', '马铃薯'],
        masterFoodId: 'master-staple-potato',
        isCore: true,
      },
      {
        key: 'green_beans',
        label: '豆角 / 四季豆',
        category: 'vegetable',
        keywords: ['豆角', '四季豆', '豇豆', '芸豆', '荷兰豆'],
        masterFoodId: 'master-veg-green-beans',
        isCore: true,
      },
    ],
    seasonings: '酱油（原视频为成品展示，其余调料详见原视频）',
    prepSteps: ['原视频为 12 秒成品展示，无文字切配步骤。'],
    cookSteps: ['参考家常炖烧法：豆角务必彻底焖熟再与土豆同烧收汁。'],
    seasonSteps: ['注意控制酱油用量，避免成菜颜色过深发咸。'],
    notes: [
      '成菜颜色深并非火大炒糊，而是酱油放多了，家庭制作注意控制用量。',
      '本视频无完整口播步骤教程，仅供搭配参考。',
    ],
  },

  // =========================================================================
  // 三、特色主食
  // =========================================================================
  {
    id: 'recipe-02-xinjiang-lagman',
    code: '#02',
    name: '新疆正宗辣皮子滚肉拌面',
    category: 'noodle_staple',
    categoryLabel: '特色主食',
    role: 'main_staple',
    highlight: '辣皮子炒羊肉搭配拉条子面，香辣过瘾、地道新疆风味。',
    author: '马嫂的幸福生活',
    duration: '03:30',
    prepMinutes: 30,
    douyinUrl: 'https://www.douyin.com/video/7520546246382079259',
    pairsWithRice: false,
    meatTypes: ['lamb'],
    ingredients: [
      {
        key: 'lamb',
        label: '羊肉',
        category: 'meat_egg',
        keywords: ['羊肉', '羊腿', '羊后腿'],
        masterFoodId: 'master-meat-lamb-leg-lean',
        isCore: true,
      },
      {
        key: 'noodles',
        label: '面条 / 挂面',
        category: 'staple',
        keywords: ['挂面', '面条', '拉条子', '荞麦面', '拌面', '手工面'],
        masterFoodId: 'master-staple-dry-noodles',
        isCore: true,
      },
      {
        key: 'tomato',
        label: '西红柿',
        category: 'vegetable',
        keywords: ['西红柿', '番茄', '圣女果'],
        masterFoodId: 'master-veg-tomato',
        isCore: true,
      },
      {
        key: 'onion',
        label: '皮牙子（洋葱）',
        category: 'vegetable',
        keywords: ['洋葱', '皮牙子', '圆葱'],
        masterFoodId: 'master-veg-onion',
        isCore: false,
      },
      {
        key: 'bell_pepper',
        label: '青椒 / 辣皮子',
        category: 'vegetable',
        keywords: ['青椒', '青辣子', '彩椒', '线椒', '辣椒'],
        masterFoodId: 'master-veg-bell-pepper',
        isCore: false,
      },
    ],
    seasonings: '辣皮子、葱、姜、蒜、酱油、醋（锅边醋）、清水',
    prepSteps: [
      '羊后腿肉切片腌制。',
      '辣皮子、皮牙子、西红柿、青辣子、葱、姜、蒜正常切配。',
    ],
    cookSteps: [
      '先炒羊肉。',
      '再依次炒皮牙子、生姜、大葱、西红柿、辣皮子。',
      '加入酱油、水烧煮，再下青椒翻炒。',
      '出锅前加锅边醋提味，拌入煮熟的面条。',
    ],
    seasonSteps: [
      '炒菜阶段加酱油、水烧煮入味。',
      '出锅前沿锅边淋锅边醋提味。',
    ],
    notes: ['辣皮子选材可用安集海线椒或焉耆辣皮子（如西尔丹等）。'],
  },

  // =========================================================================
  // 四、清爽素炒 · 家常时蔬
  // =========================================================================
  {
    id: 'recipe-04-garlic-romaine',
    code: '#04',
    name: '蒜蓉油麦菜',
    category: 'stirfry_veg',
    categoryLabel: '清爽素炒',
    role: 'veg_side',
    highlight: '不出汤不发黑，清淡爽口、蒜香味十足（万能素炒小料汁）。',
    author: '邢小厨家常菜',
    duration: '03:28',
    prepMinutes: 8,
    douyinUrl: 'https://www.douyin.com/video/7477335552698715407',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'romaine',
        label: '油麦菜',
        category: 'vegetable',
        keywords: ['油麦菜'],
        masterFoodId: 'master-veg-romaine',
        isCore: true,
      },
    ],
    seasonings: '蒜末、盐、味精、蚝油、松鲜鲜、生粉（不放生抽）',
    prepSteps: [
      '提前调配万能素炒小料汁（含盐、味精、蚝油、松鲜鲜、生粉等）。',
      '油麦菜提前焯水处理（防发苦）。',
    ],
    cookSteps: ['爆香蒜末后大火快炒油麦菜（先下梗再下叶），淋入万能料汁锁水出锅。'],
    seasonSteps: ['以提前调兑的万能素炒小料汁一次性调味，不放生抽。'],
    notes: [
      '明确不放生抽（防止蔬菜发黑）。',
      '油麦菜不焯水容易发苦。',
    ],
  },
  {
    id: 'recipe-07-garlic-chrysanthemum',
    code: '#07',
    name: '蒜蓉茼蒿',
    category: 'stirfry_veg',
    categoryLabel: '清爽素炒',
    role: 'veg_side',
    highlight: '清脆爽口、不出汤、不发黑的家常蒜香茼蒿。',
    author: '邢小厨家常菜',
    duration: '02:59',
    prepMinutes: 8,
    douyinUrl: 'https://www.douyin.com/video/7484755727114980643',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'chrysanthemum',
        label: '茼蒿',
        category: 'vegetable',
        keywords: ['茼蒿'],
        masterFoodId: 'master-veg-chrysanthemum',
        isCore: true,
      },
    ],
    seasonings: '蒜蓉、生粉、松鲜鲜（无松鲜鲜可用盐和生抽替代）',
    prepSteps: ['调兑含生粉与松鲜鲜的料汁，准备好蒜蓉。'],
    cookSteps: ['蒜蓉快炒茼蒿并勾薄芡锁水出锅。'],
    seasonSteps: ['使用松鲜鲜调味，并用生粉勾薄芡锁水。'],
    notes: [
      '生粉勾薄芡是保持茼蒿不出汤、不发黑的关键。',
      '若家中没有松鲜鲜，可直接用盐和生抽替代。',
    ],
  },
  {
    id: 'recipe-10-braised-winter-melon',
    code: '#10',
    name: '红烧冬瓜',
    category: 'stirfry_veg',
    categoryLabel: '清爽素炒',
    role: 'veg_side',
    highlight: '先焯水再红烧，酱香入味、比肉还好吃。',
    author: '虎小嫂小锅菜张小厨',
    duration: '00:50',
    prepMinutes: 15,
    douyinUrl: 'https://www.douyin.com/video/7398075719600966950',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'winter_melon',
        label: '冬瓜',
        category: 'vegetable',
        keywords: ['冬瓜'],
        masterFoodId: 'master-veg-winter-melon',
        isCore: true,
      },
    ],
    seasonings: '酱油、鸡精、味精（可加蒜末、葱花/辣椒点缀）',
    prepSteps: ['冬瓜切块后先焯水。'],
    cookSteps: ['冬瓜焯水后再下锅加酱油烧制入味，非直接生炒。'],
    seasonSteps: ['使用酱油、鸡精、味精烧制调味，可略加水焖出汤汁拌饭。'],
    notes: [
      '冬瓜不要直接下锅炒，先焯水更易烧透入味。',
      '可热油先爆香蒜末，或加豆瓣酱/虾米提香。',
    ],
  },
  {
    id: 'recipe-16-zucchini-egg',
    code: '#16',
    name: '西葫芦炒鸡蛋',
    category: 'stirfry_veg',
    categoryLabel: '清爽素炒',
    role: 'veg_side',
    highlight: '简单营养的时令快炒，适合日常减脂加菜。',
    author: '吕小厨爱美食',
    duration: '03:13',
    prepMinutes: 12,
    douyinUrl: 'https://www.douyin.com/video/7490501199746174208',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'zucchini',
        label: '西葫芦',
        category: 'vegetable',
        keywords: ['西葫芦'],
        masterFoodId: 'master-veg-zucchini',
        isCore: true,
      },
      {
        key: 'egg',
        label: '鸡蛋',
        category: 'meat_egg',
        keywords: ['鸡蛋', '全蛋', '蛋清', '鸡蛋白', '土鸡蛋'],
        masterFoodId: 'master-meat-egg-100g',
        isCore: true,
      },
      {
        key: 'wood_ear',
        label: '黑木耳',
        category: 'vegetable',
        keywords: ['木耳', '黑木耳'],
        masterFoodId: 'master-veg-wood-ear',
        isCore: false,
      },
      {
        key: 'carrot',
        label: '胡萝卜',
        category: 'vegetable',
        keywords: ['胡萝卜'],
        masterFoodId: 'master-veg-carrot',
        isCore: false,
      },
    ],
    seasonings: '水淀粉（其余基础调味详见原视频）',
    prepSteps: [
      '西葫芦、黑木耳、胡萝卜切配。',
      '先焯木耳，西葫芦短时间焯水防软烂；鸡蛋液可加少许水淀粉。',
    ],
    cookSteps: ['先炒嫩鸡蛋盛出，再与焯过水的西葫芦、木耳、胡萝卜合炒调味。'],
    seasonSteps: ['原视频未提供文字调味明细，按家常少盐/少许生抽即可。'],
    notes: [
      '西葫芦焯水 2 分钟容易偏软发面，建议先焯木耳、西葫芦适当缩短焯水时间。',
      '鸡蛋液加少许水淀粉可避免炒老。',
    ],
  },

  // =========================================================================
  // 五、暖胃鲜汤
  // =========================================================================
  {
    id: 'recipe-01-cabbage-tofu-soup',
    code: '#01',
    name: '白菜炖豆腐',
    category: 'warm_soup',
    categoryLabel: '暖胃鲜汤',
    role: 'soup',
    highlight: '汤鲜味美、清淡不油腻、营养丰富，非常适合减脂晚餐。',
    author: '小陈爱美食',
    duration: '02:06',
    prepMinutes: 15,
    douyinUrl: 'https://www.douyin.com/video/7629585367960375291',
    pairsWithRice: true,
    meatTypes: [],
    ingredients: [
      {
        key: 'cabbage',
        label: '白菜 / 娃娃菜',
        category: 'vegetable',
        keywords: ['小白菜', '大白菜', '白菜', '娃娃菜'],
        masterFoodId: 'master-veg-napa-cabbage',
        isCore: true,
      },
      {
        key: 'tofu',
        label: '豆腐',
        category: 'meat_egg',
        keywords: ['豆腐', '北豆腐', '南豆腐', '老豆腐', '嫩豆腐'],
        masterFoodId: 'master-meat-firm-tofu',
        isCore: true,
      },
      {
        key: 'egg',
        label: '鸡蛋',
        category: 'meat_egg',
        keywords: ['鸡蛋', '全蛋', '蛋清', '鸡蛋白', '土鸡蛋'],
        masterFoodId: 'master-meat-egg-100g',
        isCore: false,
      },
    ],
    seasonings: '葱花、枸杞、盐（泡豆腐及调味）、开水',
    prepSteps: [
      '白菜切大块。',
      '豆腐切小块后加盐泡水。',
      '备好鸡蛋、葱花、枸杞。',
    ],
    cookSteps: [
      '鸡蛋煎至金黄。',
      '加入开水煮开。',
      '放入豆腐煮 2 分钟并调味。',
      '加入白菜再煮 3 分钟。',
      '撒上葱花、枸杞出锅。',
    ],
    seasonSteps: ['下豆腐煮 2 分钟后调味，出锅撒葱花、枸杞点缀。'],
    notes: [
      '豆腐提前加盐泡水，更不易碎并助入味。',
      '可用砂锅炖煮；若感觉白菜豆腐不易进盐味，可适当延长泡盐水时间。',
    ],
  },
  {
    id: 'recipe-08-rib-winter-melon-soup',
    code: '#08',
    name: '冬瓜抱排骨（排骨冬瓜汤）',
    category: 'warm_soup',
    categoryLabel: '暖胃鲜汤',
    role: 'soup',
    highlight: '排骨脱骨软烂、汤汁奶白浓郁、冬瓜吸饱肉香。',
    author: '俏爸小厨房',
    duration: '01:41',
    prepMinutes: 80,
    douyinUrl: 'https://www.douyin.com/video/7521312814813564198',
    pairsWithRice: true,
    meatTypes: ['pork'],
    ingredients: [
      {
        key: 'pork_ribs',
        label: '排骨',
        category: 'meat_egg',
        keywords: ['排骨', '肋排', '小排', '猪排'],
        masterFoodId: 'master-meat-pork-ribs',
        isCore: true,
      },
      {
        key: 'winter_melon',
        label: '冬瓜',
        category: 'vegetable',
        keywords: ['冬瓜'],
        masterFoodId: 'master-veg-winter-melon',
        isCore: true,
      },
    ],
    seasonings: '枸杞、小香葱、白酒（浸泡）、开水、盐、胡椒粉',
    prepSteps: [
      '排骨洗净，加白酒浸泡，再焯水备用。',
      '冬瓜切约 1 厘米厚片。',
    ],
    cookSteps: [
      '焯水后的排骨煸炒至微黄。',
      '加开水炖 1 小时。',
      '加入冬瓜片再炖 10 分钟。',
      '出锅前调味撒配料即可。',
    ],
    seasonSteps: ['出锅前加枸杞、盐、胡椒粉、小香葱。'],
    notes: [
      '务必加开水炖汤（加冷水不易出奶白汤）。',
      '若偏好更清爽的汤底，可省去煸炒步骤，排骨焯水洗净后直接加葱、姜、开水慢炖。',
    ],
  },
  {
    id: 'recipe-17-rib-corn-soup',
    code: '#17',
    name: '排骨玉米汤（铁锅炖奶白汤）',
    category: 'warm_soup',
    categoryLabel: '暖胃鲜汤',
    role: 'soup',
    highlight: '用铁锅也能炖出奶白色、软烂脱骨的排骨玉米汤。',
    author: '小帅琦',
    duration: '02:05',
    prepMinutes: 60,
    douyinUrl: 'https://www.douyin.com/video/7538008335028423974',
    pairsWithRice: true,
    meatTypes: ['pork'],
    ingredients: [
      {
        key: 'pork_ribs',
        label: '排骨',
        category: 'meat_egg',
        keywords: ['排骨', '肋排', '小排', '猪排'],
        masterFoodId: 'master-meat-pork-ribs',
        isCore: true,
      },
      {
        key: 'corn',
        label: '玉米',
        category: 'staple',
        keywords: ['玉米', '甜玉米'],
        masterFoodId: 'master-staple-sweet-corn',
        isCore: true,
      },
      {
        key: 'carrot',
        label: '胡萝卜',
        category: 'vegetable',
        keywords: ['胡萝卜'],
        masterFoodId: 'master-veg-carrot',
        isCore: false,
      },
      {
        key: 'yam',
        label: '山药',
        category: 'staple',
        keywords: ['山药', '铁棍山药'],
        masterFoodId: 'master-staple-yam',
        isCore: false,
      },
    ],
    seasonings: '小枣、香菜、蒜黄、大葱、大姜、食用油、开水、味精、白胡椒',
    prepSteps: [
      '排骨凉水浸泡半小时以上，凉水下锅焯水，边焯水边打沫，用原汤浇去浮沫，不过凉水。',
      '准备玉米、胡萝卜、山药（去皮戴手套）、小枣、大葱、大姜、香菜、蒜黄。',
    ],
    cookSteps: [
      '热油下排骨，加大葱和大姜炕至微微泛黄。',
      '加入开水，大火煮 10 分钟（出奶白汤的关键）。',
      '捞出葱段，转小火慢煮 30 分钟。',
      '加入胡萝卜、玉米、小枣，进行一次调味后小火煮 10 分钟。',
      '二次调味后加香菜、蒜黄提鲜出锅。',
    ],
    seasonSteps: [
      '一次调味：加入胡萝卜、玉米、小枣时调味。',
      '二次调味：出锅前加味精、白胡椒，再撒香菜、蒜黄提鲜。',
    ],
    notes: [
      '排骨焯水后用原汤去浮沫，切忌过凉水。',
      '铁锅炖出奶白汤的关键在于「热油炕微黄 + 开水 + 大火煮 10 分钟」。',
      '山药去皮时记得戴手套防手痒。',
    ],
  },
];

export function getMeatSpiceGuidesForTypes(
  types: MeatSpiceType[]
): MeatSpiceGuide[] {
  if (!types || types.length === 0) return [];
  const unique = new Set(types);
  return MEAT_SPICE_GUIDES.filter((g) => unique.has(g.type));
}
