package com.fitjournal.app.watch;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

import com.fitjournal.app.MainActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 原生 BLE 标准心率广播（0x180D / 0x2A37）直连插件：
 * 1. 支持直接扫描并连接 vivo WATCH GT 2「心率广播」及各类标准 BLE 心率设备；
 * 2. 订阅 0x2A37 心率特征值并实时推送 BPM 给前端；
 * 3. 在心率低于 110 或高于 150 BPM 时触发原生区分震动 + 高优先级通知（镜像回手表）。
 */
@CapacitorPlugin(
    name = "BleHeartRate",
    permissions = {
        @Permission(
            alias = "bluetoothScan",
            strings = { Manifest.permission.BLUETOOTH_SCAN }
        ),
        @Permission(
            alias = "bluetoothConnect",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        ),
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION }
        )
    }
)
public class BleHeartRatePlugin extends Plugin {
    private static final String TAG = "BleHeartRatePlugin";
    private static final String PREFS_NAME = "fitjournal_ble_hr";
    private static final String KEY_LAST_ADDR = "last_device_address";
    private static final String KEY_LAST_NAME = "last_device_name";

    private static final String HR_ALERT_CHANNEL_ID = "fitjournal_hr_alert";
    private static final int HR_ALERT_NOTIFICATION_ID = 3002;

    private static final UUID HRS_UUID =
        UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    private static final UUID HRM_UUID =
        UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    private static final UUID CCCD_UUID =
        UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private static final Pattern WEARABLE_NAME_PATTERN = Pattern.compile(
        "(watch|gt|vivo|iqoo|band|hr|heart|polar|garmin|magene|coospo|huawei|mi|amazfit)",
        Pattern.CASE_INSENSITIVE
    );

    private static final long SCAN_TIMEOUT_MS = 15_000L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Set<String> emittedAddresses = new HashSet<>();

    private BluetoothLeScanner activeScanner;
    private ScanCallback scanCallback;
    private BluetoothGatt activeGatt;
    private boolean scanning = false;
    private boolean connecting = false;
    private boolean connected = false;
    private String connectedAddress = "";
    private String connectedName = "";
    private Runnable scanTimeoutRunnable;

    @Override
    public void load() {
        super.load();
        ensureHrAlertChannel();
    }

    private void ensureHrAlertChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                HR_ALERT_CHANNEL_ID,
                "心率超限预警（110~150 BPM）",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("爬楼梯心率低于 110 或高于 150 BPM 时发出震动与提醒（可镜像至手表）");
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }
    }

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager bm = (BluetoothManager) getContext()
            .getSystemService(Context.BLUETOOTH_SERVICE);
        return bm != null ? bm.getAdapter() : null;
    }

    private boolean isBleSupported() {
        return getContext().getPackageManager()
            .hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)
            && getBluetoothAdapter() != null;
    }

    private boolean hasScanPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return getPermissionState("bluetoothScan") == PermissionState.GRANTED
                && getPermissionState("bluetoothConnect") == PermissionState.GRANTED;
        }
        return getPermissionState("location") == PermissionState.GRANTED;
    }

    private String[] requiredPermissionAliases() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return new String[] { "bluetoothScan", "bluetoothConnect" };
        }
        return new String[] { "location" };
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private void saveLastDevice(String address, String name) {
        getPrefs().edit()
            .putString(KEY_LAST_ADDR, address != null ? address : "")
            .putString(KEY_LAST_NAME, name != null ? name : "")
            .apply();
    }

    @PluginMethod
    public void getState(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        SharedPreferences prefs = getPrefs();
        JSObject ret = new JSObject();
        ret.put("supported", isBleSupported());
        ret.put("bluetoothEnabled", adapter != null && adapter.isEnabled());
        ret.put("connected", connected);
        ret.put("connecting", connecting);
        ret.put("scanning", scanning);
        ret.put("deviceName", connectedName);
        ret.put("deviceAddress", connectedAddress);
        ret.put("lastDeviceName", prefs.getString(KEY_LAST_NAME, ""));
        ret.put("lastDeviceAddress", prefs.getString(KEY_LAST_ADDR, ""));
        call.resolve(ret);
    }

    @PluginMethod
    public void startScan(PluginCall call) {
        if (!isBleSupported()) {
            call.reject("当前设备不支持低功耗蓝牙（BLE）");
            return;
        }
        if (!hasScanPermissions()) {
            requestPermissionForAliases(requiredPermissionAliases(), call, "handleScanPermissions");
            return;
        }
        beginBleScan(call);
    }

    @PermissionCallback
    private void handleScanPermissions(PluginCall call) {
        if (!hasScanPermissions()) {
            call.reject("未授予蓝牙扫描/连接权限，请在系统设置中允许轻步健身访问「附近的设备」");
            return;
        }
        beginBleScan(call);
    }

    @SuppressLint("MissingPermission")
    private void beginBleScan(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("请先开启手机蓝牙");
            return;
        }

        stopScanInternal();
        emittedAddresses.clear();

        // 优先列出已配对的手表 / 可穿戴设备
        try {
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            if (bonded != null) {
                for (BluetoothDevice dev : bonded) {
                    String addr = dev.getAddress();
                    String name = dev.getName();
                    if (addr == null || name == null || name.trim().isEmpty()) continue;
                    if (WEARABLE_NAME_PATTERN.matcher(name).find()) {
                        emitDeviceFound(addr, name, -45, false, true);
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "读取已配对蓝牙设备失败: " + e.getMessage());
        }

        BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
        if (scanner == null) {
            call.reject("无法启动蓝牙扫描器，请确认手机蓝牙已开启");
            return;
        }

        activeScanner = scanner;
        scanning = true;
        scanCallback = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult result) {
                handleScanResult(result);
            }

            @Override
            public void onBatchScanResults(List<ScanResult> results) {
                if (results == null) return;
                for (ScanResult r : results) {
                    handleScanResult(r);
                }
            }

            @Override
            public void onScanFailed(int errorCode) {
                Log.w(TAG, "BLE 扫描失败 code=" + errorCode);
                scanning = false;
                emitConnectionState("disconnected", "", "", "扫描失败（错误码 " + errorCode + "）");
            }
        };

        ScanSettings settings = new ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build();
        try {
            scanner.startScan(null, settings, scanCallback);
        } catch (Exception e) {
            scanning = false;
            call.reject("启动扫描失败: " + e.getMessage());
            return;
        }

        scanTimeoutRunnable = () -> stopScanInternal();
        mainHandler.postDelayed(scanTimeoutRunnable, SCAN_TIMEOUT_MS);

        JSObject ret = new JSObject();
        ret.put("scanning", true);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private void handleScanResult(ScanResult result) {
        if (result == null || result.getDevice() == null) return;
        BluetoothDevice dev = result.getDevice();
        String addr = dev.getAddress();
        if (addr == null || addr.isEmpty()) return;

        ScanRecord record = result.getScanRecord();
        boolean hasHrService = false;
        String name = null;

        if (record != null) {
            List<ParcelUuid> uuids = record.getServiceUuids();
            if (uuids != null) {
                for (ParcelUuid u : uuids) {
                    if (u != null && HRS_UUID.equals(u.getUuid())) {
                        hasHrService = true;
                        break;
                    }
                }
            }
            name = record.getDeviceName();
        }
        if (name == null || name.trim().isEmpty()) {
            try {
                name = dev.getName();
            } catch (Exception ignored) {
                // 忽略
            }
        }
        if (name == null || name.trim().isEmpty()) {
            if (!hasHrService) return;
            name = "心率广播设备 (" + addr.substring(Math.max(0, addr.length() - 5)) + ")";
        }

        if (!hasHrService && !WEARABLE_NAME_PATTERN.matcher(name).find()) {
            return;
        }

        emitDeviceFound(addr, name.trim(), result.getRssi(), hasHrService, false);
    }

    private void emitDeviceFound(
        String address,
        String name,
        int rssi,
        boolean hasHrService,
        boolean bonded
    ) {
        String key = address.toUpperCase(Locale.ROOT) + ":" + (hasHrService ? "1" : "0");
        if (emittedAddresses.contains(key)) return;
        emittedAddresses.add(key);

        JSObject payload = new JSObject();
        payload.put("address", address);
        payload.put("name", name);
        payload.put("rssi", rssi);
        payload.put("hasHrService", hasHrService);
        payload.put("bonded", bonded);
        notifyListeners("deviceFound", payload);
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        stopScanInternal();
        JSObject ret = new JSObject();
        ret.put("scanning", false);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private void stopScanInternal() {
        if (scanTimeoutRunnable != null) {
            mainHandler.removeCallbacks(scanTimeoutRunnable);
            scanTimeoutRunnable = null;
        }
        if (activeScanner != null && scanCallback != null) {
            try {
                activeScanner.stopScan(scanCallback);
            } catch (Exception ignored) {
                // 忽略
            }
        }
        scanCallback = null;
        activeScanner = null;
        scanning = false;
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address", "");
        String name = call.getString("name", "");
        if (address == null || address.trim().isEmpty()) {
            call.reject("蓝牙设备地址不能为空");
            return;
        }
        if (!hasScanPermissions()) {
            requestPermissionForAliases(requiredPermissionAliases(), call, "handleConnectPermissions");
            return;
        }
        beginConnect(call, address.trim(), name != null ? name.trim() : "");
    }

    @PermissionCallback
    private void handleConnectPermissions(PluginCall call) {
        if (!hasScanPermissions()) {
            call.reject("未授予蓝牙连接权限");
            return;
        }
        String address = call.getString("address", "");
        String name = call.getString("name", "");
        beginConnect(call, address.trim(), name != null ? name.trim() : "");
    }

    @SuppressLint("MissingPermission")
    private void beginConnect(PluginCall call, String address, String hintName) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("请先开启手机蓝牙");
            return;
        }

        stopScanInternal();
        closeGattInternal();

        BluetoothDevice device;
        try {
            device = adapter.getRemoteDevice(address);
        } catch (IllegalArgumentException e) {
            call.reject("无效的蓝牙地址: " + address);
            return;
        }

        String displayName = !hintName.isEmpty()
            ? hintName
            : (device.getName() != null ? device.getName() : address);

        connecting = true;
        connected = false;
        connectedAddress = address;
        connectedName = displayName;
        emitConnectionState("connecting", displayName, address, null);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                activeGatt = device.connectGatt(
                    getContext(),
                    false,
                    gattCallback,
                    BluetoothDevice.TRANSPORT_LE
                );
            } else {
                activeGatt = device.connectGatt(getContext(), false, gattCallback);
            }
            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("deviceName", displayName);
            ret.put("deviceAddress", address);
            call.resolve(ret);
        } catch (Exception e) {
            connecting = false;
            connected = false;
            emitConnectionState("disconnected", "", "", "连接失败: " + e.getMessage());
            call.reject("连接失败: " + e.getMessage());
        }
    }

    private final BluetoothGattCallback gattCallback = new BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        @Override
        public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
            if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                Log.i(TAG, "GATT 已连接，开始发现服务...");
                gatt.discoverServices();
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                Log.i(TAG, "GATT 已断开 status=" + status);
                boolean hadError = status != BluetoothGatt.GATT_SUCCESS && (connecting || connected);
                String errMsg = hadError
                    ? "连接已断开（请确认手表「心率广播」保持开启）"
                    : null;
                closeGattInternal();
                connecting = false;
                connected = false;
                emitConnectionState("disconnected", "", "", errMsg);
            }
        }

        @SuppressLint("MissingPermission")
        @Override
        public void onServicesDiscovered(BluetoothGatt gatt, int status) {
            if (status != BluetoothGatt.GATT_SUCCESS) {
                closeGattInternal();
                connecting = false;
                connected = false;
                emitConnectionState("disconnected", "", "", "未能读取手表蓝牙服务");
                return;
            }

            BluetoothGattService hrService = gatt.getService(HRS_UUID);
            if (hrService == null) {
                closeGattInternal();
                connecting = false;
                connected = false;
                emitConnectionState(
                    "disconnected",
                    "",
                    "",
                    "未检测到标准心率广播服务（0x180D），请先在手表打开「心率广播」开关"
                );
                return;
            }

            BluetoothGattCharacteristic hrChar = hrService.getCharacteristic(HRM_UUID);
            if (hrChar == null) {
                closeGattInternal();
                connecting = false;
                connected = false;
                emitConnectionState("disconnected", "", "", "手表心率广播特征（0x2A37）不可用");
                return;
            }

            boolean ok = gatt.setCharacteristicNotification(hrChar, true);
            BluetoothGattDescriptor cccd = hrChar.getDescriptor(CCCD_UUID);
            if (cccd != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    gatt.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                } else {
                    cccd.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                    gatt.writeDescriptor(cccd);
                }
            }

            connecting = false;
            connected = ok;
            if (ok) {
                saveLastDevice(connectedAddress, connectedName);
                emitConnectionState("connected", connectedName, connectedAddress, null);
            } else {
                emitConnectionState("disconnected", "", "", "订阅心率通知失败");
            }
        }

        @Override
        public void onCharacteristicChanged(
            BluetoothGatt gatt,
            BluetoothGattCharacteristic characteristic,
            byte[] value
        ) {
            if (HRM_UUID.equals(characteristic.getUuid()) && value != null) {
                dispatchHeartRateBytes(value);
            }
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onCharacteristicChanged(
            BluetoothGatt gatt,
            BluetoothGattCharacteristic characteristic
        ) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                && HRM_UUID.equals(characteristic.getUuid())) {
                byte[] value = characteristic.getValue();
                if (value != null) {
                    dispatchHeartRateBytes(value);
                }
            }
        }
    };

    private void dispatchHeartRateBytes(byte[] bytes) {
        if (bytes == null || bytes.length < 2) return;
        int flags = bytes[0] & 0xFF;
        boolean isUint16 = (flags & 0x01) != 0;
        int bpm;
        if (isUint16) {
            if (bytes.length < 3) return;
            bpm = (bytes[1] & 0xFF) | ((bytes[2] & 0xFF) << 8);
        } else {
            bpm = bytes[1] & 0xFF;
        }
        if (bpm < 30 || bpm > 240) return;

        JSObject sample = new JSObject();
        sample.put("bpm", bpm);
        sample.put("ts", System.currentTimeMillis());
        sample.put("deviceName", connectedName);
        sample.put("deviceAddress", connectedAddress);
        notifyListeners("heartRate", sample);
    }

    private void emitConnectionState(
        String state,
        String deviceName,
        String deviceAddress,
        String error
    ) {
        JSObject payload = new JSObject();
        payload.put("state", state);
        payload.put("deviceName", deviceName != null ? deviceName : "");
        payload.put("deviceAddress", deviceAddress != null ? deviceAddress : "");
        if (error != null) {
            payload.put("error", error);
        }
        notifyListeners("connectionState", payload);
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        stopScanInternal();
        closeGattInternal();
        connecting = false;
        connected = false;
        connectedAddress = "";
        connectedName = "";
        emitConnectionState("disconnected", "", "", null);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    private void closeGattInternal() {
        if (activeGatt != null) {
            try {
                activeGatt.disconnect();
            } catch (Exception ignored) {
                // 忽略
            }
            try {
                activeGatt.close();
            } catch (Exception ignored) {
                // 忽略
            }
            activeGatt = null;
        }
    }

    @PluginMethod
    public void triggerHrZoneAlert(PluginCall call) {
        String zone = call.getString("zone", "high");
        int bpm = call.getInt("bpm", 0);
        boolean isHigh = "high".equals(zone);

        // 1. 手机端区分震动：高于 150 双震，低于 110 单短震
        triggerVibration(isHigh);

        // 2. 发送高优先级提醒通知（vivo 手机会自动镜像到手表端产生手腕震动）
        postHrAlertNotification(isHigh, bpm);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private void triggerVibration(boolean isHigh) {
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getContext()
                    .getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) getContext()
                    .getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (isHigh) {
                    long[] timings = new long[] { 0, 240, 140, 240 };
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vibrator.vibrate(
                        VibrationEffect.createOneShot(180, VibrationEffect.DEFAULT_AMPLITUDE)
                    );
                }
            } else {
                if (isHigh) {
                    vibrator.vibrate(new long[] { 0, 240, 140, 240 }, -1);
                } else {
                    vibrator.vibrate(180);
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "触发心率预警震动失败: " + e.getMessage());
        }
    }

    private void postHrAlertNotification(boolean isHigh, int bpm) {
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
            1,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = isHigh
            ? "心率高于 150 · 请适当减速"
            : "心率低于 110 · 可适当加快";
        String body = bpm > 0
            ? "当前实时心率 " + bpm + " BPM，请保持在 110 ~ 150 BPM 区间。"
            : "当前心率超出 110 ~ 150 BPM 目标区间，请注意调整节奏。";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            getContext(),
            HR_ALERT_CHANNEL_ID
        )
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        nm.notify(HR_ALERT_NOTIFICATION_ID, builder.build());
    }

    @Override
    protected void handleOnDestroy() {
        stopScanInternal();
        closeGattInternal();
        super.handleOnDestroy();
    }
}
