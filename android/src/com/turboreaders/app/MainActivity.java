package com.turboreaders.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Iterator;
import org.json.JSONObject;

/**
 * Enveloppe Android de Turbo Readers.
 * Les pages viennent du dossier assets/www, servies à une adresse fixe : le navigateur intégré
 * garde donc les données (localStorage, IndexedDB) d'une version à l'autre.
 * La progression est aussi copiée dans un fichier à part (files/progress.json).
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html";
    static final int PICK_FILE = 1, SAVE_FILE = 2, MIC = 3;

    WebView web;
    FrameLayout root;
    TextToSpeech tts;
    volatile String ttsStatus = "loading";
    final String key = newKey();
    ValueCallback<Uri[]> fileCallback;
    String pendingExport;
    PermissionRequest pendingMic;
    View fullscreen;
    WebChromeClient.CustomViewCallback fullscreenDone;

    static String newKey() {
        byte[] b = new byte[16];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.addJavascriptInterface(new Speech(), "AndroidTTS");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());

        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) { ttsStatus = "missing"; return; }
            int r = tts.setLanguage(Locale.US);
            if (r < 0) r = tts.setLanguage(Locale.UK);
            ttsStatus = r < 0 ? "missing" : "ok";
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { done(id); }
                @Override public void onError(String id) { done(id); }
            });
            js("window.__ttsReady && __ttsReady()");
        });

        pickSource();
        web.loadUrl(HOME);
    }

    /* ---------- Mises à jour depuis GitHub, seulement à la demande du parent. L'adresse ne change pas : les données restent. ---------- */
    volatile boolean useLive;           // true : fichiers téléchargés ; false : fichiers livrés avec l'APK
    volatile JSONObject remote;         // dernière version annoncée en ligne

    File liveDir() { return new File(getFilesDir(), "www"); }
    int myCode() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; } }
    static JSONObject json(InputStream in) { try { return new JSONObject(new String(readAll(in), StandardCharsets.UTF_8)); } catch (Exception e) { return new JSONObject(); } }
    JSONObject bundled() { try { return json(getAssets().open("www/version.json")); } catch (IOException e) { return new JSONObject(); } }
    JSONObject live() { try { return json(new java.io.FileInputStream(new File(liveDir(), "version.json"))); } catch (IOException e) { return new JSONObject(); } }
    JSONObject current() { return useLive ? live() : bundled(); }

    // Les fichiers téléchargés ne servent que s'ils sont plus récents que ceux de l'APK et compatibles avec lui.
    void pickSource() {
        JSONObject l = live();
        useLive = l.optInt("build") > bundled().optInt("build") && l.optInt("minApk") <= myCode();
    }

    // Bouton « Vérifier » : lit seulement la version annoncée en ligne.
    void checkUpdate() {
        JSONObject o = new JSONObject();
        try {
            String base = bundled().optString("updateUrl");
            if (base.isEmpty()) throw new IOException("pas d'adresse");
            JSONObject r = json(open(base + "version.json?t=" + System.currentTimeMillis()));
            remote = r;
            o.put("ok", true).put("latestVersion", r.optString("version")).put("latestBuild", r.optInt("build"))
             .put("newer", r.optInt("build") > current().optInt("build"))
             .put("apkNeeded", r.optInt("minApk") > myCode()).put("apkUrl", r.optString("apkUrl"));
        } catch (Exception e) { try { o.put("ok", false); } catch (Exception ignored) {} }
        js("window.__updateChecked && __updateChecked(" + o + ")");
    }

    // Bouton « Mettre à jour » : télécharge, vérifie chaque fichier, puis remplace la version d'un coup.
    void installUpdate() {
        boolean ok = false;
        try {
            JSONObject r = remote;
            String base = bundled().optString("updateUrl");
            if (r == null || r.optInt("minApk") > myCode()) throw new IOException("incompatible");
            File fresh = new File(getFilesDir(), "www-new");
            deleteAll(fresh); fresh.mkdirs();
            JSONObject files = r.getJSONObject("files");
            for (Iterator<String> it = files.keys(); it.hasNext(); ) {
                String name = it.next();
                if (!name.matches("[A-Za-z0-9._-]+")) throw new IOException("nom refusé");
                byte[] data = readAll(open(base + name + "?b=" + r.optInt("build")));
                if (!sha256(data).equals(files.getString(name))) throw new IOException("fichier abîmé : " + name);
                try (FileOutputStream out = new FileOutputStream(new File(fresh, name))) { out.write(data); }
            }
            try (FileOutputStream out = new FileOutputStream(new File(fresh, "version.json"))) { out.write(r.toString().getBytes(StandardCharsets.UTF_8)); }
            File old = new File(getFilesDir(), "www-old");
            deleteAll(old);
            liveDir().renameTo(old);
            if (!fresh.renameTo(liveDir())) { old.renameTo(liveDir()); throw new IOException("remplacement impossible"); }
            deleteAll(old);
            ok = true;
        } catch (Exception ignored) {
            // Pas d'Internet ou téléchargement incomplet : on garde la version actuelle, intacte.
        }
        js("window.__updateInstalled && __updateInstalled(" + ok + ")");
    }

    static InputStream open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(20000); c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
        return c.getInputStream();
    }

    static String sha256(byte[] data) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) s.append(String.format("%02x", b));
        return s.toString();
    }

    static void deleteAll(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteAll(k);
        f.delete();
    }

    void js(String code) { web.post(() -> web.evaluateJavascript(code, null)); }
    void done(String id) { js("window.__ttsDone && __ttsDone(" + id.replaceAll("[^0-9]", "") + ")"); }
    void toast(String text) { runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show()); }

    /* ---------- Fichiers de l'application ---------- */
    class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "index.html" : u.getPath().substring(1);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            try {
                if (path.contains("..")) throw new IOException();
                InputStream in = useLive ? new java.io.FileInputStream(new File(liveDir(), path)) : getAssets().open("www/" + path);
                if (path.equals("index.html")) {
                    // La clé n'est visible que de la page principale, pas des vidéos intégrées.
                    String html = new String(readAll(in), StandardCharsets.UTF_8)
                        .replace("<script src=\"content.js\">", "<script>window.BRIDGE_KEY='" + key + "';</script>\n<script src=\"content.js\">");
                    in = new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));
                }
                return new WebResourceResponse(mime(path), "utf-8", 200, "OK", headers, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
            }
        }

        // Les liens vers d'autres sites s'ouvrent dans le navigateur de la tablette.
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame() || HOST.equals(request.getUrl().getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (ActivityNotFoundException ignored) {}
            return true;
        }
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        in.close();
        return out.toByteArray();
    }

    /* ---------- Micro, choix de fichier, vidéo plein écran ---------- */
    class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean audio = false;
            for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
            if (!audio || !HOST.equals(request.getOrigin().getHost())) { request.deny(); return; }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                pendingMic = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try { startActivityForResult(i, PICK_FILE); } catch (ActivityNotFoundException e) { fileCallback = null; return false; }
            return true;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            fullscreen = view; fullscreenDone = callback;
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.GONE);
        }

        @Override
        public void onHideCustomView() {
            if (fullscreen == null) return;
            root.removeView(fullscreen); fullscreen = null;
            web.setVisibility(View.VISIBLE);
            if (fullscreenDone != null) fullscreenDone.onCustomViewHidden();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != MIC || pendingMic == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else pendingMic.deny();
        pendingMic = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            fileCallback = null;
        } else if (code == SAVE_FILE && pendingExport != null) {
            if (uri != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                    toast("Copie enregistrée ✅");
                } catch (Exception e) { toast("La copie n'a pas pu être enregistrée."); }
            }
            pendingExport = null;
        }
    }

    /* ---------- Pont avec la page : données, copie, agenda ---------- */
    class Bridge {
        File file() { return new File(getFilesDir(), "progress.json"); }

        @JavascriptInterface
        public void saveState(String k, String json) {
            if (!key.equals(k) || json == null || json.length() > 2_000_000) return;
            synchronized (this) {
                try {
                    File tmp = new File(getFilesDir(), "progress.tmp");
                    try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(json.getBytes(StandardCharsets.UTF_8)); out.getFD().sync(); }
                    File cur = file();
                    if (cur.exists()) cur.renameTo(new File(getFilesDir(), "progress-previous.json"));
                    tmp.renameTo(cur);
                } catch (IOException ignored) {}
            }
        }

        @JavascriptInterface
        public String loadState(String k) {
            if (!key.equals(k)) return "";
            synchronized (this) {
                for (String name : new String[]{"progress.json", "progress-previous.json"}) {
                    try { return new String(readAll(new java.io.FileInputStream(new File(getFilesDir(), name))), StandardCharsets.UTF_8); }
                    catch (IOException ignored) {}
                }
            }
            return "";
        }

        @JavascriptInterface
        public void exportFile(String k, String name, String text) {
            if (!key.equals(k)) return;
            runOnUiThread(() -> {
                pendingExport = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE_FILE); } catch (ActivityNotFoundException e) { pendingExport = null; toast("Aucune application ne peut enregistrer le fichier."); }
            });
        }

        // Recharge la page avec la nouvelle version (appelé depuis l'accueil, progression déjà enregistrée).
        @JavascriptInterface
        public void reload(String k) {
            if (!key.equals(k)) return;
            runOnUiThread(() -> { pickSource(); web.reload(); });
        }

        @JavascriptInterface
        public String currentVersion(String k) {
            JSONObject c = current();
            return c.optString("version") + " (n° " + c.optInt("build") + ")";
        }

        @JavascriptInterface
        public void checkUpdate(String k) { if (key.equals(k)) new Thread(MainActivity.this::checkUpdate).start(); }

        @JavascriptInterface
        public void installUpdate(String k) { if (key.equals(k)) new Thread(MainActivity.this::installUpdate).start(); }

        @JavascriptInterface
        public void addReminder(String k, int hour, int minute, int days) {
            if (!key.equals(k)) return;
            Calendar c = Calendar.getInstance();
            c.set(Calendar.HOUR_OF_DAY, hour); c.set(Calendar.MINUTE, minute); c.set(Calendar.SECOND, 0);
            if (c.getTimeInMillis() < System.currentTimeMillis()) c.add(Calendar.DAY_OF_MONTH, 1);
            Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, c.getTimeInMillis())
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, c.getTimeInMillis() + 45 * 60 * 1000)
                .putExtra(CalendarContract.Events.TITLE, "🏎️ Turbo Readers : la séance du jour")
                .putExtra(CalendarContract.Events.RRULE, "FREQ=DAILY;COUNT=" + Math.max(1, days))
                .putExtra(CalendarContract.Events.HAS_ALARM, true);
            runOnUiThread(() -> {
                try { startActivity(i); } catch (ActivityNotFoundException e) { toast("Aucun agenda n'est installé sur cette tablette."); }
            });
        }
    }

    /* ---------- Voix anglaise de la tablette ---------- */
    class Speech {
        @JavascriptInterface public String status() { return ttsStatus; }

        @JavascriptInterface
        public String voices() {
            List<String> names = new ArrayList<>();
            try {
                for (Voice v : tts.getVoices()) {
                    if (!"en".equals(v.getLocale().getLanguage())) continue;
                    if (v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    names.add(v.getName());
                }
            } catch (Exception ignored) {}
            Collections.sort(names);
            StringBuilder s = new StringBuilder("[");
            for (String n : names) s.append(s.length() > 1 ? "," : "").append('"').append(n.replace("\"", "")).append('"');
            return s.append(']').toString();
        }

        @JavascriptInterface
        public void speak(String text, double rate, String voice, int id) {
            if (!"ok".equals(ttsStatus)) { done(String.valueOf(id)); return; }
            try {
                if (voice != null && !voice.isEmpty())
                    for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { tts.setVoice(v); break; }
            } catch (Exception ignored) {}
            tts.setSpeechRate((float) rate);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, String.valueOf(id));
        }

        // Aide en français : voix française le temps d'une phrase, puis la voix anglaise choisie est remise.
        @JavascriptInterface
        public boolean hasFrench() {
            try { return "ok".equals(ttsStatus) && tts.isLanguageAvailable(Locale.FRANCE) >= TextToSpeech.LANG_AVAILABLE; } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void speakFr(String text, double rate, int id) {
            if (!hasFrench()) { done(String.valueOf(id)); return; }
            Voice before = null;
            try { before = tts.getVoice(); } catch (Exception ignored) {}
            tts.setLanguage(Locale.FRANCE);
            tts.setSpeechRate((float) rate);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, String.valueOf(id));
            if (before != null) tts.setVoice(before); else tts.setLanguage(Locale.US);
        }

        @JavascriptInterface public void stop() { if (tts != null) tts.stop(); }
    }

    /* ---------- Cycle de vie ---------- */
    @Override
    public void onBackPressed() {
        if (fullscreen != null) { new Chrome().onHideCustomView(); return; }
        // Le bouton retour de la tablette fait comme le bouton ⬅ ou 🏠 de la page.
        web.evaluateJavascript("(function(){var b=document.querySelector('#back,#home');if(b){b.click();return 1}return 0})()",
            v -> { if (!"1".equals(v)) super.onBackPressed(); });
    }

    @Override protected void onPause() { super.onPause(); if (tts != null) tts.stop(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { if (tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }
}
