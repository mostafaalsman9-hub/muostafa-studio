package com.muostafa.studio;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.*;

/** Full-screen WebView that shows the local code-server (real VS Code) running inside the app's Linux. */
public class EditorActivity extends Activity {
  private WebView web;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true); s.setAllowFileAccess(false); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(false);
    web.setFocusable(true); web.setFocusableInTouchMode(true);
    web.setWebViewClient(new WebViewClient() { @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { String h = r.getUrl().getHost(); return h == null || !(h.equals("127.0.0.1") || h.equals("localhost")); } });
    web.setWebChromeClient(new WebChromeClient());
    setContentView(web);
    // Log in with the per-install password via POST so it never appears in a URL or in the page.
    try { String body = "password=" + java.net.URLEncoder.encode(new Linux(this).password(), "UTF-8") + "&base=&href=%2F"; web.postUrl("http://127.0.0.1:" + Linux.PORT + "/login", body.getBytes("UTF-8")); }
    catch (Exception e) { web.loadUrl("http://127.0.0.1:" + Linux.PORT + "/"); }
  }
  @Override public boolean onKeyDown(int k, KeyEvent e) { if (k == KeyEvent.KEYCODE_BACK && web.canGoBack()) { web.goBack(); return true; } return super.onKeyDown(k, e); }
  @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
