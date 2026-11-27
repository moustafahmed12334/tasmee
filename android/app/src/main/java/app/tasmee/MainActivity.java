package app.tasmee;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.webkit.*;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
  static final String HOST = "appassets.local";
  WebView wv; PermissionRequest pending;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor("#0A1F14"));
    getWindow().setNavigationBarColor(Color.parseColor("#0A1F14"));
    wv = new WebView(this); wv.setBackgroundColor(Color.parseColor("#0A1F14"));
    setContentView(wv);
    WebSettings s = wv.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false); s.setSupportMultipleWindows(true);
    s.setJavaScriptCanOpenWindowsAutomatically(true);
    wv.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String p = u.getPath(); if (p == null || p.equals("/")) p = "/index.html";
        try {
          InputStream in = getAssets().open("www" + p);
          Map<String,String> h = new HashMap<>(); h.put("Access-Control-Allow-Origin", "*");
          return new WebResourceResponse(mime(p), null, 200, "OK", h, in);
        } catch (Exception e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
        }
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) {}
        return true;
      }
    });
    wv.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(final PermissionRequest req) {
        runOnUiThread(() -> {
          if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) req.grant(req.getResources());
          else { pending = req; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1); }
        });
      }
      @Override public boolean onCreateWindow(WebView v, boolean d, boolean g, Message m) {
        WebView t = new WebView(MainActivity.this);
        t.setWebViewClient(new WebViewClient() {
          @Override public boolean shouldOverrideUrlLoading(WebView x, WebResourceRequest r) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) {} return true; }
        });
        ((WebView.WebViewTransport) m.obj).setWebView(t); m.sendToTarget(); return true;
      }
    });
    wv.setDownloadListener((url, ua, cd, mt, len) -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) {} });
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 2);
    wv.loadUrl("https://" + HOST + "/index.html" + (getIntent() != null && getIntent().getData() != null && getIntent().getData().getFragment() != null ? "#" + getIntent().getData().getFragment() : ""));
  }

  @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) {
    if (pending != null) { if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) pending.grant(pending.getResources()); else pending.deny(); pending = null; }
  }

  @Override public void onBackPressed() { if (wv.canGoBack()) wv.goBack(); else super.onBackPressed(); }

  static String mime(String p) {
    if (p.endsWith(".html")) return "text/html"; if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
    if (p.endsWith(".css")) return "text/css"; if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
    if (p.endsWith(".wasm")) return "application/wasm"; if (p.endsWith(".svg")) return "image/svg+xml";
    return "application/octet-stream";
  }
}
