package com.palajaba.appinstaller;

import android.app.DownloadManager;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "AppInstaller")
public class AppInstallerPlugin extends Plugin {
    private static final String APK_TYPE = "application/vnd.android.package-archive";

    @PluginMethod
    public void openApk(PluginCall call) {
        File source = resolveApk(call.getString("path"));
        if (source == null) {
            call.reject("No se encontró el archivo descargado.");
            return;
        }
        String location = readablePlace(source);
        new Thread(() -> {
            if (needsInstallPermission()) {
                openUnknownSourcesSettings();
                resolveInstall(call, false, true, location);
                return;
            }
            boolean opened = ApkInstalls.installFile(getContext(), source);
            resolveInstall(call, opened, false, location);
        }).start();
    }

    @PluginMethod
    public void enqueue(PluginCall call) {
        String url = call.getString("url");
        String filename = call.getString("filename");
        if (url == null || url.isEmpty() || filename == null || filename.isEmpty()) {
            call.reject("Falta el archivo para descargar.");
            return;
        }
        DownloadManager manager = downloadManager();
        if (manager == null) {
            call.reject("El sistema no permite descargas en segundo plano.");
            return;
        }
        String safeName = filename.replaceAll("[\\\\/]+", "_").replace("..", "_");
        String relative = "PaLaJaba/" + safeName;
        String version = call.getString("version", "");
        JSObject headers = call.getObject("headers");
        try {
            long id = manager.enqueue(downloadRequest(url, safeName, headers, true, relative, version));
            resolveQueued(call, id, "Descargas/PaLaJaba/" + safeName, relative, true);
        } catch (Exception publicError) {
            try {
                long id = manager.enqueue(downloadRequest(url, safeName, headers, false, relative, version));
                resolveQueued(call, id, "Android/data/" + getContext().getPackageName() + "/files/Download/" + relative, relative, false);
            } catch (Exception error) {
                call.reject(error.getMessage() == null ? "No se pudo iniciar la descarga." : error.getMessage());
            }
        }
    }

    private DownloadManager.Request downloadRequest(String url, String safeName, JSObject headers, boolean publicDownloads, String relative, String version) {
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setMimeType(APK_TYPE);
        String label = version == null ? "" : version.trim();
        request.setTitle(label.isEmpty() ? "Pa' La Jaba" : "Pa' La Jaba " + label);
        request.setDescription("Descargando la app");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_HIDDEN);
        request.setVisibleInDownloadsUi(false);
        request.setAllowedOverMetered(true);
        request.setAllowedOverRoaming(true);
        if (publicDownloads) {
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, relative);
        } else {
            request.setDestinationInExternalFilesDir(getContext(), Environment.DIRECTORY_DOWNLOADS, relative);
        }
        if (headers != null) {
            java.util.Iterator<String> keys = headers.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                String value = headers.optString(key, "");
                if (!value.isEmpty()) request.addRequestHeader(key, value);
            }
        }
        return request;
    }

    private void resolveQueued(PluginCall call, long id, String location, String relative, boolean publicDownloads) {
        AppDownloadService.start(getContext(), id, location, relative, publicDownloads);
        JSObject result = new JSObject();
        result.put("id", Long.toString(id));
        result.put("location", location);
        call.resolve(result);
    }

    @PluginMethod
    public void progress(PluginCall call) {
        long id = parseId(call);
        DownloadManager manager = downloadManager();
        if (id < 0 || manager == null) {
            call.reject("No se encontró la descarga.");
            return;
        }
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(id);
        try (Cursor cursor = manager.query(query)) {
            if (cursor == null || !cursor.moveToFirst()) {
                call.reject("La descarga ya no está en el sistema.");
                return;
            }
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
            long bytes = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            JSObject result = new JSObject();
            result.put("status", statusName(status));
            result.put("bytes", bytes);
            result.put("total", total);
            result.put("message", status == DownloadManager.STATUS_FAILED ? failureMessage(reason) : "");
            call.resolve(result);
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? "No se pudo leer la descarga." : error.getMessage());
        }
    }

    @PluginMethod
    public void openDownload(PluginCall call) {
        long id = parseId(call);
        DownloadManager manager = downloadManager();
        if (id < 0 || manager == null) {
            call.reject("No se encontró el archivo descargado.");
            return;
        }
        new Thread(() -> {
            if (needsInstallPermission()) {
                openUnknownSourcesSettings();
                resolveInstall(call, false, true, "");
                return;
            }
            boolean opened = ApkInstalls.launchDownload(getContext(), id);
            resolveInstall(call, opened, false, "");
        }).start();
    }

    private void resolveInstall(PluginCall call, boolean opened, boolean needsPermission, String location) {
        JSObject result = new JSObject();
        result.put("opened", opened);
        result.put("needsPermission", needsPermission);
        result.put("location", location);
        result.put("message", opened ? "" : ApkInstalls.consumeRejection());
        call.resolve(result);
    }

    @PluginMethod
    public void findLocalApk(PluginCall call) {
        String version = normalizeVersion(call.getString("version", ""));
        JSObject result = new JSObject();
        result.put("found", false);
        if (version.isEmpty()) {
            call.resolve(result);
            return;
        }
        File match = firstMatchingApk(version);
        if (match != null) {
            result.put("found", true);
            result.put("path", match.getAbsolutePath());
            result.put("location", readablePlace(match));
            call.resolve(result);
            return;
        }
        fillFromDownloadManager(version, result);
        call.resolve(result);
    }

    private File firstMatchingApk(String version) {
        File[] roots = new File[] {
            new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "PaLaJaba"),
            downloadsFolder(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)),
            downloadsFolder(getContext().getExternalFilesDir(null)),
        };
        for (File root : roots) {
            try {
                File match = matchInDirectory(root, version);
                if (match != null) return match;
            } catch (Exception ignored) {
                /* una carpeta inaccesible no impide buscar en las demás */
            }
        }
        return null;
    }

    private File downloadsFolder(File parent) {
        if (parent == null) return null;
        return new File(parent, "PaLaJaba");
    }

    private File matchInDirectory(File dir, String version) {
        if (dir == null || !dir.isDirectory()) return null;
        File[] files = dir.listFiles();
        if (files == null) return null;
        for (File file : files) {
            String name = file.getName().toLowerCase(java.util.Locale.ROOT);
            if (!name.endsWith(".apk")) continue;
            if (version.equals(archiveVersion(file))) return file;
        }
        return null;
    }

    private void fillFromDownloadManager(String version, JSObject result) {
        DownloadManager manager = downloadManager();
        if (manager == null) return;
        DownloadManager.Query query = new DownloadManager.Query().setFilterByStatus(DownloadManager.STATUS_SUCCESSFUL);
        try (Cursor cursor = manager.query(query)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndex(DownloadManager.COLUMN_ID);
            int titleCol = cursor.getColumnIndex(DownloadManager.COLUMN_TITLE);
            int uriCol = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
            int nameCol = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_FILENAME);
            while (cursor.moveToNext()) {
                String id = idCol >= 0 ? Long.toString(cursor.getLong(idCol)) : "";
                String path = nameCol >= 0 ? cursor.getString(nameCol) : "";
                if (path == null || path.isEmpty()) path = filePathFromUri(uriCol >= 0 ? cursor.getString(uriCol) : "");
                if (path != null && !path.isEmpty()) {
                    File file = new File(path);
                    if (version.equals(archiveVersion(file))) {
                        result.put("found", true);
                        result.put("path", file.getAbsolutePath());
                        result.put("id", id);
                        result.put("location", readablePlace(file));
                        return;
                    }
                    continue;
                }
                String title = titleCol >= 0 ? cursor.getString(titleCol) : "";
                if (titleMatches(title, version)) {
                    result.put("found", true);
                    result.put("id", id);
                    result.put("location", "Descargas/PaLaJaba");
                    return;
                }
            }
        } catch (Exception ignored) {
            /* sin coincidencia se descarga la versión del servidor */
        }
    }

    private String filePathFromUri(String value) {
        if (value == null || !value.startsWith("file:")) return "";
        String path = Uri.parse(value).getPath();
        return path == null ? "" : path;
    }

    private boolean titleMatches(String title, String version) {
        String prefix = "Pa' La Jaba ";
        if (title == null || !title.startsWith(prefix)) return false;
        return version.equals(normalizeVersion(title.substring(prefix.length())));
    }

    private String archiveVersion(File file) {
        if (file == null || !file.isFile() || file.length() <= 0) return "";
        try {
            PackageManager manager = getContext().getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? manager.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.PackageInfoFlags.of(0))
                : manager.getPackageArchiveInfo(file.getAbsolutePath(), 0);
            if (info == null) return "";
            return normalizeVersion(info.versionName);
        } catch (Exception error) {
            return "";
        }
    }

    private String normalizeVersion(String value) {
        if (value == null) return "";
        String normalized = value.trim().replaceAll("\\s+", "").toLowerCase(java.util.Locale.ROOT);
        if (normalized.startsWith("v")) normalized = normalized.substring(1);
        return normalized;
    }

    private String readablePlace(File file) {
        String path = file.getAbsolutePath().replace('\\', '/');
        int download = path.toLowerCase(java.util.Locale.ROOT).indexOf("/download/");
        if (download >= 0) return "Descargas/" + path.substring(download + "/download/".length());
        int marker = path.indexOf("/Android/data/");
        if (marker >= 0) return path.substring(marker + 1);
        return path;
    }

    private File resolveApk(String path) {
        if (path == null) return null;
        String value = path.trim();
        if (value.isEmpty()) return null;
        if (value.startsWith("file:")) {
            String decoded = Uri.parse(value).getPath();
            if (decoded != null && !decoded.isEmpty()) value = decoded;
        }
        File file = new File(value);
        return file.isFile() ? file : null;
    }

    private Published publishToDownloads(File source) throws Exception {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            throw new IllegalStateException("MediaStore Downloads requiere Android 10.");
        }
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        String relative = Environment.DIRECTORY_DOWNLOADS + "/PaLaJaba/";
        deleteExisting(resolver, collection, source.getName(), relative);

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, source.getName());
        values.put(MediaStore.MediaColumns.MIME_TYPE, APK_TYPE);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri item = resolver.insert(collection, values);
        if (item == null) throw new IllegalStateException("No se pudo crear el archivo en Descargas.");

        try (InputStream input = new FileInputStream(source); OutputStream output = resolver.openOutputStream(item)) {
            if (output == null) throw new IllegalStateException("No se pudo escribir el archivo.");
            byte[] buffer = new byte[65536];
            int read;
            while ((read = input.read(buffer)) > 0) {
                output.write(buffer, 0, read);
            }
        } catch (Exception error) {
            resolver.delete(item, null, null);
            throw error;
        }

        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(item, values, null, null);
        return new Published(item, "Descargas/PaLaJaba/" + source.getName());
    }

    private void deleteExisting(ContentResolver resolver, Uri collection, String name, String relative) {
        String[] projection = new String[] { MediaStore.MediaColumns._ID };
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
        try (Cursor cursor = resolver.query(collection, projection, selection, new String[] { name, relative }, null)) {
            while (cursor != null && cursor.moveToNext()) {
                Uri item = ContentUris.withAppendedId(collection, cursor.getLong(0));
                resolver.delete(item, null, null);
            }
        } catch (Exception ignored) {
            /* un archivo anterior no impide guardar el nuevo */
        }
    }

    private DownloadManager downloadManager() {
        return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
    }

    private long parseId(PluginCall call) {
        String raw = call.getString("id");
        if (raw != null && !raw.isEmpty()) {
            try {
                return Long.parseLong(raw);
            } catch (NumberFormatException error) {
                return -1;
            }
        }
        Double number = call.getDouble("id");
        return number == null ? -1 : number.longValue();
    }

    private String statusName(int status) {
        if (status == DownloadManager.STATUS_RUNNING) return "running";
        if (status == DownloadManager.STATUS_PAUSED) return "paused";
        if (status == DownloadManager.STATUS_SUCCESSFUL) return "successful";
        if (status == DownloadManager.STATUS_FAILED) return "failed";
        return "pending";
    }

    private String failureMessage(int reason) {
        if (reason == DownloadManager.ERROR_INSUFFICIENT_SPACE) return "No hay espacio para guardar la app.";
        if (reason == DownloadManager.ERROR_DEVICE_NOT_FOUND) return "No se pudo guardar el archivo en Descargas.";
        return "No pudimos descargar la app. Revisa la conexión e inténtalo de nuevo.";
    }

    private boolean needsInstallPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        return !getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void openUnknownSourcesSettings() {
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private static final class Published {
        final Uri uri;
        final String location;

        Published(Uri uri, String location) {
            this.uri = uri;
            this.location = location;
        }
    }
}
