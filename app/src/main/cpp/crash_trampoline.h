#pragma once
#include <csetjmp>
#include <csignal>
#include <functional>

namespace voltswf {

inline thread_local sigjmp_buf g_jump_buf;
inline thread_local volatile sig_atomic_t g_guard_active = 0;

inline void voltswf_signal_handler(int /* sig */) {
    if (g_guard_active) {
        g_guard_active = 0;
        siglongjmp(g_jump_buf, 1);
    }
}

inline void install_crash_signal_handlers() {
    struct sigaction sa {};
    sa.sa_handler = voltswf_signal_handler;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = 0;
    sigaction(SIGSEGV, &sa, nullptr);
    sigaction(SIGBUS, &sa, nullptr);
    sigaction(SIGFPE, &sa, nullptr);
    sigaction(SIGABRT, &sa, nullptr);
}

template <typename Fn>
inline bool execute_with_signal_guard(Fn&& fn) {
    if (sigsetjmp(g_jump_buf, 1) == 0) {
        g_guard_active = 1;
        fn();
        g_guard_active = 0;
        return true;
    }
    g_guard_active = 0;
    return false;
}

} // namespace voltswf
