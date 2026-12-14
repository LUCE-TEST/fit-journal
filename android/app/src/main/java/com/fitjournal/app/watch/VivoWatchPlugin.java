package com.fitjournal.app.watch;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

import com.fitjournal.app.MainActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

/**
 * vivo 手机与 vivo WATCH GT 2（BlueOS 3.0）原生联动插件：
 * 1. 若在 android/app/libs/ 放入 vivo 开放平台 device-rpc.aar 并传入密钥，自动启用本地蓝牙 RPC 双向通信；
 * 2. 同时维护常驻运动倒计时通知（Chronometer），系统级原子/通知桥接自动镜像到 vivo 手表端。
 */
@CapacitorPlugin(name = "VivoWatch")
public class VivoWatchPlugin extends Plugin {
    private static final String TAG = "VivoWatchPlugin";
    private static final String CHANNEL_ID = "fitjournal_stair_workout";
    private static final int NOTIFICATION_ID = 3001;
    private static final String VIVO_HEALTH_PKG = "com.vivo.health";

    private boolean rpcInitialized = false;
    private boolean watchConnected = false;

    @Override
    public void load() {
        super.load();
        ensureNotificationChannel();
    }

    private boolean hasVivoRpcClasses() {
        try {
            Class.forName("com.vivo.health.device.rpc.DeviceRpcManager");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "爬楼梯锻炼计时与手表同步",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("在通知栏显示爬楼梯倒计时并镜像到 vivo WATCH GT 2");
            nm.createNotificationChannel(channel);
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        boolean sdkLinked = hasVivoRpcClasses();
        JSObject ret = new JSObject();
        ret.put("available", true);
        ret.put("sdkLinked", sdkLinked);
        ret.put("connected", sdkLinked && watchConnected);
        ret.put("watchModel", "vivo WATCH GT 2");
        ret.put("transport", sdkLinked && rpcInitialized ? "vivo_rpc" : "notification_bridge");
        call.resolve(ret);
    }

    @PluginMethod
    public void initialize(PluginCall call) {
        String encryStr = call.getString("encryStr", "");
        boolean sdkLinked = hasVivoRpcClasses();
        if (!sdkLinked) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("sdkLinked", false);
            call.resolve(ret);
            return;
        }

        try {
            // 动态反射调用 DeviceRpcManager.getInstance().init(ctx, encryStr, callback)
            Class<?> mgrClass = Class.forName("com.vivo.health.device.rpc.DeviceRpcManager");
            Object mgr = mgrClass.getMethod("getInstance").invoke(null);

            Class<?> initCbClass = findFirstClass(
                "com.vivo.health.device.rpc.InitCallBack",
                "com.vivo.health.device.rpc.callback.InitCallBack"
            );
            if (mgr != null && initCbClass != null) {
                Object cbProxy = Proxy.newProxyInstance(
                    initCbClass.getClassLoader(),
                    new Class<?>[]{initCbClass},
                    new InvocationHandler() {
                        @Override
                        public Object invoke(Object proxy, Method method, Object[] args) {
                            rpcInitialized = true;
                            startHeartRateReceiver();
                            return null;
                        }
                    }
                );
                mgrClass.getMethod("init", Context.class, String.class, initCbClass)
                    .invoke(mgr, getContext().getApplicationContext(), encryStr, cbProxy);
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("sdkLinked", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.w(TAG, "DeviceRpc 初始化失败: " + e.getMessage());
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("sdkLinked", sdkLinked);
            call.resolve(ret);
        }
    }

    private void startHeartRateReceiver() {
        try {
            Class<?> rpcClientClass = Class.forName("com.vivo.health.device.rpc.RpcClient");
            Object rpcClient = rpcClientClass.getMethod("getInstance").invoke(null);
            if (rpcClient == null) return;

            for (Method m : rpcClientClass.getMethods()) {
                if ("startDataReceiver".equals(m.getName()) && m.getParameterTypes().length == 1) {
                    Class<?> listenerClass = m.getParameterTypes()[0];
                    Object listenerProxy = Proxy.newProxyInstance(
                        listenerClass.getClassLoader(),
                        new Class<?>[]{listenerClass},
                        new InvocationHandler() {
                            @Override
                            public Object invoke(Object proxy, Method method, Object[] args) {
                                if (args != null && args.length > 0 && args[0] != null) {
                                    handleIncomingRpcPayload(args[0]);
                                }
                                return null;
                            }
                        }
                    );
                    m.invoke(rpcClient, listenerProxy);
                    break;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "注册手表心率监听失败: " + e.getMessage());
        }
    }

    private void handleIncomingRpcPayload(Object reqObj) {
        try {
            Method getData = reqObj.getClass().getMethod("getData");
            Object raw = getData.invoke(reqObj);
            if (raw == null) return;
            JSONObject json = new JSONObject(String.valueOf(raw));
            String type = json.optString("type");
            if ("fitjournal_hr_sample".equals(type)) {
                JSONObject data = json.optJSONObject("data");
                if (data != null && data.has("bpm")) {
                    watchConnected = true;
                    JSObject sample = new JSObject();
                    sample.put("bpm", data.optInt("bpm"));
                    sample.put("ts", data.optLong("ts", System.currentTimeMillis()));
                    notifyListeners("heartRateUpdate", sample);
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "解析手表心率数据异常: " + e.getMessage());
        }
    }

    @PluginMethod
    public void syncTimer(PluginCall call) {
        String status = call.getString("status", "idle");
        String mode = call.getString("mode", "countdown");
        long accumulatedMs = call.getLong("accumulatedMs", 0L);
        long goalSeconds = call.getLong("goalSeconds", 1800L);

        boolean rpcSent = false;
        if (hasVivoRpcClasses()) {
            rpcSent = sendTimerViaVivoRpc(status, mode, accumulatedMs, goalSeconds);
        }

        if ("running".equals(status) || "paused".equals(status)) {
            updateOngoingNotification(status, mode, accumulatedMs, goalSeconds);
        } else {
            cancelOngoingNotification();
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("transport", rpcSent ? "vivo_rpc" : "notification_bridge");
        call.resolve(ret);
    }

    @PluginMethod
    public void stopTimerNotification(PluginCall call) {
        cancelOngoingNotification();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private boolean sendTimerViaVivoRpc(
        String status,
        String mode,
        long accumulatedMs,
        long goalSeconds
    ) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("type", "fitjournal_timer_sync");
            JSONObject data = new JSONObject();
            data.put("status", status);
            data.put("mode", mode);
            data.put("accumulatedMs", accumulatedMs);
            data.put("goalSeconds", goalSeconds);
            data.put("ts", System.currentTimeMillis());
            payload.put("data", data);

            Class<?> builderClass = Class.forName("com.vivo.health.device.rpc.Request$Builder");
            Object builder = builderClass.getDeclaredConstructor().newInstance();
            Class<?> actionClass = Class.forName("com.vivo.health.device.rpc.Constant$Action");
            Object actionVal = actionClass.getField("ACTION_DEVICE_BUSINESS_DATA").get(null);

            builderClass.getMethod("action", actionVal.getClass()).invoke(builder, actionVal);
            builderClass.getMethod("pkgName", String.class).invoke(builder, VIVO_HEALTH_PKG);
            builderClass.getMethod("data", String.class).invoke(builder, payload.toString());
            Object request = builderClass.getMethod("build").invoke(builder);

            Class<?> rpcClientClass = Class.forName("com.vivo.health.device.rpc.RpcClient");
            Object rpcClient = rpcClientClass.getMethod("getInstance").invoke(null);
            if (rpcClient != null) {
                rpcClientClass.getMethod("notify", request.getClass()).invoke(rpcClient, request);
                return true;
            }
        } catch (Exception e) {
            Log.w(TAG, "DeviceRpc 推送计时失败: " + e.getMessage());
        }
        return false;
    }

    private void updateOngoingNotification(
        String status,
        String mode,
        long accumulatedMs,
        long goalSeconds
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ActivityCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        NotificationManager nm = (NotificationManager) getContext()
            .getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(getContext(), MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            getContext(),
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean isRunning = "running".equals(status);
        boolean isCountdown = "countdown".equals(mode);
        long goalMs = Math.max(60_000L, goalSeconds * 1000L);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(isRunning ? "轻步爬楼梯 · 锻炼进行中" : "轻步爬楼梯 · 已暂停")
            .setContentText("建议保持心率在 110 ~ 150 BPM 之间")
            .setOngoing(isRunning)
            .setOnlyAlertOnce(true)
            .setContentIntent(pendingIntent);

        if (isRunning) {
            if (isCountdown) {
                long remainingMs = Math.max(0L, goalMs - accumulatedMs);
                builder.setWhen(System.currentTimeMillis() + remainingMs);
                builder.setUsesChronometer(true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    builder.setChronometerCountDown(true);
                }
            } else {
                long baseMs = SystemClock.elapsedRealtime() - accumulatedMs;
                builder.setWhen(System.currentTimeMillis() - accumulatedMs);
                builder.setUsesChronometer(true);
            }
        }

        nm.notify(NOTIFICATION_ID, builder.build());
    }

    private void cancelOngoingNotification() {
        NotificationManager nm = (NotificationManager) getContext()
            .getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIFICATION_ID);
        }
    }

    private Class<?> findFirstClass(String... candidates) {
        for (String name : candidates) {
            try {
                return Class.forName(name);
            } catch (ClassNotFoundException ignored) {
                // 继续尝试下一个候选类名
            }
        }
        return null;
    }
}
