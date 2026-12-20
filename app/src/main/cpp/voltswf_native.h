#pragma once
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
