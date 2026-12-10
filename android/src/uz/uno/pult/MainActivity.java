package uz.uno.pult;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.HashMap;
import java.util.Map;

/** UNO pulti — zaldagi ekranni boshqarish ilovasi (pult sahifasini to'liq ekranda ochadi). */
public class MainActivity extends Activity {
    static final String HOST = "shrimp-veneering-luxury.ngrok-free.dev";
    static final String START = "https://" + HOST + "/control";
    static final int REQ_FILE = 1, REQ_PERM = 2;

    WebView web;
    ValueCallback<Uri[]> fileCb;
    PermissionRequest pendingPerm;

    static Map<String, String> skip() {
        Map<String, String> h = new HashMap<>();
        h.put("ngrok-skip-browser-warning", "1");
        return h;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#0b0906"));
        w.setNavigationBarColor(Color.parseColor("#0b0906"));
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0906"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        // ngrok bepul tarifining "Visit Site" ogohlantirishi brauzer bo'lmagan User-Agent uchun chiqmaydi
        String ua = s.getUserAgentString();
        s.setUserAgentString(ua.replaceFirst("^Mozilla/[0-9.]+", "UNOPult/1.0"));

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String h = u.getHost() == null ? "" : u.getHost();
                String sc = u.getScheme() == null ? "" : u.getScheme();
                if ((sc.equals("https") || sc.equals("http")) && (h.equals(HOST) || h.endsWith(".trycloudflare.com"))) {
                    if (r.isForMainFrame()) { v.loadUrl(u.toString(), skip()); return true; }
                    return false;
                }
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* ochadigan ilova yo'q */ }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                    + "<body style='margin:0;background:#0b0906;color:#f4ecdb;font:18px sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;box-sizing:border-box'>"
                    + "<div><div style='font:600 34px serif;color:#f7e6b4;margin-bottom:14px'>UNO pulti</div>"
                    + "<p>Zaldagi kompyuter bilan aloqa yo‘q.</p><p style='color:#9d917a;font-size:15px'>Kompyuter yoqiq va UNO Monitor ishlab turganini, telefonda internet borligini tekshiring.</p>"
                    + "<a href='" + START + "' style='display:inline-block;margin-top:18px;padding:16px 28px;border-radius:16px;background:#e2c98a;color:#1b140a;font-weight:700;text-decoration:none'>Qayta urinish</a></div></body></html>";
                v.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                CookieManager.getInstance().flush();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = p.getAcceptTypes();
                String t = "*/*";
                if (types != null && types.length > 0 && types[0] != null && !types[0].isEmpty()) {
                    String a = android.text.TextUtils.join(",", types);
                    if (a.contains("audio")) t = "audio/*";
                    else if (a.contains("image") && a.contains("video")) { t = "*/*"; i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"}); }
                    else if (a.contains("image")) t = "image/*";
                    else if (a.contains("video")) t = "video/*";
                }
                i.setType(t);
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "Fayl tanlang"), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest r) {
                // Jonli efir uchun kamera va mikrofon
                if (needsAndroidPerm()) {
                    pendingPerm = r;
                    requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, REQ_PERM);
                } else {
                    r.grant(r.getResources());
                }
            }
        });

        if (b != null) web.restoreState(b);
        else web.loadUrl(START, skip());
    }

    boolean needsAndroidPerm() {
        return checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code != REQ_PERM || pendingPerm == null) return;
        boolean cam = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        java.util.List<String> ok = new java.util.ArrayList<>();
        for (String r : pendingPerm.getResources()) {
            if (r.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && cam) ok.add(r);
            else if (r.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && mic) ok.add(r);
        }
        if (ok.isEmpty()) pendingPerm.deny(); else pendingPerm.grant(ok.toArray(new String[0]));
        pendingPerm = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != REQ_FILE || fileCb == null) { super.onActivityResult(code, result, data); return; }
        Uri[] out = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                out = new Uri[n];
                for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                out = new Uri[]{data.getData()};
            }
        }
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
