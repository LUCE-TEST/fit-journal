package com.fitjournal.app.update;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private static final String TAG = "AppUpdatePlugin";
    private long activeDownloadId = -1L;
    private BroadcastReceiver downloadReceiver;

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("packageName", ctx.getPackageName());
            ret.put("versionCode", versionCode);
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法读取应用版本信息: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url", "");
        String versionName = call.getString("versionName", "latest");
        String fileName = call.getString("fileName", "fit-journal-v" + versionName + ".apk");

        if (url == null || url.trim().isEmpty()) {
            call.reject("下载地址为空");
            return;
        }

        String safeFileName = fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!safeFileName.toLowerCase().endsWith(".apk")) {
            safeFileName = safeFileName + ".apk";
        }

        try {
            Context ctx = getContext();
            DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                openUrlFallback(url);
                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("mode", "browser");
                call.resolve(ret);
                return;
            }

            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("轻步健身 v" + versionName);
            req.setDescription("正在下载最新安装包...");
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
            );
            req.setDestinationInExternalPublicDir(
                Environment.DIRECTORY_DOWNLOADS,
                safeFileName
            );

            unregisterDownloadReceiver();
            activeDownloadId = dm.enqueue(req);
            registerDownloadReceiver(dm, activeDownloadId);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("mode", "download_manager");
            ret.put("downloadId", activeDownloadId);
            ret.put("fileName", safeFileName);
            call.resolve(ret);
        } catch (Exception e) {
            Log.w(TAG, "DownloadManager 启动失败，改用浏览器下载: " + e.getMessage());
            try {
                openUrlFallback(url);
                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("mode", "browser");
                call.resolve(ret);
            } catch (Exception inner) {
                call.reject("无法启动下载: " + inner.getMessage());
            }
        }
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("链接不能为空");
            return;
        }
        try {
            openUrlFallback(url);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法打开链接: " + e.getMessage());
        }
    }

    private void openUrlFallback(String url) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private void registerDownloadReceiver(final DownloadManager dm, final long expectedId) {
        final Context appCtx = getContext().getApplicationContext();
        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                if (id != expectedId) return;
                unregisterDownloadReceiver();
                try {
                    Uri apkUri = dm.getUriForDownloadedFile(id);
                    if (apkUri == null) return;
                    Intent installIntent = new Intent(Intent.ACTION_VIEW);
                    installIntent.setDataAndType(
                        apkUri,
                        "application/vnd.android.package-archive"
                    );
                    installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(installIntent);
                } catch (Exception e) {
                    Log.w(TAG, "自动拉起安装器失败: " + e.getMessage());
                }
            }
        };

        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            appCtx.registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED);
        } else {
            appCtx.registerReceiver(downloadReceiver, filter);
        }
    }

    private void unregisterDownloadReceiver() {
        if (downloadReceiver != null) {
            try {
                getContext().getApplicationContext().unregisterReceiver(downloadReceiver);
            } catch (Exception ignored) {
                // 可能已注销
            }
            downloadReceiver = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        unregisterDownloadReceiver();
        super.handleOnDestroy();
    }
}
