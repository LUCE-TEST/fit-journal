package com.fitjournal.app;

import android.os.Bundle;
import com.fitjournal.app.watch.VivoWatchPlugin;
import com.fitjournal.app.water.WaterReminderPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VivoWatchPlugin.class);
        registerPlugin(WaterReminderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
