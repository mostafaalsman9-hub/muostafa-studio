package com.muostafa.studio;

import java.io.*;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermission;
import java.util.*;
import java.util.zip.GZIPInputStream;

/** Small tar.gz extractor that keeps symlinks, hard links and permissions (needed for a Linux root filesystem). */
public class Tar {
  public interface Progress { void bytes(long n); }

  public static int extractGz(InputStream raw, File dest, int strip, Progress pr) throws IOException {
    InputStream in = new BufferedInputStream(new GZIPInputStream(raw, 1 << 16), 1 << 16);
    byte[] h = new byte[512]; String longName = null, longLink = null; int count = 0;
    Path root = dest.toPath().toAbsolutePath().normalize();
    while (true) {
      if (!readFully(in, h)) break;
      boolean zero = true; for (byte b : h) if (b != 0) { zero = false; break; }
      if (zero) break;
      String name = str(h, 0, 100), link = str(h, 157, 100); char type = (char) h[156];
      long size = oct(h, 124, 12); int mode = (int) oct(h, 100, 8);
      String prefix = str(h, 345, 155);
      if (type == 'L' || type == 'K') { byte[] d = new byte[(int) size]; readFully(in, d); skip(in, pad(size)); String s = cstr(d); if (type == 'L') longName = s; else longLink = s; continue; }
      if (type == 'x' || type == 'g') { byte[] d = new byte[(int) size]; readFully(in, d); skip(in, pad(size)); if (type == 'x') { Map<String, String> m = pax(d); if (m.containsKey("path")) longName = m.get("path"); if (m.containsKey("linkpath")) longLink = m.get("linkpath"); } continue; }
      if (longName != null) { name = longName; longName = null; } else if (!prefix.isEmpty() && h[257] == 'u') name = prefix + "/" + name;
      if (longLink != null) { link = longLink; longLink = null; }
      String rel = strip(name, strip);
      if (rel == null || rel.isEmpty()) { skip(in, size + pad(size)); continue; }
      Path p = root.resolve(rel).normalize();
      if (!p.startsWith(root)) { skip(in, size + pad(size)); continue; } // path traversal guard
      Files.createDirectories(p.getParent());
      if (type == '5') { Files.createDirectories(p); chmod(p, mode | 0700); }
      else if (type == '2') { Files.deleteIfExists(p); Files.createSymbolicLink(p, Paths.get(link)); }
      else if (type == '1') { Path t = root.resolve(strip(link, strip) == null ? link : strip(link, strip)).normalize(); Files.deleteIfExists(p); try { Files.createLink(p, t); } catch (Exception e) { Files.copy(t, p, StandardCopyOption.REPLACE_EXISTING); } }
      else if (type == '0' || type == 0 || type == '7') {
        Files.deleteIfExists(p);
        try (OutputStream o = new BufferedOutputStream(new FileOutputStream(p.toFile()), 1 << 16)) {
          byte[] buf = new byte[1 << 16]; long left = size;
          while (left > 0) { int r = in.read(buf, 0, (int) Math.min(buf.length, left)); if (r < 0) throw new EOFException("tar"); o.write(buf, 0, r); left -= r; if (pr != null) pr.bytes(r); }
        }
        skip(in, pad(size)); chmod(p, mode | 0600);
      } else skip(in, size + pad(size)); // devices, fifos: skipped (not creatable in an app)
      count++;
    }
    return count;
  }

  static void chmod(Path p, int mode) { try {
    Set<PosixFilePermission> s = new HashSet<>(); PosixFilePermission[] a = PosixFilePermission.values(); // OWNER_READ.. OTHERS_EXECUTE = bits 8..0
    for (int i = 0; i < 9; i++) if ((mode & (1 << (8 - i))) != 0) s.add(a[i]);
    Files.setPosixFilePermissions(p, s); } catch (Exception e) {} }
  static String strip(String n, int k) { while (n.startsWith("./")) n = n.substring(2); String[] a = n.split("/"); if (a.length <= k) return null; return String.join("/", Arrays.copyOfRange(a, k, a.length)); }
  static long pad(long s) { return (512 - (s % 512)) % 512; }
  static boolean readFully(InputStream in, byte[] b) throws IOException { int o = 0; while (o < b.length) { int r = in.read(b, o, b.length - o); if (r < 0) return o != 0 ? false : false; o += r; } return true; }
  static void skip(InputStream in, long n) throws IOException { byte[] b = new byte[8192]; while (n > 0) { int r = in.read(b, 0, (int) Math.min(b.length, n)); if (r < 0) return; n -= r; } }
  static String cstr(byte[] d) { int e = 0; while (e < d.length && d[e] != 0) e++; return new String(d, 0, e, java.nio.charset.StandardCharsets.UTF_8); }
  static String str(byte[] h, int o, int l) { int e = o; while (e < o + l && h[e] != 0) e++; return new String(h, o, e - o, java.nio.charset.StandardCharsets.UTF_8); }
  static long oct(byte[] h, int o, int l) {
    if ((h[o] & 0x80) != 0) { long v = 0; for (int i = 1; i < l; i++) v = (v << 8) | (h[o + i] & 0xff); return v; }
    long v = 0; for (int i = o; i < o + l; i++) { int c = h[i]; if (c == 0 || c == ' ') { if (v == 0 && c == ' ') continue; break; } if (c >= '0' && c <= '7') v = v * 8 + (c - '0'); } return v; }
  static Map<String, String> pax(byte[] d) {
    Map<String, String> m = new HashMap<>(); int i = 0;
    while (i < d.length) { int sp = i; while (sp < d.length && d[sp] != ' ') sp++; int len; try { len = Integer.parseInt(new String(d, i, sp - i)); } catch (Exception e) { break; }
      String kv = new String(d, sp + 1, len - (sp + 1 - i) - 1, java.nio.charset.StandardCharsets.UTF_8); int eq = kv.indexOf('='); if (eq > 0) m.put(kv.substring(0, eq), kv.substring(eq + 1)); i += len; }
    return m; }
}
