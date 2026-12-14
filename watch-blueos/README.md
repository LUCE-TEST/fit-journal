# 轻步健身 · vivo WATCH GT 2 手表伴侣 (BlueOS 3.0)

本目录为专为 **vivo WATCH GT 2**（2.07 英寸 `432 × 514` 方形 AMOLED · 蓝河操作系统 BlueOS 3.0）构建的表盘伴侣工程。

## 主要功能
- 接收手机「轻步健身」发起的 **爬楼梯倒计时 / 正计时**（支持开始、暂停、重置、结束震动同步）。
- 调用手表端 `@blueos.health.health` 光学心率传感器每秒采样，并将实时心率（BPM）回传至手机端界面展示与记录。
- 内置 `110 ~ 150 BPM` 心率区间指示，心率超过 `150 BPM` 或 30 分钟结束时手表自动短/长震动提醒。

## 真机运行步骤
1. 下载并安装 **vivo 蓝河 Studio (BlueOS Studio)**。
2. 选择 **导入现有工程**，指向本目录 `/Users/jj/Downloads/小程序/watch-blueos`。
3. 确认 [protocol.js](./src/common/protocol.js) 中的 `SERVER_BASE_URL` 指向你的云端地址（默认已设为 `http://60.205.57.113`）。
4. 连接 **vivo WATCH GT 2**（开启开发者调试）点击运行安装到手表。
5. 在手机浏览器或 APK 中打开「爬楼梯锻炼」→「手表配对与安装」查看 **6 位配对码**，在手表端输入即可秒连！
