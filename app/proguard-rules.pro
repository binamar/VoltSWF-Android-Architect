# Preserve all JNI bridge methods
-keepclasseswithmembernames class * {
    native <methods>;
}

-keep class org.voltswf.emulator.native.NativeEngine { *; }
-keep class org.voltswf.emulator.model.** { *; }

# Keep kotlinx.serialization companions
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keep,includedescriptorclasses class org.voltswf.emulator.**$$serializer { *; }
