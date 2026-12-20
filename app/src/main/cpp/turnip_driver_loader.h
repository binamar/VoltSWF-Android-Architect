#pragma once
#include <string>

namespace voltswf {
bool try_preload_custom_vulkan_driver(const std::string& driverSoPath);
}
