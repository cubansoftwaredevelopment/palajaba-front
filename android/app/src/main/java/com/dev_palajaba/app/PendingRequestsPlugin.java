package com.dev_palajaba.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PendingRequests")
public class PendingRequestsPlugin extends Plugin {
    private static PendingRequestsPlugin instance;
    private static JSObject pendingUpdate;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void start(PluginCall call) {
        Intent intent = new Intent(getContext(), PendingRequestsService.class);
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            getContext().startForegroundService(intent);
        } else {
            getContext().startService(intent);
        }
        call.resolve(new JSObject());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        PendingRequestsService.stop(getContext());
        call.resolve(new JSObject());
    }

    static void rememberUpdateTap(Intent intent) {
        if (intent == null) return;
        Bundle extras = intent.getExtras();
        String screen = extra(extras, "screen");
        if (!"app_update".equals(screen)) return;
        String platform = extra(extras, "platform").toLowerCase(java.util.Locale.ROOT);
        if (platform.isEmpty()) platform = "android";
        JSObject data = new JSObject();
        data.put("platform", platform);
        data.put("version", extra(extras, "version"));
        data.put("release_id", extra(extras, "release_id"));
        pendingUpdate = data;
        deliverPendingUpdate();
    }

    @PluginMethod
    public void consumeAppUpdateTap(PluginCall call) {
        JSObject result = new JSObject();
        if (pendingUpdate == null) {
            result.put("pending", false);
            call.resolve(result);
            return;
        }
        result.put("pending", true);
        result.put("platform", pendingUpdate.getString("platform", ""));
        result.put("version", pendingUpdate.getString("version", ""));
        result.put("release_id", pendingUpdate.getString("release_id", ""));
        pendingUpdate = null;
        call.resolve(result);
    }

    private static String extra(Bundle extras, String name) {
        if (extras == null || name == null) return "";
        Object direct = extras.get(name);
        if (direct != null) return String.valueOf(direct);
        for (String key : extras.keySet()) {
            if (key != null && key.equalsIgnoreCase(name)) {
                Object value = extras.get(key);
                if (value != null) return String.valueOf(value);
            }
        }
        return "";
    }

    private static void deliverPendingUpdate() {
        if (instance == null || instance.getBridge() == null || pendingUpdate == null) return;
        WebView view = instance.getBridge().getWebView();
        Runnable deliver = () -> {
            if (instance == null || instance.getBridge() == null) return;
            instance.getBridge().eval("window.__palaJabaAppUpdateTap && window.__palaJabaAppUpdateTap()", null);
        };
        if (view != null) view.post(deliver);
        else deliver.run();
    }

    static void drainFromService() {
        if (instance == null || instance.getBridge() == null) return;
        instance.getBridge().eval("window.__palaJabaDrainOutbox && window.__palaJabaDrainOutbox()", null);
    }

    static void resumeWebView() {
        if (instance == null || instance.getBridge() == null) return;
        WebView view = instance.getBridge().getWebView();
        if (view == null) return;
        view.post(() -> {
            view.resumeTimers();
            view.onResume();
        });
    }
}
