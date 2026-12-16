package com.adventure.game;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

/**
 * In-game updater, exposed to the page as window.AdventureAndroid. Only two methods:
 * getVersion() and startUpdate(url, sha256). The APK is downloaded from GitHub only (every redirect hop
 * is checked), its SHA-256 must match the digest from GitHub's release JSON, then it is handed to the
 * framework PackageInstaller (no FileProvider/androidx needed). Progress goes to window.__advUpdate(...).
 */
final class UpdateBridge {
    private static final String PREFIX = "https://github.com/samuelxhixho/ad-venture/releases/download/";
    private static final String NAME = "AD-VENTURE.apk";
    private static final Pattern TAG = Pattern.compile("[A-Za-z0-9._-]{1,40}");
    private static final Pattern SHA = Pattern.compile("[0-9a-f]{64}");
    private static final List<String> HOSTS = Arrays.asList(
            "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com");
    private static final long MAX_BYTES = 100L * 1024 * 1024;
    private static final String ACTION = "com.adventure.game.UPDATE_STATUS";

    private final Activity activity;
    private final WebView web;
    private volatile boolean busy;
    private BroadcastReceiver receiver;
    // only the PendingIntent we hand to PackageInstaller carries this, so another app can't fake a status
    private final String token = java.util.UUID.randomUUID().toString();

    UpdateBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface
    public String getVersion() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Starts the download (or reuses an already verified one) and then the install. false = refused. */
    @JavascriptInterface
    public boolean startUpdate(String url, String sha256) {
        if (!allowedDownload(url) || sha256 == null || !SHA.matcher(sha256).matches() || busy) return false;
        busy = true;
        new Thread(() -> {
            try {
                File dir = new File(activity.getCacheDir(), "update");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("No room for the update");
                File apk = new File(dir, NAME);
                if (!sha256.equals(hash(apk))) {
                    download(url, new File(dir, NAME + ".part"), apk, sha256);
                }
                report("verifying", 0, null);
                if (!sha256.equals(hash(apk))) throw new Exception("Update failed verification");
                if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
                    // "Install unknown apps" for this game: the player allows it, comes back and taps again
                    Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName()));
                    activity.runOnUiThread(() -> {
                        try { activity.startActivity(i); } catch (Exception ignored) { }
                    });
                    report("permission", 0, null);
                    return;
                }
                report("installing", 0, null);
                install(apk);
            } catch (Exception e) {
                String m = e.getMessage();
                report("error", 0, m == null || m.isEmpty() ? "Update failed" : m);
            } finally {
                busy = false;
            }
        }).start();
        return true;
    }

    static boolean allowedDownload(String url) {
        if (url == null || !url.startsWith(PREFIX) || !url.endsWith("/" + NAME)) return false;
        String tag = url.substring(PREFIX.length(), url.length() - NAME.length() - 1);
        return TAG.matcher(tag).matches() && !tag.contains("..") && allowedHop(url);
    }

    static boolean allowedHop(String url) {
        try {
            URL u = new URL(url);
            return "https".equals(u.getProtocol()) && u.getUserInfo() == null
                    && (u.getPort() == -1 || u.getPort() == 443)
                    && HOSTS.contains(u.getHost().toLowerCase(java.util.Locale.ROOT));
        } catch (Exception e) {
            return false;
        }
    }

    private void download(String url, File part, File apk, String sha256) throws Exception {
        HttpURLConnection c = null;
        for (int hop = 0; ; hop++) {
            if (hop > 5) throw new Exception("Too many redirects");
            if (!allowedHop(url)) throw new Exception("Download host not allowed");
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false); // every hop is checked above
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "AD-VENTURE-updater");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String next = c.getHeaderField("Location");
                c.disconnect();
                if (next == null) throw new Exception("Download failed");
                url = new URL(new URL(url), next).toString();
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("Download failed (" + code + ")"); }
            break;
        }
        long total = c.getContentLength();
        if (total > MAX_BYTES) { c.disconnect(); throw new Exception("Download is too big"); }
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        long got = 0;
        int last = -1;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                got += n;
                if (got > MAX_BYTES || (total > 0 && got > total)) throw new Exception("Download is too big");
                md.update(buf, 0, n);
                out.write(buf, 0, n);
                int pct = total > 0 ? (int) (got * 100 / total) : 0;
                if (pct != last) { last = pct; report("downloading", pct, null); }
            }
        } catch (Exception e) {
            part.delete();
            throw e;
        } finally {
            c.disconnect();
        }
        if (!sha256.equals(hex(md.digest()))) { part.delete(); throw new Exception("Download failed verification"); }
        apk.delete();
        if (!part.renameTo(apk)) throw new Exception("Could not save the update");
    }

    private void install(File apk) throws Exception {
        PackageInstaller pi = activity.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setSize(apk.length());
        params.setAppPackageName(activity.getPackageName()); // only an update of this game, never another app
        int id = pi.createSession(params);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite(NAME, 0, apk.length())) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            listen();
            Intent status = new Intent(ACTION).setPackage(activity.getPackageName()).putExtra("token", token);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 /* FLAG_MUTABLE */ : 0);
            s.commit(PendingIntent.getBroadcast(activity, id, status, flags).getIntentSender());
        } catch (Exception e) {
            try { pi.abandonSession(id); } catch (Exception ignored) { }
            throw new Exception("Could not open the installer");
        }
    }

    /** The system answers the session commit here: ask the player to confirm, or report the result. */
    private synchronized void listen() {
        if (receiver != null) return;
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                if (!token.equals(intent.getStringExtra("token"))) return;
                int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirm != null) {
                        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        try { activity.startActivity(confirm); return; } catch (Exception ignored) { }
                    }
                    report("error", 0, "Could not open the installer");
                } else if (st != PackageInstaller.STATUS_SUCCESS) {
                    report("error", 0, st == PackageInstaller.STATUS_FAILURE_ABORTED ? "Install cancelled" : "Install failed");
                }
            }
        };
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(receiver, new IntentFilter(ACTION), 4 /* RECEIVER_NOT_EXPORTED */);
        else activity.registerReceiver(receiver, new IntentFilter(ACTION));
    }

    void close() {
        if (receiver != null) {
            try { activity.unregisterReceiver(receiver); } catch (Exception ignored) { }
            receiver = null;
        }
    }

    private void report(String state, int pct, String error) {
        StringBuilder js = new StringBuilder("window.__advUpdate&&window.__advUpdate({state:'").append(state)
                .append("',pct:").append(pct);
        if (error != null) js.append(",error:").append(quote(error));
        js.append("})");
        activity.runOnUiThread(() -> {
            try { web.evaluateJavascript(js.toString(), null); } catch (Exception ignored) { } // activity gone
        });
    }

    private static String quote(String s) {
        StringBuilder b = new StringBuilder("'");
        for (char ch : s.toCharArray()) {
            if (Character.isLetterOrDigit(ch) || " .,()!?-".indexOf(ch) >= 0) b.append(ch);
        }
        return b.append('\'').toString();
    }

    private static String hash(File f) {
        if (!f.isFile()) return "";
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            return hex(md.digest());
        } catch (Exception e) {
            return "";
        }
    }

    private static String hex(byte[] d) {
        StringBuilder b = new StringBuilder();
        for (byte x : d) b.append(String.format("%02x", x & 0xff));
        return b.toString();
    }
}
