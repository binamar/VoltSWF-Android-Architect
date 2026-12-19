import { ProjectFile, ProjectMetadata } from '../../types/project';

export function generateCppJni(meta: ProjectMetadata): ProjectFile[] {
  const jniPrefix = meta.packageName.replace(/\./g, '_');

  return [
    {
      path: 'app/src/main/cpp/CMakeLists.txt',
      category: 'cpp-jni',
      language: 'toml',
      summary: 'CMakeLists linking prebuilt Rust staticlib, Oboe audio, ANativeWindow, and dlopen Turnip loader.',
      content: `cmake_minimum_required(VERSION 3.22.1)
project(voltswf_jni LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(oboe REQUIRED CONFIG)

# Import the Rust static library built by scripts/build-native.sh
set(RUST_LIB_PATH "\${CMAKE_CURRENT_SOURCE_DIR}/../jniLibs/\${ANDROID_ABI}/libvoltswf_core.a")
if(EXISTS "\${RUST_LIB_PATH}")
    add_library(voltswf_core STATIC IMPORTED)
    set_target_properties(voltswf_core PROPERTIES IMPORTED_LOCATION "\${RUST_LIB_PATH}")
    set(HAS_RUST_CORE ON)
else()
    message(WARNING "Rust libvoltswf_core.a not found for \${ANDROID_ABI}; run scripts/build-native.sh first.")
    set(HAS_RUST_CORE OFF)
endif()

add_library(voltswf_jni SHARED
    voltswf_jni.cpp
    oboe_audio_engine.cpp
    turnip_driver_loader.cpp
)

target_include_directories(voltswf_jni PRIVATE \${CMAKE_CURRENT_SOURCE_DIR})

target_link_libraries(voltswf_jni
    android
    log
    dl
    EGL
    GLESv3
    vulkan
    oboe::oboe
)

if(HAS_RUST_CORE)
    target_link_libraries(voltswf_jni -Wl,--whole-archive voltswf_core -Wl,--no-whole-archive)
    target_compile_definitions(voltswf_jni PRIVATE VOLTSWF_HAS_RUST_CORE=1)
endif()
`,
    },
    {
      path: 'app/src/main/cpp/voltswf_native.h',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Shared C-ABI header matching Rust extern "C" exports.',
      content: `#pragma once
#include <cstddef>
#include <cstdint>

extern "C" {
struct VoltEngineHandle;

VoltEngineHandle* voltswf_create(const char* config_json, const char* storage_dir);
void voltswf_destroy(VoltEngineHandle* handle);

int voltswf_attach_surface(VoltEngineHandle* handle, void* anw_ptr, int width, int height);
void voltswf_resize_surface(VoltEngineHandle* handle, int width, int height);

int voltswf_load_swf_bytes(VoltEngineHandle* handle,
                           const uint8_t* data,
                           size_t len,
                           const char* game_id,
                           const char* file_name);

int voltswf_tick_and_render(VoltEngineHandle* handle, double dt_ms);
int voltswf_update_config(VoltEngineHandle* handle, const char* config_json);

size_t voltswf_push_audio_samples(VoltEngineHandle* handle, float* out_interleaved, size_t num_frames);
void voltswf_send_input(VoltEngineHandle* handle, int kind, int code, float x, float y, int pressed);

int voltswf_save_snapshot(VoltEngineHandle* handle, const char* out_path);
int voltswf_load_snapshot(VoltEngineHandle* handle, const char* in_path);

char* voltswf_get_telemetry_json(VoltEngineHandle* handle);
char* voltswf_drain_logs_json(VoltEngineHandle* handle);
void voltswf_free_string(char* ptr);
}
`,
    },
    {
      path: 'app/src/main/cpp/voltswf_jni.cpp',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'JNI entry layer managing ANativeWindow, Oboe audio bridge, CPU affinity, and crash trampoline.',
      content: `#include <android/log.h>
#include <android/native_window_jni.h>
#include <jni.h>
#include <string>

#include "cpu_affinity.h"
#include "crash_trampoline.h"
#include "oboe_audio_engine.h"
#include "turnip_driver_loader.h"
#include "voltswf_native.h"

#define LOG_TAG "VoltSWF-JNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

struct NativeSession {
    VoltEngineHandle* engine = nullptr;
    ANativeWindow* window = nullptr;
    OboeAudioEngine audio;
};

static std::string jstr_to_utf8(JNIEnv* env, jstring s) {
    if (!s) return {};
    const char* chars = env->GetStringUTFChars(s, nullptr);
    std::string out(chars ? chars : "");
    if (chars) env->ReleaseStringUTFChars(s, chars);
    return out;
}

extern "C" {

JNIEXPORT jlong JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeCreate(
    JNIEnv* env,
    jobject /* thiz */,
    jstring configJson,
    jstring storageDir,
    jstring cpuAffinityHex,
    jstring customVulkanDriverPath) {

    voltswf::install_crash_signal_handlers();

    std::string driverPath = jstr_to_utf8(env, customVulkanDriverPath);
    if (!driverPath.empty()) {
        voltswf::try_preload_custom_vulkan_driver(driverPath);
    }

    std::string affinityHex = jstr_to_utf8(env, cpuAffinityHex);
    voltswf::apply_thread_cpu_affinity(affinityHex);

    auto* session = new NativeSession();
#ifdef VOLTSWF_HAS_RUST_CORE
    std::string cfg = jstr_to_utf8(env, configJson);
    std::string dir = jstr_to_utf8(env, storageDir);
    session->engine = voltswf_create(cfg.c_str(), dir.c_str());
#else
    LOGI("Running JNI shell without linked Rust core (build native libs first).");
#endif
    return reinterpret_cast<jlong>(session);
}

JNIEXPORT void JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeDestroy(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
    session->audio.stop();
#ifdef VOLTSWF_HAS_RUST_CORE
    if (session->engine) {
        voltswf_destroy(session->engine);
    }
#endif
    if (session->window) {
        ANativeWindow_release(session->window);
        session->window = nullptr;
    }
    delete session;
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeAttachSurface(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jobject surface,
    jint width,
    jint height) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session || !surface) return -1;

    if (session->window) {
        ANativeWindow_release(session->window);
    }
    session->window = ANativeWindow_fromSurface(env, surface);
    if (!session->window) return -2;

#ifdef VOLTSWF_HAS_RUST_CORE
    return voltswf_attach_surface(session->engine, session->window, width, height);
#else
    (void)width; (void)height;
    return 0;
#endif
}

JNIEXPORT void JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeResizeSurface(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr,
    jint width,
    jint height) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
#ifdef VOLTSWF_HAS_RUST_CORE
    voltswf_resize_surface(session->engine, width, height);
#else
    (void)width; (void)height;
#endif
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeLoadSwfBytes(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jbyteArray bytes,
    jstring gameId,
    jstring fileName) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session || !bytes) return -1;

    jsize len = env->GetArrayLength(bytes);
    jbyte* raw = env->GetByteArrayElements(bytes, nullptr);
    int rc = 0;
#ifdef VOLTSWF_HAS_RUST_CORE
    rc = voltswf_load_swf_bytes(
        session->engine,
        reinterpret_cast<const uint8_t*>(raw),
        static_cast<size_t>(len),
        jstr_to_utf8(env, gameId).c_str(),
        jstr_to_utf8(env, fileName).c_str());
#endif
    env->ReleaseByteArrayElements(bytes, raw, JNI_ABORT);
    return rc;
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeTickAndRender(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr,
    jdouble dtMs) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return -1;
#ifdef VOLTSWF_HAS_RUST_CORE
    int rc = -99;
    bool ok = voltswf::execute_with_signal_guard([&]() {
        rc = voltswf_tick_and_render(session->engine, dtMs);
    });
    return ok ? rc : -100;
#else
    (void)dtMs;
    return 0;
#endif
}

JNIEXPORT void JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeStartAudio(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jstring backend,
    jint sampleRateHz,
    jint bufferSizeFrames) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
    session->audio.start(session->engine, jstr_to_utf8(env, backend), sampleRateHz, bufferSizeFrames);
}

JNIEXPORT void JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeStopAudio(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
    session->audio.stop();
}

JNIEXPORT void JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeSendInput(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr,
    jint kind,
    jint code,
    jfloat x,
    jfloat y,
    jboolean pressed) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
#ifdef VOLTSWF_HAS_RUST_CORE
    voltswf_send_input(session->engine, kind, code, x, y, pressed ? 1 : 0);
#else
    (void)kind; (void)code; (void)x; (void)y; (void)pressed;
#endif
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeUpdateConfig(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jstring configJson) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return -1;
#ifdef VOLTSWF_HAS_RUST_CORE
    return voltswf_update_config(session->engine, jstr_to_utf8(env, configJson).c_str());
#else
    (void)configJson;
    return 0;
#endif
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeSaveSnapshot(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jstring outPath) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return -1;
#ifdef VOLTSWF_HAS_RUST_CORE
    return voltswf_save_snapshot(session->engine, jstr_to_utf8(env, outPath).c_str());
#else
    (void)outPath;
    return 0;
#endif
}

JNIEXPORT jint JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeLoadSnapshot(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr,
    jstring inPath) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return -1;
#ifdef VOLTSWF_HAS_RUST_CORE
    return voltswf_load_snapshot(session->engine, jstr_to_utf8(env, inPath).c_str());
#else
    (void)inPath;
    return 0;
#endif
}

JNIEXPORT jstring JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeGetTelemetryJson(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return env->NewStringUTF("{}");
#ifdef VOLTSWF_HAS_RUST_CORE
    char* raw = voltswf_get_telemetry_json(session->engine);
    jstring out = env->NewStringUTF(raw ? raw : "{}");
    voltswf_free_string(raw);
    return out;
#else
    return env->NewStringUTF("{\\"fps\\":0,\\"frameTimeMs\\":0,\\"ramMb\\":0,\\"avmVersion\\":\\"Idle\\",\\"backendActive\\":\\"Stub\\"}");
#endif
}

JNIEXPORT jstring JNICALL
Java_${jniPrefix}_native_NativeEngine_nativeDrainLogsJson(
    JNIEnv* env,
    jobject /* thiz */,
    jlong ptr) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return env->NewStringUTF("[]");
#ifdef VOLTSWF_HAS_RUST_CORE
    char* raw = voltswf_drain_logs_json(session->engine);
    jstring out = env->NewStringUTF(raw ? raw : "[]");
    voltswf_free_string(raw);
    return out;
#else
    return env->NewStringUTF("[]");
#endif
}

} // extern "C"
`,
    },
    {
      path: 'app/src/main/cpp/oboe_audio_engine.h',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Header for lock-free Oboe real-time audio driver wrapper.',
      content: `#pragma once
#include <memory>
#include <string>
#include <oboe/Oboe.h>
#include "voltswf_native.h"

class OboeAudioEngine : public oboe::AudioStreamDataCallback,
                        public oboe::AudioStreamErrorCallback {
public:
    void start(VoltEngineHandle* engine,
               const std::string& backend,
               int sampleRateHz,
               int bufferSizeFrames);
    void stop();

    oboe::DataCallbackResult onAudioReady(oboe::AudioStream* stream,
                                          void* audioData,
                                          int32_t numFrames) override;

    void onErrorAfterClose(oboe::AudioStream* stream, oboe::Result error) override;

private:
    std::shared_ptr<oboe::AudioStream> stream_;
    VoltEngineHandle* engine_ = nullptr;
    std::string backend_ = "oboe";
    int sampleRate_ = 48000;
    int bufferFrames_ = 128;
};
`,
    },
    {
      path: 'app/src/main/cpp/oboe_audio_engine.cpp',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Oboe implementation selecting AAudio MMAP exclusive or OpenSL ES fallback.',
      content: `#include "oboe_audio_engine.h"
#include <android/log.h>
#include <cstring>

#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, "VoltSWF-Oboe", __VA_ARGS__)

void OboeAudioEngine::start(VoltEngineHandle* engine,
                            const std::string& backend,
                            int sampleRateHz,
                            int bufferSizeFrames) {
    stop();
    engine_ = engine;
    backend_ = backend;
    sampleRate_ = sampleRateHz;
    bufferFrames_ = bufferSizeFrames;

    oboe::AudioStreamBuilder builder;
    builder.setDirection(oboe::Direction::Output)
           ->setPerformanceMode(oboe::PerformanceMode::LowLatency)
           ->setSharingMode(oboe::SharingMode::Exclusive)
           ->setFormat(oboe::AudioFormat::Float)
           ->setChannelCount(oboe::ChannelCount::Stereo)
           ->setSampleRate(sampleRateHz)
           ->setFramesPerDataCallback(bufferSizeFrames)
           ->setDataCallback(this)
           ->setErrorCallback(this);

    if (backend == "opensles") {
        builder.setAudioApi(oboe::AudioApi::OpenSLES);
    } else if (backend == "aaudio") {
        builder.setAudioApi(oboe::AudioApi::AAudio);
    } else {
        builder.setAudioApi(oboe::AudioApi::Unspecified); // Oboe auto-selects AAudio -> OpenSL ES
    }

    oboe::Result result = builder.openStream(stream_);
    if (result != oboe::Result::OK) {
        LOGI("Exclusive open failed (%s), retrying shared mode...", oboe::convertToText(result));
        builder.setSharingMode(oboe::SharingMode::Shared);
        result = builder.openStream(stream_);
    }

    if (result == oboe::Result::OK && stream_) {
        stream_->setBufferSizeInFrames(bufferSizeFrames * 2);
        stream_->requestStart();
        LOGI("Started audio stream (api=%d, rate=%dHz, burst=%d)",
             static_cast<int>(stream_->getAudioApi()),
             stream_->getSampleRate(),
             stream_->getFramesPerBurst());
    }
}

void OboeAudioEngine::stop() {
    if (stream_) {
        stream_->requestStop();
        stream_->close();
        stream_.reset();
    }
}

oboe::DataCallbackResult OboeAudioEngine::onAudioReady(oboe::AudioStream* /* stream */,
                                                       void* audioData,
                                                       int32_t numFrames) {
    auto* out = static_cast<float*>(audioData);
#ifdef VOLTSWF_HAS_RUST_CORE
    if (engine_) {
        voltswf_push_audio_samples(engine_, out, static_cast<size_t>(numFrames));
        return oboe::DataCallbackResult::Continue;
    }
#endif
    std::memset(out, 0, sizeof(float) * numFrames * 2);
    return oboe::DataCallbackResult::Continue;
}

void OboeAudioEngine::onErrorAfterClose(oboe::AudioStream* /* stream */, oboe::Result /* error */) {
    // Automatically reopen stream when headset/Bluetooth audio routing changes
    if (engine_) {
        start(engine_, backend_, sampleRate_, bufferFrames_);
    }
}
`,
    },
    {
      path: 'app/src/main/cpp/turnip_driver_loader.h',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Optional custom Mesa/Turnip Vulkan ICD loader declaration.',
      content: `#pragma once
#include <string>

namespace voltswf {
bool try_preload_custom_vulkan_driver(const std::string& driverSoPath);
}
`,
    },
    {
      path: 'app/src/main/cpp/turnip_driver_loader.cpp',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Safely dlopens user-supplied Adreno Turnip/Mesa libvulkan .so before wgpu enumerates adapters.',
      content: `#include "turnip_driver_loader.h"
#include <android/log.h>
#include <dlfcn.h>

#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, "VoltSWF-Driver", __VA_ARGS__)

namespace voltswf {

bool try_preload_custom_vulkan_driver(const std::string& driverSoPath) {
    if (driverSoPath.empty()) return false;
    void* handle = dlopen(driverSoPath.c_str(), RTLD_NOW | RTLD_GLOBAL);
    if (!handle) {
        LOGI("Custom Vulkan driver load failed (%s): %s", driverSoPath.c_str(), dlerror());
        return false;
    }
    LOGI("Loaded custom Vulkan/Turnip driver: %s", driverSoPath.c_str());
    return true;
}

} // namespace voltswf
`,
    },
    {
      path: 'app/src/main/cpp/cpu_affinity.h',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'Linux sched_setaffinity helper to pin the emulation thread to prime/big cores.',
      content: `#pragma once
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
`,
    },
    {
      path: 'app/src/main/cpp/crash_trampoline.h',
      category: 'cpp-jni',
      language: 'cpp',
      summary: 'POSIX sigaction + siglongjmp trampoline isolating native SIGSEGV/SIGFPE faults.',
      content: `#pragma once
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
`,
    },
  ];
}
