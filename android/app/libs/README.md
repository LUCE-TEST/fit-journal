# vivo 智能终端设备 SDK (`device-rpc.aar`) 放置目录

若你已在 [vivo 开放平台](https://developer.vivo.com) 申请并下载了 `device-rpc.aar`：

1. 将 `device-rpc.aar` 直接复制到本目录 (`android/app/libs/device-rpc.aar`)。
2. 在 `android/app/src/main/AndroidManifest.xml` 中取消 `com.vivo.health.appid` 与 `VIVO_ENCRY_STR` 注释并填入你的密钥。
3. 使用 Android Studio 重新 Sync & Build APK，`VivoWatchPlugin` 会自动识别 `device-rpc.aar` 并启用离线蓝牙 RPC 通道。
