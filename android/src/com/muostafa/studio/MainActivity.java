package com.muostafa.studio;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.*;
import java.io.*;

public class MainActivity extends Activity {
  private WebView web;
  private ValueCallback<Uri[]> chooser;
  private static final int REQ_FILE = 7;
  private static final String HOST = "appassets.studio";

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    Window w = getWindow();
    w.setStatusBarColor(Color.parseColor("#07070f"));
    w.setNavigationBarColor(Color.parseColor("#07070f"));
    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#07070f"));
    web.setFocusable(true);
    web.setFocusableInTouchMode(true);
    setContentView(web);
    web.requestFocus();
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.addJavascriptInterface(new Bridge(), "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String p = u.getPath(); if (p == null || p.equals("/")) p = "/index.html";
        try {
          InputStream in = getAssets().open("web" + p);
          return new WebResourceResponse(mime(p), "utf-8", in);
        } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
      }
      @Override public void onPageFinished(WebView v, String url) { v.requestFocus(); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) {}
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(Intent.createChooser(i, "اختر ملفات"), REQ_FILE); } catch (Exception e) { chooser = null; return false; }
        return true;
      }
    });
    web.loadUrl("https://" + HOST + "/index.html");
  }

  private String mime(String p) {
    if (p.endsWith(".js")) return "text/javascript";
    if (p.endsWith(".html")) return "text/html";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json";
    if (p.endsWith(".svg")) return "image/svg+xml";
    if (p.endsWith(".png")) return "image/png";
    return "application/octet-stream";
  }

  @Override protected void onActivityResult(int req, int res, Intent d) {
    if (req == REQ_FILE && chooser != null) {
      Uri[] out = null;
      if (res == RESULT_OK && d != null) {
        if (d.getClipData() != null) {
          int n = d.getClipData().getItemCount(); out = new Uri[n];
          for (int i = 0; i < n; i++) out[i] = d.getClipData().getItemAt(i).getUri();
        } else if (d.getData() != null) out = new Uri[]{d.getData()};
      }
      chooser.onReceiveValue(out); chooser = null;
    } else super.onActivityResult(req, res, d);
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("window.__back&&window.__back()", new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); } });
  }

  public class Bridge {
    @JavascriptInterface public String saveFile(String name, String mime, String b64) {
      try {
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues cv = new ContentValues();
          cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
          cv.put(MediaStore.Downloads.MIME_TYPE, mime);
          cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
          Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
          OutputStream o = getContentResolver().openOutputStream(u); o.write(data); o.close();
        } else {
          File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS); dir.mkdirs();
          FileOutputStream o = new FileOutputStream(new File(dir, name)); o.write(data); o.close();
        }
        return "اتحفظ في التنزيلات: " + name;
      } catch (Exception e) { return "فشل الحفظ: " + e.getMessage(); }
    }
  }
}
