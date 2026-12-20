cmake_minimum_required(VERSION 3.22.1)
project(voltswf_jni LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(oboe REQUIRED CONFIG)

# Import the Rust static library built by scripts/build-native.sh
set(RUST_LIB_PATH "${CMAKE_CURRENT_SOURCE_DIR}/../jniLibs/${ANDROID_ABI}/libvoltswf_core.a")
if(EXISTS "${RUST_LIB_PATH}")
    add_library(voltswf_core STATIC IMPORTED)
    set_target_properties(voltswf_core PROPERTIES IMPORTED_LOCATION "${RUST_LIB_PATH}")
    set(HAS_RUST_CORE ON)
else()
    message(WARNING "Rust libvoltswf_core.a not found for ${ANDROID_ABI}; run scripts/build-native.sh first.")
    set(HAS_RUST_CORE OFF)
endif()

add_library(voltswf_jni SHARED
    voltswf_jni.cpp
    oboe_audio_engine.cpp
    turnip_driver_loader.cpp
)

target_include_directories(voltswf_jni PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})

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
