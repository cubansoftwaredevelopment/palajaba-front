package com.palajaba.appinstaller;

import android.app.ActivityManager;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.database.Cursor;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.util.List;

public class AppDownloadService extends Service {
    private static final String PROGRESS_CHANNEL_ID = "app-download-progress";
    private static final String READY_CHANNEL_ID = "app-download-install";
    private static final int NOTICE_ID = 41023;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private long downloadId = -1;
    private String relative = "";
    private boolean publicDownloads = true;
    private boolean watching = false;

    static void start(Context context, long id, String place, String relativePath, boolean publicFolder) {
        Intent intent = new Intent(context, AppDownloadService.class);
        intent.putExtra("id", id);
        intent.putExtra("location", place);
        intent.putExtra("relative", relativePath);
        intent.putExtra("public", publicFolder);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();
        Notification starting = progressNotice(0, 0);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTICE_ID, starting, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTICE_ID, starting);
        }
        if (intent != null) {
            downloadId = intent.getLongExtra("id", downloadId);
            String path = intent.getStringExtra("relative");
            if (path != null) relative = path;
            publicDownloads = intent.getBooleanExtra("public", publicDownloads);
        }
        if (downloadId < 0) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!watching) {
            watching = true;
            handler.post(this::tick);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private void tick() {
        DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            finishWithFailure("No se pudo seguir la descarga.");
            return;
        }
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
        try (Cursor cursor = manager.query(query)) {
            if (cursor == null || !cursor.moveToFirst()) {
                finishWithFailure("La descarga ya no está en el sistema.");
                return;
            }
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long bytes = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (status == DownloadManager.STATUS_SUCCESSFUL) {
                finishReady();
                return;
            }
            if (status == DownloadManager.STATUS_FAILED) {
                finishWithFailure("No pudimos descargar la app. Revisa la conexión e inténtalo de nuevo.");
                return;
            }
            notifyManager().notify(NOTICE_ID, progressNotice(bytes, total));
            handler.postDelayed(this::tick, 700);
        } catch (Exception error) {
            finishWithFailure("No se pudo seguir la descarga.");
        }
    }

    private void finishReady() {
        if (appInForeground()) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return;
        }
        File file = expectedFile();
        if (file == null || !file.isFile()) file = ApkInstalls.fileFromDownload(this, downloadId);
        Notification notice = installNotice(file);
        notifyManager().notify(NOTICE_ID, notice);
        stopForeground(STOP_FOREGROUND_DETACH);
        stopSelf();
    }

    private boolean appInForeground() {
        ActivityManager manager = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (manager == null) return false;
        List<ActivityManager.RunningAppProcessInfo> processes = manager.getRunningAppProcesses();
        if (processes == null) return false;
        String name = getPackageName();
        for (ActivityManager.RunningAppProcessInfo process : processes) {
            if (!name.equals(process.processName)) continue;
            return process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
                || process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE;
        }
        return false;
    }

    private void finishWithFailure(String message) {
        if (appInForeground()) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return;
        }
        Notification notice = new NotificationCompat.Builder(this, READY_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("No se pudo descargar la app")
            .setContentText(message)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setAutoCancel(true)
            .build();
        notifyManager().notify(NOTICE_ID, notice);
        stopForeground(STOP_FOREGROUND_DETACH);
        stopSelf();
    }

    private File expectedFile() {
        if (relative == null || relative.isEmpty()) return null;
        File root = publicDownloads
            ? android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS)
            : getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
        if (root == null) return null;
        return new File(root, relative);
    }

    private Notification progressNotice(long bytes, long total) {
        int percent = total > 0 ? (int) Math.min(99, (bytes * 100) / total) : 0;
        boolean known = total > 0;
        String detail = known
            ? percent + "% · la descarga sigue en segundo plano"
            : "La descarga sigue en segundo plano";
        return new NotificationCompat.Builder(this, PROGRESS_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Descargando Pa' La Jaba")
            .setContentText(detail)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setProgress(100, known ? percent : 0, !known)
            .build();
    }

    private Notification installNotice(File file) {
        Intent open = new Intent(this, InstallRelayActivity.class);
        open.putExtra(ApkInstalls.EXTRA_ID, downloadId);
        if (file != null) open.putExtra(ApkInstalls.EXTRA_PATH, file.getAbsolutePath());
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
            this,
            (int) (downloadId & 0x7fffffff),
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        String text = "Toca para instalar.";
        return new NotificationCompat.Builder(this, READY_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Pa' La Jaba lista para instalar")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setOngoing(false)
            .build();
    }

    private NotificationManager notifyManager() {
        return (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel progress = new NotificationChannel(
            PROGRESS_CHANNEL_ID,
            "Descarga de la app",
            NotificationManager.IMPORTANCE_MIN
        );
        progress.setDescription("Avance de la descarga mientras la app está abierta");
        progress.setShowBadge(false);
        notifyManager().createNotificationChannel(progress);
        NotificationChannel ready = new NotificationChannel(
            READY_CHANNEL_ID,
            "App lista para instalar",
            NotificationManager.IMPORTANCE_HIGH
        );
        ready.setDescription("Aviso para instalar la app si la descarga termina fuera de la app");
        notifyManager().createNotificationChannel(ready);
    }
}
