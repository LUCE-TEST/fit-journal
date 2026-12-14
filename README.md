# 轻步健身 · FitJournal

一款采用**暖色调极简生活风**、支持 **Web / PWA / 原生安卓 APK（vivo 适配）/ vivo WATCH GT 2（BlueOS 3.0）** 多端实时同步的个人健身打卡应用，内置零依赖 **Node.js 22+ & SQLite** 自建多端同步后端。

## 团队协作与操作文档导航

新加入开发的同学请先阅读以下规范文档，再拉分支开发与提交 PR：

| 文档 | 用途说明 |
| :--- | :--- |
| [CONTRIBUTING.md](CONTRIBUTING.md) | **GitHub 协作总规**：协作者权限设置、`main` 分支保护、分支规范、Conventional Commits、PR 审核、发版流程与安全红线 |
| [docs/TEAM_OPERATIONS_GUIDE.md](docs/TEAM_OPERATIONS_GUIDE.md) | **团队开发与运维实操手册**：代码目录分工、本地全栈联调、SQLite 安全迁移、Android JDK 21 打包、Watch BlueOS 导入与阿里云部署 |
| [docs/VIVO_WATCH_GT2_GUIDE.md](docs/VIVO_WATCH_GT2_GUIDE.md) | **vivo 手机 + vivo WATCH GT 2 手表联动配置指南**：6 位配对码云端中继与 `device-rpc.aar` 扩展说明 |
| [CHANGELOG.md](CHANGELOG.md) | **版本变更记录**：按 `vMAJOR.MINOR.PATCH` 维护的已发布版本与 `[Unreleased]` 待发布清单 |

---

## 核心五大模块

1. **今日饮食（`diet`）**
   - 根据当前体重（kg）与 App 内自定义数学公式自动推算每日碳水、蛋白质、脂肪与总热量。
   - 内置 **蒸米饭系数**（仅对生米生效，默认 `×1.5`），选配或记入生米饭时自动估算需加水量与熟重。
   - **按体重智能自动选配**：严格遵循 **`① 主食吃够碳水 → ② 肉蛋类填充蛋白与脂肪 → ③ 蔬菜类适当补充`** 顺序，自动跳过每 100g 宏量之和异常的食材。
   - **AI 一日三餐菜谱规划**：基于当日所选肉蛋类与蔬菜类调用大模型规划早/中/晚菜名、用料与步骤做法（离线时自动降级本地菜谱引擎）。

2. **食物热量库（`foods`）**
   - **我的饮食库**：支持阿里云百炼 `qwen3-vl-plus` 视觉大模型识图 + `Tesseract.js` 离线 OCR 兜底，自动过滤 `NRV%` 并将 `千焦 (kJ)` 换算为 `千卡 (kcal)`，严格归类为 `主食类` / `肉蛋类` / `蔬菜类`。
   - **食物热量总库**：基于《中国食物成分表（标准版第6版）》内置 83 项常见食材，支持多端云同步**增删改查（CRUD）**、恢复默认与单选/批量拉取到个人饮食库。

3. **喝水提醒（`water`）**
   - 自定义每日饮水目标（mL）与喝水次数，自动均分并支持手动微调提醒时间表。
   - 支持桌面端/移动端提示音、中文语音播报、弹窗强提醒，以及原生安卓 APK `AlarmManager` 定时锁屏推送并镜像至 vivo 手表。
   - 提供当日 / 近 7 天 / 近 30 天饮水完成统计图表。

4. **爬楼梯锻炼（`workout`）**
   - 防切后台漂移且跨标签页保活的 30 分钟倒计时 / 正计时双模式计时器，支持分段累计与连续达标天数统计。
   - 计时器正下方醒目提示 **「建议心率保持在 110 ~ 150 BPM 之间」**。
   - **五端适配结束提醒**（Mac / Windows / Android / iOS / HarmonyOS）：WAV 循环铃声 + 中文语音 + 震动 + 标签页闪烁 + 跨页弹窗。
   - **vivo 手机 + vivo WATCH GT 2（BlueOS 3.0）双向联动**：6 位配对码秒连、实时同步倒计时与光学心率曲线，打卡记录保存平均/最高心率。

5. **统计分析（`analytics`）**
   - 每日体重与目标体重打卡、7/30/90 天体重曲线（含 7 日移动均线）、热量预算对比图与近 28 天爬楼梯热力日历。
   - 内置中文体重归因诊断引擎，结合饮食达成率与爬楼梯完成度输出调整建议。

---

## 目录结构速览

```text
├── src/
│   ├── features/         # 五大业务页面：diet / foods / water / workout / analytics
│   ├── lib/              # 核心领域纯函数与单测：formula / ocr / diet / water / workout / analytics / date.ts
│   ├── services/         # 前后端通信客户端（selfHostedClient / repository / seedData）
│   ├── store/            # React 全局状态（AppContext.tsx）
│   └── data/             # 83 项国标食物参考总库数据与校验测试
├── server/               # Node.js 22+ 原生 SQLite (WAL) 自建后端、OCR/菜谱 LLM 代理与每日热备份
├── android/              # Capacitor 7 原生安卓工程（含 VivoWatchPlugin / WaterReminderPlugin）
├── watch-blueos/         # vivo WATCH GT 2 (BlueOS 3.0 · 432×514) 手表伴侣纯源码 src/
├── deploy/               # 阿里云 ECS 一键打包部署与 systemd 初始化脚本
├── docs/                 # 团队开发运维手册与手表联动文档
└── .github/              # CI 工作流、CODEOWNERS、Issue/PR 模板
```

---

## 本地启动与常用命令

> 环境要求：**Node.js >= 22**（后端使用了 Node 内置 `node:sqlite` 模块）。

```bash
# 1. 安装依赖
npm ci

# 2. 启动本地开发（建议开两个终端）
npm run server   # 终端 A：启动本地 Node + SQLite 后端 (http://localhost:3001)
npm run dev      # 终端 B：启动前端 Vite 开发服务器 (http://localhost:5173)

# 3. 验证测试与构建（提交 PR 前必跑）
npm run test     # 运行 Vitest 前后端单元与集成测试
npm run build    # TypeScript 类型检查 + Vite/PWA 生产构建
```

### 原生安卓 APK 构建（macOS）

Capacitor Android 工程使用 Gradle 8.11.1，**请务必使用 JDK 21** 编译（详见 [团队开发与运维操作手册](docs/TEAM_OPERATIONS_GUIDE.md)）：

```bash
npm run build:android
cd android && JAVA_HOME="/Users/jj/Library/Java/JavaVirtualMachines/jbr-21.0.11/Contents/Home" ./gradlew assembleDebug
```

### 阿里云 ECS 生产部署

```bash
bash deploy/deploy-to-aliyun.sh <服务器IP>
```
