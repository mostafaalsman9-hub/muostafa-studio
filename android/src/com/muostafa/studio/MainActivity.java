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
import java.net.*;
import java.util.*;
import android.app.ActivityManager;
import android.content.Context;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.os.PowerManager;
import org.json.*;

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
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 9);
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

    private File projDir(String id) { return new File(getFilesDir(), "projects/" + id.replaceAll("[^A-Za-z0-9_-]", "_")); }

    private void rm(File f) { if (f.isDirectory()) { File[] c = f.listFiles(); if (c != null) for (File x : c) rm(x); } f.delete(); }

    @JavascriptInterface public String syncProject(String id, String json) {
      try {
        File dir = projDir(id); rm(dir); dir.mkdirs();
        JSONObject o = new JSONObject(json); Iterator<String> it = o.keys();
        String root = dir.getCanonicalPath();
        while (it.hasNext()) {
          String name = it.next(); String c = o.getString(name);
          File f = new File(dir, name);
          if (!f.getCanonicalPath().startsWith(root + File.separator)) continue;
          f.getParentFile().mkdirs();
          byte[] data;
          if (c.startsWith("data:") && c.contains(";base64,")) data = Base64.decode(c.substring(c.indexOf(";base64,") + 8), Base64.DEFAULT);
          else data = c.getBytes("UTF-8");
          FileOutputStream out = new FileOutputStream(f); out.write(data); out.close();
        }
        return dir.getAbsolutePath();
      } catch (Exception e) { return "ERR:" + e.getMessage(); }
    }

    @JavascriptInterface public void startStatic(String id, String port) {
      Intent i = new Intent(MainActivity.this, RunService.Static.class).putExtra("dir", projDir(id).getAbsolutePath()).putExtra("port", port);
      startForegroundService(i);
    }
    @JavascriptInterface public void stopStatic() { startService(new Intent(MainActivity.this, RunService.Static.class).setAction("stop")); }
    @JavascriptInterface public void startNode(String id, String entry, String port) {
      new File(getFilesDir(), "run/node.log").delete();
      Intent i = new Intent(MainActivity.this, RunService.Node.class).putExtra("dir", projDir(id).getAbsolutePath()).putExtra("entry", entry).putExtra("port", port);
      startForegroundService(i);
    }
    @JavascriptInterface public void stopNode() { startService(new Intent(MainActivity.this, RunService.Node.class).setAction("stop")); }

    private String rd(File f) { try { java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader(f)); String s = r.readLine(); r.close(); return s == null ? "" : s; } catch (IOException e) { return ""; } }
    /** Reads text files back from the on-device project copy (edited in VS Code). Skips binaries, big files and tool folders. */
    @JavascriptInterface public String pullProject(String id) {
      try {
        File dir = projDir(id); JSONObject files = new JSONObject(); int[] skipped = {0};
        if (dir.isDirectory()) pull(dir, dir.getCanonicalPath(), files, skipped, 0);
        JSONObject o = new JSONObject(); o.put("files", files); o.put("skipped", skipped[0]); return o.toString();
      } catch (Exception e) { return "{\"error\":\"" + e + "\"}"; }
    }
    private void pull(File d, String root, JSONObject out, int[] sk, int depth) throws Exception {
      File[] l = d.listFiles(); if (l == null || depth > 12) return;
      for (File f : l) {
        String n = f.getName();
        if (f.isDirectory()) { if (n.equals("node_modules") || n.equals(".git") || n.equals(".cs") || n.equals(".vscode-server")) continue; pull(f, root, out, sk, depth + 1); continue; }
        if (!f.isFile() || !f.getCanonicalPath().startsWith(root + File.separator)) continue;
        if (f.length() > 1000000 || out.length() > 3000) { sk[0]++; continue; }
        byte[] b = new byte[(int) f.length()]; java.io.FileInputStream in = new java.io.FileInputStream(f); int o = 0; while (o < b.length) { int r = in.read(b, o, b.length - o); if (r < 0) break; o += r; } in.close();
        boolean bin = false; for (byte x : b) if (x == 0) { bin = true; break; }
        if (bin) { sk[0]++; continue; }
        out.put(f.getCanonicalPath().substring(root.length() + 1), new String(b, "UTF-8"));
      }
    }
    @JavascriptInterface public void linuxInstall() { startForegroundService(new Intent(MainActivity.this, RunService.LinuxSvc.class).setAction("install")); }
    @JavascriptInterface public void linuxStart(String id) {
      new File(getFilesDir(), "linux").mkdirs(); new File(getFilesDir(), "linux/code-server.log").delete();
      startForegroundService(new Intent(MainActivity.this, RunService.LinuxSvc.class).setAction("start").putExtra("dir", projDir(id).getAbsolutePath()));
    }
    @JavascriptInterface public void linuxStop() { startService(new Intent(MainActivity.this, RunService.LinuxSvc.class).setAction("stop")); new File(getFilesDir(), "linux/run.txt").delete(); }
    @JavascriptInterface public void linuxOpen() { startActivity(new Intent(MainActivity.this, EditorActivity.class)); }
    @JavascriptInterface public String linuxReset() { Linux.deleteTree(new File(getFilesDir(), "linux")); return "ok"; }
    @JavascriptInterface public String linuxStatus() {
      try {
        File b = new File(getFilesDir(), "linux"); JSONObject o = new JSONObject();
        o.put("state", rd(new File(b, "state.txt"))); o.put("run", rd(new File(b, "run.txt"))); o.put("ready", new File(b, ".ready").exists());
        o.put("svc", procUp(":linux")); o.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "");
        boolean up = false; try (java.net.Socket s = new java.net.Socket()) { s.connect(new java.net.InetSocketAddress("127.0.0.1", Linux.PORT), 200); up = true; } catch (Exception e) {}
        o.put("up", up); o.put("freeMB", getFilesDir().getUsableSpace() >> 20);
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE); ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo(); am.getMemoryInfo(mi);
        o.put("ramMB", mi.totalMem >> 20); o.put("availMB", mi.availMem >> 20);
        return o.toString();
      } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public String linuxLog() {
      try { File f = new File(getFilesDir(), "linux/code-server.log"); if (!f.exists()) return ""; long n = f.length(); java.io.RandomAccessFile r = new java.io.RandomAccessFile(f, "r"); int k = (int) Math.min(n, 6000); byte[] bb = new byte[k]; r.seek(n - k); r.readFully(bb); r.close(); return new String(bb, "UTF-8"); } catch (Exception e) { return ""; }
    }

    private boolean procUp(String suffix) {
      ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
      List<ActivityManager.RunningAppProcessInfo> l = am.getRunningAppProcesses();
      if (l != null) for (ActivityManager.RunningAppProcessInfo p : l) if (p.processName.endsWith(suffix)) return true;
      return false;
    }
    @JavascriptInterface public String status() {
      try {
        JSONObject o = new JSONObject();
        o.put("static", procUp(":static")); o.put("node", procUp(":node"));
        String abi = Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "";
        o.put("abi", abi); o.put("nodeSupported", abi.equals("arm64-v8a"));
        o.put("sdk", Build.VERSION.SDK_INT);
        JSONArray ips = new JSONArray();
        for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces()))
          for (InetAddress a : Collections.list(ni.getInetAddresses()))
            if (a instanceof Inet4Address && !a.isLoopbackAddress()) ips.put(a.getHostAddress());
        o.put("ips", ips);
        return o.toString();
      } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public String readLog(String which) {
      try {
        File f = new File(getFilesDir(), "run/" + (which.equals("node") ? "node" : "static") + ".log");
        if (!f.exists()) return "";
        long len = f.length(), max = 20000; RandomAccessFile r = new RandomAccessFile(f, "r");
        r.seek(Math.max(0, len - max)); byte[] b = new byte[(int) Math.min(len, max)]; r.readFully(b); r.close();
        return new String(b, "UTF-8");
      } catch (Exception e) { return ""; }
    }
    @JavascriptInterface public void openUrl(String u) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); } catch (Exception e) {} }
    @JavascriptInterface public void copy(String t) { ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("studio", t)); }
    @JavascriptInterface public void batterySettings() { try { startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (Exception e) {} }

    private volatile Process shellProc;
    @JavascriptInterface public void killShell() { Process p = shellProc; if (p != null) p.destroy(); }
    @JavascriptInterface public void shell(String id, final String cmd) {
      final File dir = projDir(id); dir.mkdirs();
      new Thread(new Runnable() { public void run() {
        try {
          ProcessBuilder pb = new ProcessBuilder("/system/bin/sh", "-c", cmd).directory(dir).redirectErrorStream(true);
          pb.environment().put("PATH", "/system/bin:/system/xbin"); pb.environment().put("HOME", dir.getAbsolutePath());
          Process p = pb.start(); shellProc = p;
          BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"));
          char[] buf = new char[2048]; int n;
          while ((n = r.read(buf)) > 0) term(new String(buf, 0, n));
          int code = p.waitFor(); term("\n[exit " + code + "]\n");
        } catch (Exception e) { term("\n[خطأ: " + e.getMessage() + "]\n"); }
        shellProc = null;
      }}).start();
    }
    private void term(final String s) {
      final String js = "window.__term&&window.__term(" + JSONObject.quote(s) + ")";
      runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(js, null); } });
    }
  }
}
