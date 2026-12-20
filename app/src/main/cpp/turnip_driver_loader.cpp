#include "turnip_driver_loader.h"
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
