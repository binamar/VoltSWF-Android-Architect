import { ProjectFile, ProjectMetadata } from '../../types/project';

export function generateGradleAndManifest(meta: ProjectMetadata): ProjectFile[] {
  const abiList = meta.abis.map((a) => `"${a}"`).join(', ');
  const pkg = meta.packageName;

  return [
    {
      path: 'settings.gradle.kts',
      category: 'build-config',
      language: 'gradle',
      summary: 'Gradle project definition and repository resolution.',
      content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${meta.appName}"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      category: 'build-config',
      language: 'gradle',
      summary: 'Top-level Gradle plugins (AGP, Kotlin, Compose Compiler, Serialization).',
      content: `plugins {
    id("com.android.application") version "8.8.0" apply false
    id("org.jetbrains.kotlin.android") version "2.1.0" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.0" apply false
    id("org.jetbrains.kotlin.plugin.serialization") version "2.1.0" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      category: 'build-config',
      language: 'toml',
      summary: 'JVM memory tuning, AndroidX flags, and parallel build configuration.',
      content: `org.gradle.jvmargs=-Xmx4096m -Dfile.encoding=UTF-8 -XX:+UseParallelGC
org.gradle.parallel=true
org.gradle.caching=true
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
`,
    },
    {
      path: 'app/build.gradle.kts',
      category: 'build-config',
      language: 'gradle',
      summary: 'App module build config: NDK CMake, cargo-ndk pre-build task, Oboe prefab, Compose.',
      content: `import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val keystorePropsFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) {
        keystorePropsFile.inputStream().use { load(it) }
    }
}

android {
    namespace = "${pkg}"
    compileSdk = ${meta.compileSdk}
    ndkVersion = "${meta.ndkVersion}"

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = ${meta.minSdk}
        targetSdk = ${meta.targetSdk}
        // Increment CI builds so each published APK remains installable as an upgrade.
        versionCode = ${meta.versionCode} + (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 0)
        versionName = "${meta.versionName}"

        ndk {
            abiFilters += listOf(${abiList})
        }

        externalNativeBuild {
            cmake {
                cppFlags += listOf("-std=c++20", "-O3", "-fvisibility=hidden", "-fno-exceptions")
                arguments += listOf(
                    "-DANDROID_STL=c++_shared",
                    "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON"
                )
            }
        }
    }

    signingConfigs {
        create("release") {
            val storePath = keystoreProps.getProperty("storeFile") ?: System.getenv("VOLTSWF_KEYSTORE")
            if (!storePath.isNullOrBlank() && file(storePath).exists()) {
                storeFile = file(storePath)
                storePassword = keystoreProps.getProperty("storePassword") ?: System.getenv("VOLTSWF_STORE_PASSWORD")
                keyAlias = keystoreProps.getProperty("keyAlias") ?: System.getenv("VOLTSWF_KEY_ALIAS")
                keyPassword = keystoreProps.getProperty("keyPassword") ?: System.getenv("VOLTSWF_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
            isJniDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        prefab = true
        buildConfig = true
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = false
            keepDebugSymbols += listOf("**/*voltswf*.so")
        }
        resources {
            excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
        }
    }
}

// Automatically compile Rust native core via cargo-ndk before CMake links
val buildRustCore = tasks.register<Exec>("buildRustCore") {
    workingDir = rootProject.file(".")
    commandLine("bash", "scripts/build-native.sh")
    onlyIf { file("\${rootDir}/scripts/build-native.sh").exists() && System.getenv("SKIP_RUST_BUILD") != "1" }
}

tasks.matching { it.name.startsWith("configureCMake") || it.name.startsWith("merge") && it.name.endsWith("JniLibFolders") }
    .configureEach {
        dependsOn(buildRustCore)
    }

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.navigation:navigation-compose:2.8.5")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Low-latency Android audio engine (AAudio / OpenSL ES wrapper) via Prefab
    implementation("com.google.oboe:oboe:1.9.3")

    debugImplementation("androidx.compose.ui:ui-tooling")
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      category: 'build-config',
      language: 'toml',
      summary: 'Keep JNI signatures, Kotlin serialization models, and native entry points.',
      content: `# Preserve all JNI bridge methods
-keepclasseswithmembernames class * {
    native <methods>;
}

-keep class ${pkg}.native.NativeEngine { *; }
-keep class ${pkg}.model.** { *; }

# Keep kotlinx.serialization companions
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keep,includedescriptorclasses class ${pkg}.**$$serializer { *; }
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      category: 'manifest-res',
      language: 'xml',
      summary: 'Declares isolated :emulator process, Vulkan/GLES features, SAF file intents, and FileProvider.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Graphics hardware capability declarations -->
    <uses-feature android:name="android.hardware.vulkan.level" android:version="0" android:required="false" />
    <uses-feature android:name="android.hardware.vulkan.version" android:version="0x401000" android:required="false" />
    <uses-feature android:glEsVersion="0x00030002" android:required="false" />
    <uses-feature android:name="android.hardware.gamepad" android:required="false" />
    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />

    <!-- Optional vibration for virtual control haptic feedback -->
    <uses-permission android:name="android.permission.VIBRATE" />

    <!-- No INTERNET permission requested: 100% offline standalone emulator -->

    <application
        android:name=".VoltSwfApp"
        android:allowBackup="true"
        android:fullBackupContent="@xml/backup_rules"
        android:extractNativeLibs="false"
        android:hardwareAccelerated="true"
        android:icon="@android:drawable/sym_def_app_icon"
        android:label="@string/app_name"
        android:largeHeap="true"
        android:supportsRtl="true"
        android:theme="@style/Theme.VoltSWF"
        tools:targetApi="${meta.targetSdk}">

        <activity
            android:name=".ui.MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Direct file-open intent support for .swf and .spl -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:mimeType="application/x-shockwave-flash" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:host="*" android:pathPattern=".*\\\\.swf" />
                <data android:scheme="content" android:host="*" android:pathPattern=".*\\\\.spl" />
            </intent-filter>
        </activity>

        <!-- Isolated emulator process so a crashing SWF never kills the launcher UI -->
        <activity
            android:name=".emulator.EmulatorActivity"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboard|keyboardHidden|navigation|uiMode"
            android:exported="false"
            android:launchMode="singleTask"
            android:process=":emulator"
            android:screenOrientation="sensorLandscape"
            android:theme="@style/Theme.VoltSWF.Fullscreen" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      category: 'manifest-res',
      language: 'xml',
      summary: 'Localized application display strings.',
      content: `<resources>
    <string name="app_name">${meta.appName}</string>
    <string name="emulator_channel_name">VoltSWF Runtime</string>
    <string name="crash_recovery_title">SWF Execution Halted</string>
    <string name="crash_recovery_desc">The isolated runtime caught a fatal fault. Library and saves remain intact.</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      category: 'manifest-res',
      language: 'xml',
      summary: 'Base dark Material 3 window themes and cutout-aware fullscreen style.',
      content: `<resources>
    <style name="Theme.VoltSWF" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowBackground">#0B0E14</item>
        <item name="android:statusBarColor">#0B0E14</item>
        <item name="android:navigationBarColor">#0B0E14</item>
    </style>

    <style name="Theme.VoltSWF.Fullscreen" parent="Theme.VoltSWF">
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:windowBackground">#000000</item>
    </style>
</resources>
`,
    },
    {
      path: 'app/src/main/res/xml/file_paths.xml',
      category: 'manifest-res',
      language: 'xml',
      summary: 'FileProvider paths for exporting .sol saves, snapshots, and control profiles.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <files-path name="saves" path="sol_saves/" />
    <files-path name="profiles" path="control_profiles/" />
    <cache-path name="exports" path="exports/" />
</paths>
`,
    },
    {
      path: 'app/src/main/res/xml/backup_rules.xml',
      category: 'manifest-res',
      language: 'xml',
      summary: 'Auto-backup rules preserving .sol saves, per-game configs, and control layouts.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    <include domain="file" path="sol_saves/" />
    <include domain="file" path="configs/" />
    <include domain="file" path="control_profiles/" />
</full-backup-content>
`,
    },
  ];
}
