package com.empireledger.game;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Environment;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/**
 * Public-storage save plugin.
 *
 * Capacitor's Filesystem plugin only reaches app-scoped directories, so the
 * game's "SAVES" folder next to Downloads needs a small native helper. This
 * writes to:
 *
 *   /storage/emulated/0/Empire/saves/<key>.json      (public, user-visible)
 *
 * and falls back to the app's external files dir when public storage is not
 * granted, so saving never silently loses data.
 */
@CapacitorPlugin(
    name = "EmpireStorage",
    permissions = {
        @Permission(alias = "storage", strings = {Manifest.permission.WRITE_EXTERNAL_STORAGE})
    }
)
public class EmpireStoragePlugin extends Plugin {

    private static final String TAG = "EmpireStorage";
    private static final String SUBDIR = "saves";

    /** Public root: /storage/emulated/0/Empire. */
    private File publicRoot() {
        return new File(Environment.getExternalStorageDirectory(), "Empire");
    }

    private File fallbackRoot() {
        File external = getContext().getExternalFilesDir(null);
        if (external == null) external = getContext().getFilesDir();
        return new File(external, "Empire");
    }

    private boolean canUsePublicStorage() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Android 11+ grants all-files access only via MANAGE_EXTERNAL_STORAGE.
            return Environment.isExternalStorageManager();
        }
        return getContext().checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            == PackageManager.PERMISSION_GRANTED;
    }

    private File targetDir() throws IOException {
        File root = canUsePublicStorage() ? publicRoot() : fallbackRoot();
        File dir = new File(root, SUBDIR);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IOException("could not create " + dir.getAbsolutePath());
        }
        return dir;
    }

    private File fileFor(String key) throws IOException {
        String safe = key.replaceAll("[^A-Za-z0-9._-]", "_");
        return new File(targetDir(), safe + ".json");
    }

    /** Reports where saves are landing, so the UI can show the real path. */
    @PluginMethod
    public void location(PluginCall call) {
        JSObject ret = new JSObject();
        boolean pub = canUsePublicStorage();
        File dir;
        try {
            dir = targetDir();
        } catch (IOException e) {
            call.reject("Could not resolve save directory", e);
            return;
        }
        ret.put("public", pub);
        ret.put("path", dir.getAbsolutePath());
        ret.put("needsPermission", !pub && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R);
        call.resolve(ret);
    }

    /** Opens the system "All files access" screen on Android 11+. */
    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !Environment.isExternalStorageManager()) {
            try {
                android.content.Intent intent = new android.content.Intent(
                    android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION
                );
                intent.setData(android.net.Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(intent);
                call.resolve();
                return;
            } catch (Exception e) {
                Log.w(TAG, "could not open all-files settings", e);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void write(PluginCall call) {
        String key = call.getString("key");
        String data = call.getString("data");
        if (key == null || data == null) {
            call.reject("key and data are required");
            return;
        }
        try {
            File file = fileFor(key);
            Files.write(file.toPath(), data.getBytes(StandardCharsets.UTF_8));
            JSObject ret = new JSObject();
            ret.put("path", file.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "write failed", e);
            call.reject("Could not write save file", e);
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            File file = fileFor(key);
            if (!file.exists()) {
                call.resolve(null);
                return;
            }
            JSObject ret = new JSObject();
            ret.put("data", new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            ret.put("path", file.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "read failed", e);
            call.reject("Could not read save file", e);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            File file = fileFor(key);
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not delete save file", e);
        }
    }
}
