// Clock, files, threads and memory for the training programs.
#pragma once
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <map>
#include <vector>
#include <thread>
#include <atomic>
#include <chrono>
#include <functional>
#include <immintrin.h>
#ifdef _WIN32
#include <windows.h>
#include <psapi.h>
#endif
static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
static std::vector<uint8_t> file(const char *p) { FILE *f = fopen(p, "rb"); if (!f) { printf("cannot open %s\n", p); exit(1); } fseek(f, 0, SEEK_END); long n = ftell(f); rewind(f); std::vector<uint8_t> b(n); if (fread(b.data(), 1, n, f) != (size_t)n) exit(1); fclose(f); return b; }
// Windows moves programs without a window to the slow cores and a low clock. This asks for full speed.
static void fullSpeed() {
#ifdef _WIN32
  PROCESS_POWER_THROTTLING_STATE s{PROCESS_POWER_THROTTLING_CURRENT_VERSION, PROCESS_POWER_THROTTLING_EXECUTION_SPEED, 0}; SetProcessInformation(GetCurrentProcess(), ProcessPowerThrottling, &s, sizeof s);
#endif
}
// Fast and slow cores share the work: every thread takes the next portion when it is ready. The result depends on the portions, not on the threads.
struct Pool { int n, m = 0; std::vector<std::thread> t; std::atomic<int> gen{0}, left{0}, next{0}; std::atomic<bool> stop{false}; std::function<void(int)> f;
  Pool(int k) : n(k) { for (int i = 1; i < n; i++) t.emplace_back([this] { int g = 0; for (;;) { int s = 0; while (gen.load(std::memory_order_acquire) == g) { if (++s < 4000) _mm_pause(); else if (s < 40000) std::this_thread::yield(); else std::this_thread::sleep_for(std::chrono::microseconds(200)); } g++; if (stop) return; work(); left.fetch_sub(1); } }); }
  void work() { for (int k; (k = next.fetch_add(1)) < m;) f(k); }
  void run(int parts, std::function<void(int)> g) { f = std::move(g); m = parts; next = 0; left = n - 1; gen.fetch_add(1, std::memory_order_release); work(); while (left.load()) _mm_pause(); }
  ~Pool() { stop = true; gen.fetch_add(1); for (auto &x : t) x.join(); } };
static size_t peakMB() {
#ifdef _WIN32
  PROCESS_MEMORY_COUNTERS c; GetProcessMemoryInfo(GetCurrentProcess(), &c, sizeof c); return c.PeakWorkingSetSize >> 20;
#else
  return 0;
#endif
}
