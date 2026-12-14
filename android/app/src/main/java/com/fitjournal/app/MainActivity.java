package com.fitjournal.app;

import android.os.Bundle;
import com.fitjournal.app.watch.VivoWatchPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VivoWatchPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
