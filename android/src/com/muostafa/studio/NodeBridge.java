package com.muostafa.studio;

/** JNI entry to the embedded Node.js runtime (libnode.so from nodejs-mobile). Used only in the :node process. */
public class NodeBridge {
  static boolean loaded = false;
  static String loadError = null;
  static synchronized boolean load() {
    if (loaded) return true;
    try {
      System.loadLibrary("c++_shared");
      System.loadLibrary("node");
      System.loadLibrary("nodebridge");
      loaded = true;
    } catch (Throwable t) { loadError = String.valueOf(t); }
    return loaded;
  }
  public static native int start(String dir, String entry, String log, String port);
}
