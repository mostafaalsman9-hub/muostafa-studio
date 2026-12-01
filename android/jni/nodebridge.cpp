// Starts the embedded Node.js (nodejs-mobile 18) inside the :node service process.
#include <jni.h>
#include <pthread.h>
#include <unistd.h>
#include <fcntl.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <android/log.h>
#include "node.h"

struct Args { std::string dir, entry, log, port; };

static void* run(void* p) {
  Args* a = (Args*)p;
  int fd = open(a->log.c_str(), O_WRONLY | O_CREAT | O_APPEND, 0644);
  if (fd >= 0) { dup2(fd, 1); dup2(fd, 2); }
  if (chdir(a->dir.c_str()) != 0) {}
  setenv("PORT", a->port.c_str(), 1);
  setenv("HOME", a->dir.c_str(), 1);
  setenv("TMPDIR", a->dir.c_str(), 1);
  // node requires argv to live in one contiguous block
  std::string joined = std::string("node") + '\0' + a->entry + '\0';
  char* buf = (char*)malloc(joined.size() + 1);
  memcpy(buf, joined.data(), joined.size()); buf[joined.size()] = 0;
  char* argv[3] = {buf, buf + 5, nullptr};
  int rc = node::Start(2, argv);
  dprintf(2, "[node exited with code %d]\n", rc);
  delete a;
  return nullptr;
}

extern "C" JNIEXPORT jint JNICALL Java_com_muostafa_studio_NodeBridge_start(JNIEnv* env, jclass, jstring dir, jstring entry, jstring log, jstring port) {
  Args* a = new Args();
  auto s = [&](jstring j) { const char* c = env->GetStringUTFChars(j, 0); std::string r(c); env->ReleaseStringUTFChars(j, c); return r; };
  a->dir = s(dir); a->entry = s(entry); a->log = s(log); a->port = s(port);
  pthread_attr_t attr; pthread_attr_init(&attr);
  pthread_attr_setstacksize(&attr, 2 * 1024 * 1024);
  pthread_t t;
  int r = pthread_create(&t, &attr, run, a);
  if (r == 0) pthread_detach(t);
  return r;
}
