#pragma once
#include <android/log.h>
#include <cstdlib>
#include <sched.h>
#include <string>
#include <unistd.h>

namespace voltswf {

inline void apply_thread_cpu_affinity(const std::string& maskHex) {
    if (maskHex.empty()) return;
    unsigned long mask = std::strtoul(maskHex.c_str(), nullptr, 16);
    if (mask == 0) return;

    cpu_set_t set;
    CPU_ZERO(&set);
    for (int cpu = 0; cpu < 16; ++cpu) {
        if ((mask & (1UL << cpu)) != 0) {
            CPU_SET(cpu, &set);
        }
    }
    int rc = sched_setaffinity(gettid(), sizeof(set), &set);
    if (rc == 0) {
        __android_log_print(ANDROID_LOG_INFO, "VoltSWF-Affinity", "Applied CPU affinity mask 0x%lx", mask);
    }
}

} // namespace voltswf
