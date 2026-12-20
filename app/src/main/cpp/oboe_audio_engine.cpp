#include "oboe_audio_engine.h"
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
