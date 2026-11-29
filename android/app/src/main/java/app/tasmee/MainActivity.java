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
    {"libs__ort-wasm-simd-threaded.jsep.wasm", "/libs/ort-wasm-simd-threaded.jsep.wasm", 21596019L, "c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39"},
    {"libs__ort-wasm-simd-threaded.wasm", "/libs/ort-wasm-simd-threaded.wasm", 11210254L, "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4"},
    {"models__muaalem.part00", "/models/muaalem.part00", 62914560L, "f73db5512fcfa3cb80078c4c1d100493da3b6d28796d4f19c94f99b2423f4b2c"},
    {"models__muaalem.part01", "/models/muaalem.part01", 59570152L, "ed3ebeba0c196146310910654d90a85811999de19e410a8595a3bf862b10bede"},
    {"models__quran_reference.json.gz", "/models/quran_reference.json.gz", 3531102L, "6a84f92977e7baf0e7dbce9fb6220a9eceeae08632537832e3e3b4de28c6406c"},
    {"models__whisper__added_tokens.json", "/models/whisper/added_tokens.json", 2108L, "5687ef031827f4c9fa3e7cbdd7fd915de0d6c7c6416463a28c63cbe1cf99a07a"},
    {"models__whisper__config.json", "/models/whisper/config.json", 1272L, "a3ef678ba162bc0229ccfc6fc818497bc7b0991ad176ab56908a587974746050"},
    {"models__whisper__generation_config.json", "/models/whisper/generation_config.json", 3807L, "444b3f636d2fff89dd9ecf549e2a085b61f7ff0fa0246d4628bac6a3b8cc9ba4"},
    {"models__whisper__merges.txt", "/models/whisper/merges.txt", 493864L, "78f27f801feb4283ae969d4cadacb28fc051b655647402b1a252c7079ea11c46"},
    {"models__whisper__normalizer.json", "/models/whisper/normalizer.json", 52666L, "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd"},
    {"models__whisper__onnx__decoder_model_merged_quantized.onnx", "/models/whisper/onnx/decoder_model_merged_quantized.onnx", 80248990L, "c84a21d9cfd3dab3d943b748fe114b7cfb1983690112918e05b74590cf2c7026"},
    {"models__whisper__onnx__encoder_model_quantized.onnx", "/models/whisper/onnx/encoder_model_quantized.onnx", 23203859L, "adb17f1036fb4695a5ea51a9d2562c4a5df2a9ee71302275492ad31aa37eb3f5"},
    {"models__whisper__preprocessor_config.json", "/models/whisper/preprocessor_config.json", 339L, "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d"},
    {"models__whisper__special_tokens_map.json", "/models/whisper/special_tokens_map.json", 2178L, "d5edc7d0034441a45180aae8312fea315e467252aa08e302e8b6a4d9bc943360"},
    {"models__whisper__tokenizer.json", "/models/whisper/tokenizer.json", 2203264L, "b75e3a83d1d44c1fc4a7de8e3c56acd2559e33a38c2d39c2c3b0affc1dfa3493"},
    {"models__whisper__tokenizer_config.json", "/models/whisper/tokenizer_config.json", 20493L, "d109d8ab73b08f4e28280015024b4d14afb3e609749d8ecb54b8fa22ff57c450"},
    {"models__whisper__vocab.json", "/models/whisper/vocab.json", 1036558L, "e2aa043ef015641d363d8288e7c241c85e36a5c761fb303598e0710233344387"}
  };

  File packDir; volatile boolean dlRun = false; volatile long lastProg = 0; TextView msg, sub; ProgressBar bar; Button btn, btn2;
  static final int CHUNK = 6 * 1024 * 1024;
  boolean packReady() { for (Object[] f : PACK) { File x = new File(packDir, (String) f[1]); if (!x.exists() || x.length() != (Long) f[2]) return false; } return true; }
  long totalSize() { long t = 0; for (Object[] f : PACK) t += (Long) f[2]; return t; }
  static String mb(long b) { return String.valueOf(b / 1048576) + " MB"; }
  static String sha256(File f) throws Exception {
    java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256"); byte[] b = new byte[1 << 16]; int n;
    try (InputStream in = new FileInputStream(f)) { while ((n = in.read(b)) > 0) md.update(b, 0, n); }
    StringBuilder sb = new StringBuilder(); for (byte x : md.digest()) sb.append(String.format("%02x", x)); return sb.toString();
  }
  void showDownload() {
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(60, 60, 60, 60); l.setBackgroundColor(Color.parseColor("#0A1F14"));
    l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    TextView t = new TextView(this); t.setText("مُسمِّع"); t.setTextColor(Color.parseColor("#E8C45A")); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 34); t.setGravity(Gravity.CENTER); l.addView(t);
    msg = new TextView(this); msg.setTextColor(Color.parseColor("#D8E6DC")); msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17); msg.setGravity(Gravity.CENTER); msg.setPadding(0, 40, 0, 20);
    msg.setText("أول مرة بس: لازم نحمّل نماذج الذكاء الاصطناعي (حوالي " + mb(totalSize()) + ") وبعدها التطبيق يشتغل من غير نت. يفضل واي فاي. لو النت قطع أو قفلت التطبيق، التحميل بيكمّل من حيث وقف.");
    l.addView(msg);
    bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal); bar.setMax(1000); bar.setVisibility(View.INVISIBLE); l.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 24));
    sub = new TextView(this); sub.setTextColor(Color.parseColor("#9DB5A5")); sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14); sub.setGravity(Gravity.CENTER); sub.setPadding(0, 16, 0, 20); l.addView(sub);
    btn = new Button(this); btn.setText("ابدأ التحميل"); btn.setOnClickListener(v -> startDownload()); l.addView(btn);
    btn2 = new Button(this); btn2.setText("امسح اللي اتحمّل وابدأ من الأول"); btn2.setVisibility(View.GONE);
    btn2.setOnClickListener(v -> { if (!dlRun) { delTree(packDir); packDir.mkdirs(); startDownload(); } }); l.addView(btn2);
    setContentView(l);
    File[] ex = packDir.exists() ? packDir.listFiles() : null; if (ex != null && ex.length > 0) { btn.setText("كمّل التحميل من حيث وقف"); btn2.setVisibility(View.VISIBLE); }
  }
  static void delTree(File f) { File[] k = f.listFiles(); if (k != null) for (File x : k) delTree(x); f.delete(); }
  void ui(final String s, final String s2, final int p) { runOnUiThread(() -> { msg.setText(s); sub.setText(s2); bar.setProgress(p); }); }
  void fail(final String why) {
    dlRun = false; runOnUiThread(() -> { getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); msg.setText("التحميل وقف: " + why + "\nاضغط «كمّل التحميل» وهيكمّل من حيث وقف."); btn.setText("كمّل التحميل"); btn.setVisibility(View.VISIBLE); btn2.setVisibility(View.VISIBLE); });
  }
  void startDownload() {
    if (dlRun) return; dlRun = true; btn.setVisibility(View.GONE); btn2.setVisibility(View.GONE); bar.setVisibility(View.VISIBLE);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); lastProg = System.currentTimeMillis();
    new Thread(() -> {
      String cur = "";
      try {
        final long total = totalSize(); long done = 0; int idx = 0; final int nf = PACK.length;
        for (Object[] f : PACK) {
          idx++; cur = (String) f[0]; File x = new File(packDir, (String) f[1]); long size = (Long) f[2]; String want = (String) f[3];
          if (x.exists() && x.length() == size) { done += size; continue; }
          x.getParentFile().mkdirs(); File part = new File(x.getPath() + ".part");
          long have = part.exists() ? part.length() : 0; if (have > size) { part.delete(); have = 0; }
          int fails = 0; int hashFails = 0;
          while (true) {
            while (have < size) {
              long end = Math.min(size, have + CHUNK) - 1; HttpURLConnection c = null; long before = have;
              try {
                c = (HttpURLConnection) new URL(BASE + f[0]).openConnection(); c.setInstanceFollowRedirects(true); c.setConnectTimeout(15000); c.setReadTimeout(15000);
                c.setRequestProperty("Range", "bytes=" + have + "-" + end); c.setRequestProperty("Accept-Encoding", "identity");
                int code = c.getResponseCode();
                if (code != 206 && code != 200) throw new IOException("HTTP " + code);
                boolean full = code == 200; if (full && have > 0) { have = 0; part.delete(); }
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part, have > 0)) {
                  byte[] buf = new byte[65536]; int n; long last = 0; long lim = full ? size : (end - have + 1), got = 0;
                  while (got < lim && (n = in.read(buf, 0, (int) Math.min(buf.length, lim - got))) > 0) {
                    out.write(buf, 0, n); have += n; got += n; lastProg = System.currentTimeMillis();
                    long now = lastProg; if (now - last > 300) { last = now; long d = done + have; ui("جاري التحميل… " + mb(d) + " من " + mb(total), "ملف " + idx + " من " + nf + " · " + ((String) f[0]).replace("models__", "").replace("libs__", "") + " · " + mb(have) + " / " + mb(size), (int) (1000L * d / total)); }
                  }
                }
                if (have > before) fails = 0; else throw new IOException("no data");
              } catch (IOException e) {
                have = part.exists() ? part.length() : 0;
                if (have > before) fails = 0;
                if (++fails > 8) throw new IOException("الشبكة بتقطع (" + e.getMessage() + ")");
                ui("الشبكة ضعيفة، بحاول تاني (" + fails + ")…", ((String) f[0]).replace("models__", "").replace("libs__", "") + " · " + mb(have) + " / " + mb(size), (int) (1000L * (done + have) / total));
                try { Thread.sleep(Math.min(8000, 1000L * fails)); } catch (Exception ig) {}
              } finally { if (c != null) c.disconnect(); }
            }
            ui("بنتأكد من الملف…", ((String) f[0]), (int) (1000L * (done + size) / total));
            String got = sha256(part);
            if (got.equals(want)) break;
            part.delete(); have = 0; if (++hashFails > 2) throw new IOException("الملف اتحمّل بس مش سليم: " + f[0]);
          }
          if (!part.renameTo(x)) throw new IOException("مش قادر يحفظ الملف (المساحة؟)");
          done += size;
        }
        if (!packReady()) throw new IOException("ملفات ناقصة");
        runOnUiThread(() -> { dlRun = false; getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); startApp(); });
      } catch (Throwable e) {
        String m = String.valueOf(e.getMessage()); if (e instanceof java.io.IOException && m.contains("ENOSPC")) m = "مفيش مساحة كفاية على الموبايل";
        fail(m + (cur.isEmpty() ? "" : " [" + cur + "]"));
      }
    }).start();
    final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
    h.postDelayed(new Runnable() { public void run() { if (!dlRun) return; if (System.currentTimeMillis() - lastProg > 20000 && sub != null) sub.setText("لسه مستني النت… لو فضل كده شوية جرّب تغيّر واي فاي/داتا. التحميل لسه بيحاول."); h.postDelayed(this, 5000); } }, 5000);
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
    wv.addJavascriptInterface(new Object() { @android.webkit.JavascriptInterface public void redownload() { runOnUiThread(() -> { delTree(packDir); recreate(); }); } }, "TasmeeNative");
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

  @Override public void onBackPressed() { if (wv != null && wv.canGoBack()) wv.goBack(); else super.onBackPressed(); }

  static String mime(String p) {
    if (p.endsWith(".html")) return "text/html"; if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
    if (p.endsWith(".css")) return "text/css"; if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
    if (p.endsWith(".wasm")) return "application/wasm"; if (p.endsWith(".svg")) return "image/svg+xml";
    return "application/octet-stream";
  }
}
