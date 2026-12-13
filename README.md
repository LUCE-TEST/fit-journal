# 轻步健身 · FitJournal

一款支持 **Android / iOS / Mac 三端通用**、采用**暖色调极简生活风**的个人健身打卡应用，支持 **Supabase 多端云端实时同步** 与 **本地离线使用**。

## 核心四大模块

1. **饮食模块（体重联动 + App 内自建公式）**
   - 根据当前体重（kg）自动计算每日目标碳水、蛋白质、脂肪与总热量。
   - 支持「每公斤系数快捷模式」与「自由数学公式模式」（如 `(weight * 24 - 300) * 0.4 / 4`），内置 4 套常见减脂/维持/碳循环预设。
   - 按早/中/晚/加餐直接调用食物库完成每日摄入打卡。

2. **食物热量统计模块（免费离线 OCR 识别包装袋）**
   - 纯本地免费 `Tesseract.js` 中英文离线识别 + 客户端对比度增强与旋转预处理。
   - 专门针对中国 GB 28050 包装袋营养成分表解析：自动过滤 `NRV%` 干扰、自动把 `千焦 (kJ)` 换算为 `千卡 (kcal)`、支持每 100g / 每 100mL / 每份基准。

3. **健身锻炼模块（每日 30 分钟爬楼梯）**
   - 防切后台漂移的 30 分钟爬楼梯计时器（倒计时/正计时双模式），支持多次分段累计打卡。
   - 计时器下方醒目提示 **「建议心率保持在 110 ~ 150 BPM 之间」**。

4. **统计与分析模块（运动 × 饮食 → 体重归因）**
   - 记录每日体重与目标体重，提供 7/30/90 天体重曲线（含 7 日移动均线）、热量预算对比图与近 28 天爬楼梯热力日历。
   - 内置零 API 成本的本地归因分析引擎，结合饮食达标率与爬楼梯完成情况生成中文体重诊断与调整建议。

---

## 本地启动与测试

```bash
npm install
npm run dev      # 启动本地开发预览（支持手机局域网访问）
npm run test     # 运行公式解析、OCR 解析、归因分析单元测试
npm run build    # TypeScript 类型检查 + PWA 生产构建
```

## 阿里云 ECS 一键部署（Mac / iPhone / 安卓 4G/5G 流量统一访问）

项目已内置零依赖 **Node.js + SQLite** 后端（[`server/index.mjs`](server/index.mjs)），支持账号注册登录与数据持久化存储在服务器磁盘 `/var/lib/fit-journal/fitjournal.db`（每日凌晨 3 点自动备份）。

1. **在阿里云控制台安全组放行 `80` 端口**（入方向：`0.0.0.0/0`）。
2. **在本机终端执行一键部署脚本**：
   ```bash
   bash deploy/deploy-to-aliyun.sh 60.205.57.113
   ```
3. 部署完成后，Mac、iPhone 与安卓手机（含 4G/5G 手机流量）直接访问 `http://60.205.57.113`，使用同一邮箱账号登录即可多端数据完全一致。

## 让安卓手机连 4G/5G 流量访问 & 多端账号同步（或使用 Supabase 托管）

`localhost` 和 `192.168.x.x` 只能在同一个 Wi-Fi 下访问。若要在外出时使用 **安卓手机 4G/5G 流量** 与 Mac/iPhone 访问同一份数据，请按以下 3 步部署：

1. **配置云端数据库（Supabase）**
   - 登录 [Supabase](https://supabase.com) 创建免费项目，在 **SQL Editor** 执行 [`supabase/schema.sql`](supabase/schema.sql)。
   - 在 **Authentication → Providers → Email** 中可按需关闭 `Confirm email`（注册后即可直接登录，无需等邮件验证）。
   - 在 **Project Settings → API** 复制 `Project URL` 和 `anon public` key；本地调试可填入 `.env.local`（参考 `.env.example`）。

2. **推送代码到 GitHub**
   ```bash
   git push -u origin main
   ```

3. **部署到公网 HTTPS（Vercel 或 Cloudflare Pages）**
   - 登录 [Vercel](https://vercel.com)（或 Cloudflare Pages）导入你的私有 GitHub 仓库 `fit-journal`；
   - 在 **Environment Variables** 填入 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`；
   - 点击 **Deploy** 后即可得到一个永久 `https://` 网址（项目已包含 [`vercel.json`](vercel.json) 与 [`public/_redirects`](public/_redirects) 路由配置）。
   - 用安卓手机（连 4G/5G 流量或任意 Wi-Fi）和 Mac 打开该网址，**登录同一个邮箱账号**，即可实时共享全部饮食、食物库、爬楼梯和体重数据，并可安装为桌面独立 App。

## 打包原生 Android APK / iOS App（Capacitor）

安装好 Android Studio（安卓）或 Xcode（苹果）后执行：

```bash
npm run build
npx cap add android   # 首次生成 Android 原生工程
npx cap add ios       # 首次生成 iOS 原生工程
npm run cap:sync      # 同步前端构建产物
npm run cap:android   # 在 Android Studio 打开打包 APK
```

> **零环境立刻使用**：在 Mac Safari / Chrome 或手机浏览器打开部署后的页面，直接点击「添加到程序坞 / 添加到主屏幕」即可作为独立 PWA 应用离线运行。
