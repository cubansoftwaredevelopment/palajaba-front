package com.palajaba.appinstaller;

import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

final class ApkInstalls {
    static final String EXTRA_PATH = "path";
    static final String EXTRA_ID = "id";
    private static String rejection;

    private ApkInstalls() {}

    static String consumeRejection() {
        String value = rejection;
        rejection = null;
        return value == null ? "" : value;
    }

    static boolean needsUnknownSources(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        return !context.getPackageManager().canRequestPackageInstalls();
    }

    static void openUnknownSources(Context context) {
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
        intent.setData(Uri.parse("package:" + context.getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    static boolean launch(Context context, File file) {
        return installFile(context, file);
    }

    static boolean launchDownload(Context context, long id) {
        File file = fileFromDownload(context, id);
        if (file == null) file = copyDownload(context, id);
        return installFile(context, file);
    }

    static boolean installFile(Context context, File file) {
        rejection = null;
        if (needsUnknownSources(context)) {
            openUnknownSources(context);
            return false;
        }
        if (file == null || !file.isFile() || file.length() <= 0) {
            rejection = "No se encontró el archivo descargado.";
            return false;
        }
        PackageInfo incoming = archiveInfo(context, file);
        if (incoming == null || incoming.packageName == null || incoming.packageName.isEmpty()) {
            rejection = "El archivo descargado no es una app válida.";
            return false;
        }
        if (!canReplaceInstalledApp(context, incoming)) {
            rejection = "No se puede actualizar: la descarga está firmada con otra clave.";
            return false;
        }
        boolean downgrade = isOlderThanInstalled(context, incoming);
        return commitSession(context, file, incoming.packageName, downgrade);
    }

    static File fileFromDownload(Context context, long id) {
        if (id < 0) return null;
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return null;
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(id);
        try (Cursor cursor = manager.query(query)) {
            if (cursor == null || !cursor.moveToFirst()) return null;
            int nameCol = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_FILENAME);
            String path = nameCol >= 0 ? cursor.getString(nameCol) : "";
            if (path == null || path.isEmpty()) {
                int uriCol = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                String uri = uriCol >= 0 ? cursor.getString(uriCol) : "";
                if (uri != null && uri.startsWith("file:")) path = Uri.parse(uri).getPath();
            }
            if (path == null || path.isEmpty()) return null;
            File file = new File(path);
            return file.isFile() ? file : null;
        } catch (Exception error) {
            return null;
        }
    }

    private static File copyDownload(Context context, long id) {
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return null;
        Uri uri = manager.getUriForDownloadedFile(id);
        if (uri == null) return null;
        File dest = new File(context.getCacheDir(), "update-" + id + ".apk");
        try (InputStream input = context.getContentResolver().openInputStream(uri);
             OutputStream output = new FileOutputStream(dest)) {
            if (input == null) return null;
            byte[] buffer = new byte[65536];
            int read;
            while ((read = input.read(buffer)) >= 0) {
                if (read > 0) output.write(buffer, 0, read);
            }
            return dest.isFile() && dest.length() > 0 ? dest : null;
        } catch (Exception error) {
            return null;
        }
    }

    private static boolean commitSession(Context context, File file, String packageName, boolean downgrade) {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setSize(file.length());
        params.setAppPackageName(packageName);
        if (downgrade) requestDowngrade(params);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
        }
        PackageInstaller.Session session = null;
        try {
            int sessionId = installer.createSession(params);
            session = installer.openSession(sessionId);
            try (InputStream input = new FileInputStream(file);
                 OutputStream output = session.openWrite("base.apk", 0, file.length())) {
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) >= 0) {
                    if (read > 0) output.write(buffer, 0, read);
                }
                session.fsync(output);
            }
            Intent callback = new Intent(context, InstallResultReceiver.class);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
            PendingIntent pending = PendingIntent.getBroadcast(context, sessionId, callback, flags);
            session.commit(pending.getIntentSender());
            return true;
        } catch (Exception error) {
            if (session != null) {
                try {
                    session.abandon();
                } catch (Exception ignored) {
                    /* la sesión ya no se puede cancelar */
                }
            }
            rejection = "No se pudo abrir el instalador.";
            return false;
        } finally {
            if (session != null) {
                try {
                    session.close();
                } catch (Exception ignored) {
                    /* el sistema sigue con la sesión confirmada */
                }
            }
        }
    }

    private static void requestDowngrade(PackageInstaller.SessionParams params) {
        try {
            params.getClass().getMethod("setRequestDowngrade", boolean.class).invoke(params, true);
            return;
        } catch (Exception ignored) {
            /* el método público solo existe desde Android 14 */
        }
        try {
            java.lang.reflect.Field flags = PackageInstaller.SessionParams.class.getDeclaredField("installFlags");
            flags.setAccessible(true);
            flags.setInt(params, flags.getInt(params) | 0x00000080);
        } catch (Exception ignored) {
            /* sin el flag, Android decide si acepta la versión */
        }
    }

    private static boolean canReplaceInstalledApp(Context context, PackageInfo incoming) {
        PackageInfo installed;
        try {
            installed = installedInfo(context);
        } catch (PackageManager.NameNotFoundException error) {
            return true;
        }
        if (installed.packageName == null || !installed.packageName.equals(incoming.packageName)) return true;
        return sameSigningKey(installed, incoming);
    }

    private static boolean isOlderThanInstalled(Context context, PackageInfo incoming) {
        long next = versionCodeOf(incoming);
        if (next <= 0) return false;
        try {
            long current = versionCodeOf(installedInfo(context));
            return current > 0 && next < current;
        } catch (PackageManager.NameNotFoundException error) {
            return false;
        }
    }

    private static PackageInfo archiveInfo(Context context, File file) {
        PackageInfo signed = readArchive(context, file, signingFlags());
        PackageInfo plain = readArchive(context, file, 0);
        if (signed == null) return plain;
        if (plain != null && versionCodeOf(signed) <= 0 && versionCodeOf(plain) > 0) {
            signed.versionCode = plain.versionCode;
        }
        if ((signed.packageName == null || signed.packageName.isEmpty()) && plain != null) return plain;
        return signed;
    }

    private static PackageInfo readArchive(Context context, File file, int flags) {
        PackageManager manager = context.getPackageManager();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return manager.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.PackageInfoFlags.of(flags));
        }
        return manager.getPackageArchiveInfo(file.getAbsolutePath(), flags);
    }

    private static PackageInfo installedInfo(Context context) throws PackageManager.NameNotFoundException {
        PackageManager manager = context.getPackageManager();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return manager.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(signingFlags()));
        }
        return manager.getPackageInfo(context.getPackageName(), signingFlags());
    }

    private static int signingFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return PackageManager.GET_SIGNING_CERTIFICATES;
        return PackageManager.GET_SIGNATURES;
    }

    private static long versionCodeOf(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return info.getLongVersionCode();
        return info.versionCode;
    }

    private static boolean sameSigningKey(PackageInfo installed, PackageInfo incoming) {
        Signature[] current = signaturesOf(installed);
        Signature[] next = signaturesOf(incoming);
        if (current == null || next == null || current.length == 0 || next.length == 0) return true;
        return current[0].equals(next[0]);
    }

    private static Signature[] signaturesOf(PackageInfo info) {
        if (info == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            Signature[] current = info.signingInfo.getApkContentsSigners();
            if (current != null && current.length > 0) return current;
        }
        return info.signatures;
    }
}
