use std::sync::Arc;
use parking_lot::Mutex;

use ruffle_core::backend::audio::swf;
use ruffle_core::backend::audio::{
    AudioBackend, AudioMixer, AudioMixerProxy, DecodeError, RegisterError, SoundHandle,
    SoundInstanceHandle, SoundStreamInfo, SoundTransform,
};

/// Thread-safe handle shared between the Ruffle Player and C++20 Oboe real-time callback.
#[derive(Clone)]
pub struct OboeMixerHandle {
    mixer: Arc<Mutex<AudioMixer>>,
    pub sample_rate: u32,
    pub master_volume: f32,
    pub muted: bool,
    pub underrun_count: u64,
}

impl OboeMixerHandle {
    pub fn new(sample_rate: u32) -> Self {
        Self {
            mixer: Arc::new(Mutex::new(AudioMixer::new(2, sample_rate))),
            sample_rate,
            master_volume: 0.9,
            muted: false,
            underrun_count: 0,
        }
    }

    pub fn proxy(&self) -> AudioMixerProxy {
        self.mixer.lock().proxy()
    }

    /// Called directly from C++20 Oboe onAudioReady() with zero heap allocations.
    pub fn mix_stereo_f32(&mut self, out: &mut [f32]) {
        if self.muted {
            out.fill(0.0);
            return;
        }
        if let Some(mut mixer) = self.mixer.try_lock() {
            mixer.mix(out);
            let gain = self.master_volume.clamp(0.0, 1.0);
            if (gain - 1.0).abs() > 0.001 {
                for s in out.iter_mut() {
                    *s = (*s * gain).clamp(-1.0, 1.0);
                }
            }
        } else {
            self.underrun_count += 1;
            out.fill(0.0);
        }
    }
}

/// Real Ruffle AudioBackend delegating MP3/ADPCM/PCM decoding and mixing to Ruffle's AudioMixer.
pub struct AndroidAudioBackend {
    mixer: AudioMixerProxy,
    master_volume: f32,
}

impl AndroidAudioBackend {
    pub fn new(handle: &OboeMixerHandle) -> Self {
        Self {
            mixer: handle.proxy(),
            master_volume: handle.master_volume,
        }
    }
}

impl AudioBackend for AndroidAudioBackend {
    fn register_sound(&mut self, swf_sound: &swf::Sound) -> Result<SoundHandle, RegisterError> {
        self.mixer.register_sound(swf_sound)
    }

    fn preload_sound_stream_head(
        &mut self,
        stream_info: &SoundStreamInfo,
    ) -> Option<SoundHandle> {
        self.mixer.preload_sound_stream_head(stream_info)
    }

    fn preload_sound_stream_block(&mut self, handle: SoundHandle, data: &[u8]) {
        self.mixer.preload_sound_stream_block(handle, data);
    }

    fn preload_sound_stream_end(&mut self, handle: SoundHandle) {
        self.mixer.preload_sound_stream_end(handle);
    }

    fn start_sound(
        &mut self,
        sound: SoundHandle,
        settings: &swf::SoundInfo,
    ) -> Result<SoundInstanceHandle, DecodeError> {
        self.mixer.start_sound(sound, settings)
    }

    fn start_stream(
        &mut self,
        stream_handle: Option<SoundHandle>,
        stream_info: &SoundStreamInfo,
    ) -> Result<SoundInstanceHandle, DecodeError> {
        self.mixer.start_stream(stream_handle, stream_info)
    }

    fn stop_sound(&mut self, sound: SoundInstanceHandle) {
        self.mixer.stop_sound(sound);
    }

    fn stop_all_sounds(&mut self) {
        self.mixer.stop_all_sounds();
    }

    fn get_sound_position(&self, instance: SoundInstanceHandle) -> Option<f64> {
        self.mixer.get_sound_position(instance)
    }

    fn get_sound_duration(&self, sound: SoundHandle) -> Option<f64> {
        self.mixer.get_sound_duration(sound)
    }

    fn get_sound_size(&self, sound: SoundHandle) -> Option<u32> {
        self.mixer.get_sound_size(sound)
    }

    fn get_sound_format(&self, sound: SoundHandle) -> Option<&swf::SoundFormat> {
        self.mixer.get_sound_format(sound)
    }

    fn set_sound_transform(&mut self, instance: SoundInstanceHandle, transform: SoundTransform) {
        self.mixer.set_sound_transform(instance, transform);
    }

    fn get_volume(&self) -> f32 {
        self.master_volume
    }

    fn set_volume(&mut self, volume: f32) {
        self.master_volume = volume.clamp(0.0, 1.0);
        self.mixer.set_volume(self.master_volume);
    }

    fn play(&mut self) {
        self.mixer.play();
    }

    fn pause(&mut self) {
        self.mixer.pause();
    }
}
