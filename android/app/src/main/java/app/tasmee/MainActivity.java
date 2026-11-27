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
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import android.view.*;
import android.widget.*;
import android.util.TypedValue;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
  static final String HOST = "appassets.local";
  static final String BASE = "https://github.com/moustafahmed12334/tasmee/releases/download/models-v1/";
  static final Object[][] PACK = {
    {"libs__ort-wasm-simd-threaded.jsep.wasm", "/libs/ort-wasm-simd-threaded.jsep.wasm", 21596019L},
    {"libs__ort-wasm-simd-threaded.wasm", "/libs/ort-wasm-simd-threaded.wasm", 11210254L},
    {"models__muaalem.part00", "/models/muaalem.part00", 62914560L},
    {"models__muaalem.part01", "/models/muaalem.part01", 59570152L},
    {"models__quran_reference.json.gz", "/models/quran_reference.json.gz", 3531102L},
    {"models__whisper__added_tokens.json", "/models/whisper/added_tokens.json", 2108L},
    {"models__whisper__config.json", "/models/whisper/config.json", 1272L},
    {"models__whisper__generation_config.json", "/models/whisper/generation_config.json", 3807L},
    {"models__whisper__merges.txt", "/models/whisper/merges.txt", 493864L},
    {"models__whisper__normalizer.json", "/models/whisper/normalizer.json", 52666L},
    {"models__whisper__onnx__decoder_model_merged_quantized.onnx", "/models/whisper/onnx/decoder_model_merged_quantized.onnx", 80248990L},
    {"models__whisper__onnx__encoder_model_quantized.onnx", "/models/whisper/onnx/encoder_model_quantized.onnx", 23203859L},
    {"models__whisper__preprocessor_config.json", "/models/whisper/preprocessor_config.json", 339L},
    {"models__whisper__special_tokens_map.json", "/models/whisper/special_tokens_map.json", 2178L},
    {"models__whisper__tokenizer.json", "/models/whisper/tokenizer.json", 2203264L},
    {"models__whisper__tokenizer_config.json", "/models/whisper/tokenizer_config.json", 20493L},
    {"models__whisper__vocab.json", "/models/whisper/vocab.json", 1036558L}
  };
  File packDir; volatile boolean dlRun = false; TextView msg; ProgressBar bar; Button btn;
  boolean packReady() { for (Object[] f : PACK) { File x = new File(packDir, (String) f[1]); if (!x.exists() || x.length() != (Long) f[2]) return false; } return true; }
  long totalSize() { long t = 0; for (Object[] f : PACK) t += (Long) f[2]; return t; }
  static String mb(long b) { return String.valueOf(b / 1048576) + " MB"; }
  void showDownload() {
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(60, 60, 60, 60); l.setBackgroundColor(Color.parseColor("#0A1F14"));
    l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    TextView t = new TextView(this); t.setText("مُسمِّع"); t.setTextColor(Color.parseColor("#E8C45A")); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 34); t.setGravity(Gravity.CENTER); l.addView(t);
    msg = new TextView(this); msg.setTextColor(Color.parseColor("#D8E6DC")); msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17); msg.setGravity(Gravity.CENTER); msg.setPadding(0, 40, 0, 30);
    msg.setText("أول مرة بس: لازم نحمّل نماذج الذكاء الاصطناعي (حوالي " + mb(totalSize()) + ") وبعدها التطبيق يشتغل من غير نت. يفضل واي فاي.");
    l.addView(msg);
    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal); bar.setMax(1000); bar.setVisibility(View.INVISIBLE); l.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 24));
    btn = new Button(this); btn.setText("ابدأ التحميل"); btn.setOnClickListener(v -> startDownload()); l.addView(btn);
    setContentView(l);
  }
  void ui(final String s, final int p) { runOnUiThread(() -> { msg.setText(s); bar.setProgress(p); }); }
  void startDownload() {
    if (dlRun) return; dlRun = true; btn.setVisibility(View.GONE); bar.setVisibility(View.VISIBLE);
    new Thread(() -> {
      try {
        long total = totalSize(), done = 0; for (Object[] f : PACK) { File x = new File(packDir, (String) f[1]); if (x.exists() && x.length() == (Long) f[2]) done += (Long) f[2]; }
        for (Object[] f : PACK) {
          File x = new File(packDir, (String) f[1]); long size = (Long) f[2]; if (x.exists() && x.length() == size) continue;
          x.getParentFile().mkdirs(); File part = new File(x.getPath() + ".part"); long have = part.exists() ? part.length() : 0; if (have > size) { part.delete(); have = 0; }
          int tries = 0;
          while (have < size) {
            HttpURLConnection c = null;
            try {
              c = (HttpURLConnection) new URL(BASE + f[0]).openConnection(); c.setInstanceFollowRedirects(true); c.setConnectTimeout(20000); c.setReadTimeout(30000);
              if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
              int code = c.getResponseCode(); if (code != 200 && code != 206) throw new IOException("HTTP " + code);
              if (code == 200 && have > 0) { have = 0; part.delete(); }
              try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part, have > 0)) {
                byte[] buf = new byte[65536]; int n; long last = 0;
                while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); have += n; long now = System.currentTimeMillis(); if (now - last > 300) { last = now; long d = done + have; ui("جاري التحميل… " + mb(d) + " من " + mb(total), (int) (1000L * d / total)); } }
              }
            } catch (IOException e) { if (++tries > 6) throw e; have = part.exists() ? part.length() : 0; try { Thread.sleep(1500); } catch (Exception ig) {} }
            finally { if (c != null) c.disconnect(); }
          }
          if (part.length() != size || !part.renameTo(x)) throw new IOException("size mismatch " + f[0]);
          done += size;
        }
        runOnUiThread(() -> { dlRun = false; startApp(); });
      } catch (Exception e) {
        dlRun = false; runOnUiThread(() -> { msg.setText("التحميل وقف (تأكد من النت). اضغط عشان يكمل من حيث وقف."); btn.setText("كمّل التحميل"); btn.setVisibility(View.VISIBLE); });
      }
    }).start();
  }

  WebView wv; PermissionRequest pending;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor("#0A1F14"));
    getWindow().setNavigationBarColor(Color.parseColor("#0A1F14"));
    packDir = new File(getFilesDir(), "pack1");
    if (packReady()) startApp(); else showDownload();
  }

  void startApp() {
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
          File pf = new File(packDir, p);
          InputStream in = (pf.isFile() && (p.startsWith("/models/") || p.startsWith("/libs/"))) ? new FileInputStream(pf) : getAssets().open("www" + p);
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
