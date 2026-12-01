package com.muostafa.studio;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Tiny static file server for a project folder. GET/HEAD only. */
public class StaticServer {
  private final File root;
  private final int port;
  private ServerSocket server;
  private ExecutorService pool;
  private volatile boolean running;

  public StaticServer(File root, int port) { this.root = root; this.port = port; }

  public void start() throws IOException {
    server = new ServerSocket();
    server.setReuseAddress(true);
    server.bind(new InetSocketAddress(port));
    pool = Executors.newFixedThreadPool(8);
    running = true;
    Thread t = new Thread(new Runnable() { public void run() {
      while (running) {
        try { final Socket s = server.accept(); pool.execute(new Runnable() { public void run() { handle(s); } }); }
        catch (IOException e) { if (running) { try { Thread.sleep(50); } catch (InterruptedException x) {} } }
        catch (RuntimeException e) { }
      }
    }});
    t.setDaemon(true); t.start();
  }

  public void stop() {
    running = false;
    try { if (server != null) server.close(); } catch (IOException e) {}
    if (pool != null) pool.shutdownNow();
  }

  static String mime(String n) {
    n = n.toLowerCase();
    if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html; charset=utf-8";
    if (n.endsWith(".css")) return "text/css; charset=utf-8";
    if (n.endsWith(".js") || n.endsWith(".mjs")) return "text/javascript; charset=utf-8";
    if (n.endsWith(".json")) return "application/json; charset=utf-8";
    if (n.endsWith(".svg")) return "image/svg+xml";
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".ico")) return "image/x-icon";
    if (n.endsWith(".wasm")) return "application/wasm";
    if (n.endsWith(".txt") || n.endsWith(".md")) return "text/plain; charset=utf-8";
    if (n.endsWith(".mp4")) return "video/mp4";
    if (n.endsWith(".mp3")) return "audio/mpeg";
    return "application/octet-stream";
  }

  private void handle(Socket s) {
    try {
      s.setSoTimeout(8000);
      BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.ISO_8859_1));
      String line = in.readLine();
      if (line == null) { s.close(); return; }
      String h; while ((h = in.readLine()) != null && h.length() > 0) { }
      String[] p = line.split(" ");
      OutputStream out = new BufferedOutputStream(s.getOutputStream());
      if (p.length < 2 || !(p[0].equals("GET") || p[0].equals("HEAD"))) { send(out, 405, "text/plain", "Method Not Allowed".getBytes(), false); s.close(); return; }
      boolean head = p[0].equals("HEAD");
      String path = p[1]; int q = path.indexOf('?'); if (q >= 0) path = path.substring(0, q);
      try { path = URLDecoder.decode(path.replace("+", "%2B"), "UTF-8"); } catch (Exception e) {}
      File f = new File(root, path);
      String canon = f.getCanonicalPath();
      if (!canon.equals(root.getCanonicalPath()) && !canon.startsWith(root.getCanonicalPath() + File.separator)) { send(out, 403, "text/plain", "Forbidden".getBytes(), head); s.close(); return; }
      if (f.isDirectory()) f = new File(f, "index.html");
      if (!f.isFile()) { send(out, 404, "text/html; charset=utf-8", "<h1>404</h1><p>الملف مش موجود</p>".getBytes("UTF-8"), head); s.close(); return; }
      byte[] data = new byte[(int) f.length()];
      DataInputStream d = new DataInputStream(new FileInputStream(f)); d.readFully(data); d.close();
      send(out, 200, mime(f.getName()), data, head);
      s.close();
    } catch (Exception e) { try { s.close(); } catch (IOException x) {} }
  }

  private void send(OutputStream out, int code, String type, byte[] body, boolean head) throws IOException {
    String st = code == 200 ? "OK" : code == 404 ? "Not Found" : code == 403 ? "Forbidden" : "Error";
    String hd = "HTTP/1.1 " + code + " " + st + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
    out.write(hd.getBytes(StandardCharsets.ISO_8859_1));
    if (!head) out.write(body);
    out.flush();
  }
}
