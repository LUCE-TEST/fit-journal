package com.fitjournal.app.water;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Calendar;

@CapacitorPlugin(name = "WaterReminder")
public class WaterReminderPlugin extends Plugin {
    private static final int BASE_REQUEST_CODE = 5100;
    private static final int MAX_SLOTS = 24;

    @Override
    public void load() {
        super.load();
        WaterReminderReceiver.ensureChannel(getContext());
    }

    @PluginMethod
    public void syncSchedule(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        int cupMl = Math.max(50, call.getInt("cupMl", 300));
        JSArray timesArray = call.getArray("times");

        cancelExistingAlarms();

        int scheduledCount = 0;
        if (enabled && timesArray != null) {
            AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                int len = Math.min(MAX_SLOTS, timesArray.length());
                for (int i = 0; i < len; i++) {
                    String hhmm = timesArray.optString(i, "");
                    int[] hm = parseHourMinute(hhmm);
                    if (hm == null) continue;

                    Calendar target = Calendar.getInstance();
                    target.set(Calendar.HOUR_OF_DAY, hm[0]);
                    target.set(Calendar.MINUTE, hm[1]);
                    target.set(Calendar.SECOND, 0);
                    target.set(Calendar.MILLISECOND, 0);
                    if (target.getTimeInMillis() <= System.currentTimeMillis()) {
                        target.add(Calendar.DAY_OF_MONTH, 1);
                    }

                    Intent intent = new Intent(getContext(), WaterReminderReceiver.class);
                    intent.putExtra(WaterReminderReceiver.EXTRA_CUP_ML, cupMl);
                    intent.putExtra(WaterReminderReceiver.EXTRA_SLOT_LABEL, hhmm);

                    PendingIntent pi = PendingIntent.getBroadcast(
                        getContext(),
                        BASE_REQUEST_CODE + i,
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );

                    am.setRepeating(
                        AlarmManager.RTC_WAKEUP,
                        target.getTimeInMillis(),
                        AlarmManager.INTERVAL_DAY,
                        pi
                    );
                    scheduledCount++;
                }
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("count", scheduledCount);
        call.resolve(ret);
    }

    @PluginMethod
    public void testNotification(PluginCall call) {
        int cupMl = Math.max(50, call.getInt("cupMl", 300));
        WaterReminderReceiver.postNotification(getContext(), cupMl, "即时测试");
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        cancelExistingAlarms();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private void cancelExistingAlarms() {
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int i = 0; i < MAX_SLOTS; i++) {
            Intent intent = new Intent(getContext(), WaterReminderReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                getContext(),
                BASE_REQUEST_CODE + i,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.cancel(pi);
        }
    }

    private int[] parseHourMinute(String hhmm) {
        if (hhmm == null) return null;
        String[] parts = hhmm.trim().split(":");
        if (parts.length != 2) return null;
        try {
            int h = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            if (h < 0 || h > 23 || m < 0 || m > 59) return null;
            return new int[]{h, m};
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
