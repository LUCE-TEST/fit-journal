package com.fitjournal.app.water;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

import com.fitjournal.app.MainActivity;

/**
 * 定时喝水广播接收器：到点发送高优先级通知（锁屏弹窗 + 震动 + 镜像同步到 vivo WATCH GT 2）
 */
public class WaterReminderReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "fitjournal_water_reminder";
    public static final String EXTRA_CUP_ML = "cupMl";
    public static final String EXTRA_SLOT_LABEL = "slotLabel";

    @Override
    public void onReceive(Context context, Intent intent) {
        int cupMl = intent != null ? intent.getIntExtra(EXTRA_CUP_ML, 300) : 300;
        String slotLabel = intent != null ? intent.getStringExtra(EXTRA_SLOT_LABEL) : "";
        postNotification(context, cupMl, slotLabel);
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "每日喝水定时提醒",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("按设定的饮水时间点准时推送喝水提醒，并同步至 vivo 手表");
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }
    }

    public static void postNotification(Context context, int cupMl, String slotLabel) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        ensureChannel(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            4001,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = slotLabel != null && !slotLabel.isEmpty()
            ? "💧 该喝水啦！（" + slotLabel + "）"
            : "💧 该喝水啦！";
        String body = "建议本次补充约 " + Math.max(50, cupMl) + " mL 温水，打开轻步健身一键打卡";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(pendingIntent);

        nm.notify((int) (System.currentTimeMillis() % 100000L) + 4100, builder.build());
    }
}
