package com.empireledger.game;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register local plugins before the bridge starts.
        registerPlugin(EmpireStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
