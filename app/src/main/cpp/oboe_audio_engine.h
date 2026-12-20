#pragma once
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
