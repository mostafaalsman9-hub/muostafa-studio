package com.muostafa.studio;

import android.app.*;
import android.content.*;
import android.os.*;
import java.io.*;

/** Foreground service. Runs either the static host (process :static) or embedded Node (process :node). */
public class RunService extends Service {
  public static class Static extends RunService {}
  public static class Node extends RunService {}

  private PowerManager.WakeLock wl;
  private StaticServer server;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent in, int flags, int id) {
    if (in == null) { stopSelf(); return START_NOT_STICKY; }
    String act = in.getAction();
    boolean isNode = this instanceof Node;
    if ("stop".equals(act)) { shutdown(); return START_NOT_STICKY; }
    String dir = in.getStringExtra("dir"), port = in.getStringExtra("port"), entry = in.getStringExtra("entry");
    String title = isNode ? "Node.js يعمل" : "استضافة المشروع تعمل";
    String text = isNode ? (entry == null ? "" : entry) + " · المنفذ " + port : "المنفذ " + port;
    startFg(isNode ? 2 : 1, title, text);
    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
    if (wl == null) { wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "studio:run"); wl.acquire(); }
    File log = new File(getFilesDir(), "run/" + (isNode ? "node" : "static") + ".log");
    log.getParentFile().mkdirs();
    try {
      if (isNode) {
        if (!NodeBridge.load()) { append(log, "[تعذر تحميل Node: " + NodeBridge.loadError + "]\n"); return START_NOT_STICKY; }
        append(log, "[بدء " + entry + "]\n");
        int r = NodeBridge.start(dir, new File(dir, entry).getAbsolutePath(), log.getAbsolutePath(), port);
        if (r != 0) append(log, "[فشل تشغيل الخيط: " + r + "]\n");
      } else {
        server = new StaticServer(new File(dir), Integer.parseInt(port));
        server.start();
        append(log, "[الاستضافة بدأت على المنفذ " + port + "]\n");
      }
    } catch (Throwable t) { append(log, "[خطأ: " + t + "]\n"); }
    return START_NOT_STICKY;
  }

  private void startFg(int id, String title, String text) {
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    nm.createNotificationChannel(new NotificationChannel("run", "تشغيل السيرفر", NotificationManager.IMPORTANCE_LOW));
    Intent open = new Intent(this, MainActivity.class);
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "run").setContentTitle(title).setContentText(text)
        .setSmallIcon(android.R.drawable.stat_sys_upload).setContentIntent(pi).setOngoing(true).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(id, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
    else startForeground(id, n);
  }

  private void shutdown() {
    if (server != null) server.stop();
    if (wl != null && wl.isHeld()) wl.release();
    stopForeground(true);
    stopSelf();
    android.os.Process.killProcess(android.os.Process.myPid()); // Node cannot be restarted inside one process, so the whole :node/:static process ends
  }

  static void append(File f, String s) {
    try { FileOutputStream o = new FileOutputStream(f, true); o.write(s.getBytes("UTF-8")); o.close(); } catch (IOException e) {}
  }
}
