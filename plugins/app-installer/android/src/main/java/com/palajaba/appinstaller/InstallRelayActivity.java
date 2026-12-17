package com.palajaba.appinstaller;

import android.app.Activity;
import android.os.Bundle;
import java.io.File;

public class InstallRelayActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String path = getIntent().getStringExtra(ApkInstalls.EXTRA_PATH);
        long id = getIntent().getLongExtra(ApkInstalls.EXTRA_ID, -1);
        new Thread(() -> {
            File file = path == null || path.isEmpty() ? null : new File(path);
            if (file != null && file.isFile()) ApkInstalls.installFile(this, file);
            else ApkInstalls.launchDownload(this, id);
            runOnUiThread(this::finish);
        }).start();
    }
}
