package com.muostafa.studio;

import android.content.Context;
import java.io.*;
import java.net.*;
import java.util.*;

/** In-app Linux userland: proot (from the APK's native lib dir) + an Ubuntu base rootfs + code-server downloaded on first run. */
public class Linux {
  public static final String ROOTFS_URL = "https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/ubuntu-base-24.04.5-base-arm64.tar.gz";
  public static final String CS_VER = "4.146.0";
  public static final String CS_URL = "https://github.com/coder/code-server/releases/download/v" + CS_VER + "/code-server-" + CS_VER + "-linux-arm64.tar.gz";
  public static final int PORT = 8081;
  // Pinned SHA-256: Ubuntu from cdimage.ubuntu.com/.../SHA256SUMS, code-server from the GitHub release asset digest.
  public static final String ROOTFS_SHA = "a91d5a93010193712d346d761372b7c9db6dfcf093893161c64ca107f05914f2";
  public static final String CS_SHA = "3df88f7f1feecce3583ab0109c5f6bf14f90ae3a44939b4257ccd9850ef37a6e";

  final Context ctx; final File base, rootfs, dl, state, log;
  public Linux(Context c) { ctx = c; base = new File(c.getFilesDir(), "linux"); rootfs = new File(base, "rootfs"); dl = new File(base, "dl"); state = new File(base, "state.txt"); log = new File(base, "linux.log"); base.mkdirs(); dl.mkdirs(); }

  public static void setState(File f, String s) { try { FileOutputStream o = new FileOutputStream(f); o.write(s.getBytes("UTF-8")); o.close(); } catch (IOException e) {} }
  void st(String s) { setState(state, s); RunService.append(log, s + "\n"); }
  public boolean ready() { return new File(base, ".ready").exists(); }

  /** Download with resume, then extract. Runs on the calling thread. */
  public void install() {
    try {
      if (ready()) { st("done|جاهز"); return; }
      File rootDone = new File(base, ".rootfs_ok"), csDone = new File(base, ".cs_ok");
      if (!rootDone.exists()) {
        File f = new File(dl, "rootfs.tar.gz"); download(ROOTFS_URL, f, "1/3 تنزيل نظام لينكس"); verify(f, ROOTFS_SHA);
        deleteTree(rootfs); rootfs.mkdirs(); final long total = f.length(); final long[] done = {0}; final long[] last = {0};
        st("work|2/3 فك نظام لينكس 0%");
        try (InputStream in = new FileInputStream(f)) { Tar.extractGz(new CountIn(in, done, total, "2/3 فك نظام لينكس", this, last), rootfs, 0, null); }
        prepareRoot(); f.delete(); rootDone.createNewFile();
      }
      if (!csDone.exists()) {
        File f = new File(dl, "code-server.tar.gz"); download(CS_URL, f, "3/3 تنزيل VS Code (code-server)"); verify(f, CS_SHA);
        File dest = new File(rootfs, "opt/code-server"); deleteTree(dest); dest.mkdirs(); final long total = f.length(); final long[] done = {0}; final long[] last = {0};
        try (InputStream in = new FileInputStream(f)) { Tar.extractGz(new CountIn(in, done, total, "3/3 فك VS Code", this, last), dest, 1, null); }
        f.delete(); csDone.createNewFile();
      }
      new File(base, ".ready").createNewFile();
      st("done|جاهز");
    } catch (Throwable t) { st("error|" + t.toString()); }
  }

  /** Counts compressed bytes consumed from the input to show a percentage. */
  static class CountIn extends FilterInputStream {
    final long[] done, last; final long total; final String label; final Linux l;
    CountIn(InputStream i, long[] d, long t, String lb, Linux l, long[] last) { super(i); done = d; total = t; label = lb; this.l = l; this.last = last; }
    void tick(int n) { if (n > 0) { done[0] += n; if (done[0] - last[0] > (1 << 21)) { last[0] = done[0]; l.st("work|" + label + " " + (int) (100 * done[0] / Math.max(1, total)) + "%"); } } }
    @Override public int read(byte[] b, int o, int len) throws IOException { int r = super.read(b, o, len); tick(r); return r; }
    @Override public int read() throws IOException { int r = super.read(); tick(1); return r; }
  }

  void verify(File f, String want) throws IOException {
    st("work|فحص سلامة الملف (SHA-256)…");
    try {
      java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
      try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; int r; while ((r = in.read(b)) > 0) md.update(b, 0, r); }
      StringBuilder sb = new StringBuilder(); for (byte x : md.digest()) sb.append(String.format("%02x", x));
      if (!sb.toString().equals(want)) { f.delete(); throw new IOException("الملف المنزّل مش مطابق للبصمة المتوقعة، اتمسح. جرّب تاني."); }
    } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
  }

  /** Random per-install password for code-server (stays in the app's private folder). */
  public String password() {
    File f = new File(base, "cs.pass");
    try {
      if (f.exists()) { try (BufferedReader r = new BufferedReader(new FileReader(f))) { String l = r.readLine(); if (l != null && l.length() >= 32) return l; } }
      byte[] b = new byte[24]; new java.security.SecureRandom().nextBytes(b);
      String pw = android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP | android.util.Base64.URL_SAFE | android.util.Base64.NO_PADDING);
      setState(f, pw); f.setReadable(false, false); f.setReadable(true, true); f.setWritable(false, false); f.setWritable(true, true); return pw;
    } catch (IOException e) { throw new RuntimeException(e); }
  }

  void download(String url, File out, String label) throws IOException {
    for (int attempt = 0; attempt < 6; attempt++) {
      try {
        long have = out.exists() ? out.length() : 0;
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(true);
        if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        int code = c.getResponseCode();
        if (code == 416) return; // already complete
        if (code != 200 && code != 206) throw new IOException("HTTP " + code);
        if (code == 200) have = 0;
        long total = have + c.getContentLengthLong(); long last = 0;
        try (InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(out, have > 0)) {
          byte[] b = new byte[1 << 16]; int r;
          while ((r = in.read(b)) > 0) { o.write(b, 0, r); have += r; if (have - last > (1 << 20)) { last = have; st("work|" + label + " " + (have >> 20) + "/" + (total >> 20) + " MB"); } }
        }
        if (total > 0 && have < total) throw new IOException("incomplete");
        return;
      } catch (IOException e) { st("work|" + label + " (إعادة محاولة " + (attempt + 1) + ": " + e.getMessage() + ")"); try { Thread.sleep(2000); } catch (InterruptedException ie) {} if (attempt == 5) throw e; }
    }
  }

  void prepareRoot() throws IOException {
    new File(rootfs, "tmp").mkdirs(); new File(rootfs, "root").mkdirs(); new File(rootfs, "root/project").mkdirs(); new File(rootfs, "proc").mkdirs(); new File(rootfs, "dev").mkdirs(); new File(rootfs, "sys").mkdirs();
    write(new File(rootfs, "etc/resolv.conf"), "nameserver 8.8.8.8\nnameserver 1.1.1.1\n");
    write(new File(rootfs, "etc/hosts"), "127.0.0.1 localhost\n");
    new File(rootfs, "etc/ld.so.preload").delete();
    write(new File(rootfs, "opt/start-code.sh"), "#!/bin/sh\nexport HOME=/root\nexport SHELL=/bin/bash\nexport LANG=C.UTF-8\ncd /root/project\nexec /opt/code-server/bin/code-server --bind-addr 127.0.0.1:" + PORT + " --auth password --disable-telemetry --disable-update-check --user-data-dir /root/.cs --extensions-dir /root/.cs/ext /root/project\n");
    new File(rootfs, "opt/start-code.sh").setExecutable(true, false);
  }
  static void write(File f, String s) throws IOException { f.getParentFile().mkdirs(); try (FileOutputStream o = new FileOutputStream(f)) { o.write(s.getBytes("UTF-8")); } }
  static void deleteTree(File f) { if (!f.exists()) return; try { java.nio.file.Files.walkFileTree(f.toPath(), new java.nio.file.SimpleFileVisitor<java.nio.file.Path>() {
    public java.nio.file.FileVisitResult visitFile(java.nio.file.Path p, java.nio.file.attribute.BasicFileAttributes a) throws IOException { java.nio.file.Files.delete(p); return java.nio.file.FileVisitResult.CONTINUE; }
    public java.nio.file.FileVisitResult postVisitDirectory(java.nio.file.Path p, IOException e) throws IOException { p.toFile().setWritable(true); java.nio.file.Files.delete(p); return java.nio.file.FileVisitResult.CONTINUE; } }); } catch (IOException e) {} }

  /** Builds the proot command line that runs a program inside the rootfs. */
  public List<String> prootCmd(String shellCmd, File projectDir) {
    String lib = ctx.getApplicationInfo().nativeLibraryDir;
    List<String> c = new ArrayList<>(Arrays.asList(lib + "/libproot.so", "-0", "--link2symlink", "-r", rootfs.getAbsolutePath(),
        "-b", "/dev", "-b", "/proc", "-b", "/sys", "-w", "/root"));
    if (projectDir != null) { c.add("-b"); c.add(projectDir.getAbsolutePath() + ":/root/project"); }
    c.addAll(Arrays.asList("/usr/bin/env", "-i", "HOME=/root", "PASSWORD=" + password(), "TERM=xterm-256color", "LANG=C.UTF-8", "TMPDIR=/tmp", "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", "/bin/sh", "-c", shellCmd));
    return c;
  }
  public void env(Map<String, String> e) {
    String lib = ctx.getApplicationInfo().nativeLibraryDir;
    File ll = new File(base, "lib"); ll.mkdirs();
    File sym = new File(ll, "libtalloc.so.2"); if (!sym.exists()) { try { android.system.Os.symlink(lib + "/libtalloc.so", sym.getAbsolutePath()); } catch (Exception x) {} }
    e.put("LD_LIBRARY_PATH", ll.getAbsolutePath() + ":" + lib);
    e.put("PROOT_LOADER", lib + "/libproot-loader.so");
    e.put("PROOT_TMP_DIR", new File(rootfs, "tmp").getAbsolutePath());
    e.put("PROOT_NO_SECCOMP", "1");
    e.remove("LD_PRELOAD");
  }
}
