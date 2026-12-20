#include <android/log.h>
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
Java_org_voltswf_emulator_native_NativeEngine_nativeCreate(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeDestroy(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeAttachSurface(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeResizeSurface(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeLoadSwfBytes(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeTickAndRender(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeStartAudio(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeStopAudio(
    JNIEnv* /* env */,
    jobject /* thiz */,
    jlong ptr) {
    auto* session = reinterpret_cast<NativeSession*>(ptr);
    if (!session) return;
    session->audio.stop();
}

JNIEXPORT void JNICALL
Java_org_voltswf_emulator_native_NativeEngine_nativeSendInput(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeUpdateConfig(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeSaveSnapshot(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeLoadSnapshot(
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
Java_org_voltswf_emulator_native_NativeEngine_nativeGetTelemetryJson(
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
    return env->NewStringUTF("{\"fps\":0,\"frameTimeMs\":0,\"ramMb\":0,\"avmVersion\":\"Idle\",\"backendActive\":\"Stub\"}");
#endif
}

JNIEXPORT jstring JNICALL
Java_org_voltswf_emulator_native_NativeEngine_nativeDrainLogsJson(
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
