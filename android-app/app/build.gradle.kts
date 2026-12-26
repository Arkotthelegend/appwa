import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.devtools.ksp")
    id("com.google.dagger.hilt.android")
}

fun setting(name: String, defaultValue: String = "") =
    providers.gradleProperty(name).orElse(providers.environmentVariable(name)).getOrElse(defaultValue)

val telemetryAvailable = setting("PRACTICE_FIREBASE_TELEMETRY", "false").toBooleanStrict()
if (telemetryAvailable) {
    apply(plugin = "com.google.gms.google-services")
    apply(plugin = "com.google.firebase.crashlytics")
}

val betaSigning = listOf("PRACTICE_BETA_KEYSTORE", "PRACTICE_BETA_STORE_PASSWORD", "PRACTICE_BETA_KEY_ALIAS", "PRACTICE_BETA_KEY_PASSWORD")
    .associateWith { setting(it) }
require(betaSigning.values.all(String::isBlank) || betaSigning.values.none(String::isBlank)) {
    "Supply all four beta signing settings together"
}

val releaseSigning = listOf("PRACTICE_RELEASE_KEYSTORE", "PRACTICE_RELEASE_STORE_PASSWORD", "PRACTICE_RELEASE_KEY_ALIAS", "PRACTICE_RELEASE_KEY_PASSWORD")
    .associateWith { setting(it) }
require(releaseSigning.values.all(String::isBlank) || releaseSigning.values.none(String::isBlank)) {
    "Supply all four release signing settings together"
}

fun baseUrl(name: String, defaultValue: String, debug: Boolean = false): String {
    val value = setting(name, defaultValue).trim().trimEnd('/') + "/"
    val uri = URI(value)
    val local = uri.host in setOf("localhost", "127.0.0.1", "10.0.2.2")
    require(uri.host != null && uri.userInfo == null && uri.query == null && uri.fragment == null &&
        uri.path == "/" && (uri.scheme == "https" || debug && local && uri.scheme == "http")) {
        name + " must be an HTTPS origin or an allowed debug loopback origin"
    }
    return value
}

fun buildConfigString(value: String): String {
    require(value.none { it == '"' || it == '\\' || it.isISOControl() }) { "Invalid BuildConfig value" }
    // Keep Kotlin consumers from inlining settings that can change between incremental builds.
    return "String.valueOf(\"$value\")"
}

android {
    namespace = "org.myanmarpractice.app"
    compileSdk { version = release(37) }
    defaultConfig {
        applicationId = "org.reedlearning.app"
        minSdk = 26
        targetSdk = 36
        versionCode = setting("PRACTICE_VERSION_CODE", "1").toInt().also { require(it > 0) }
        versionName = setting("PRACTICE_VERSION_NAME", "0.1.0")
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "FIREBASE_API_KEY", buildConfigString(setting("PRACTICE_FIREBASE_API_KEY").trim()))
        buildConfigField("String", "FIREBASE_PROJECT_ID", buildConfigString(setting("PRACTICE_FIREBASE_PROJECT_ID").trim()))
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", buildConfigString(setting("PRACTICE_GOOGLE_WEB_CLIENT_ID").trim()))
        buildConfigField("boolean", "FIREBASE_TELEMETRY_AVAILABLE", telemetryAvailable.toString())
        buildConfigField("boolean", "IN_APP_APK_UPDATE", "true")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    signingConfigs {
        if (betaSigning.values.none(String::isBlank)) {
            create("beta") {
                storeFile = file(betaSigning.getValue("PRACTICE_BETA_KEYSTORE"))
                storePassword = betaSigning.getValue("PRACTICE_BETA_STORE_PASSWORD")
                keyAlias = betaSigning.getValue("PRACTICE_BETA_KEY_ALIAS")
                keyPassword = betaSigning.getValue("PRACTICE_BETA_KEY_PASSWORD")
            }
        }
        if (releaseSigning.values.none(String::isBlank)) {
            create("release") {
                storeFile = file(releaseSigning.getValue("PRACTICE_RELEASE_KEYSTORE"))
                storePassword = releaseSigning.getValue("PRACTICE_RELEASE_STORE_PASSWORD")
                keyAlias = releaseSigning.getValue("PRACTICE_RELEASE_KEY_ALIAS")
                keyPassword = releaseSigning.getValue("PRACTICE_RELEASE_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("boolean", "KPAY_REFERENCE_SUBMISSION", "true")
            buildConfigField("String", "API_URL", buildConfigString(baseUrl("PRACTICE_API_DEBUG", "http://10.0.2.2:3000", debug = true)))
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
            buildConfigField("boolean", "KPAY_REFERENCE_SUBMISSION", "true")
            buildConfigField("String", "API_URL", buildConfigString(baseUrl("PRACTICE_API_RELEASE", "https://unconfigured.invalid")))
        }
        create("beta") {
            initWith(getByName("release"))
            versionNameSuffix = "-beta"
            matchingFallbacks += "release"
            signingConfig = signingConfigs.findByName("beta")
            buildConfigField("boolean", "KPAY_REFERENCE_SUBMISSION", "true")
            buildConfigField("String", "API_URL", buildConfigString(baseUrl("PRACTICE_API_BETA", "https://unconfigured.invalid")))
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    onVariants(selector().withBuildType("beta")) { variant ->
        variant.applicationId.set("org.myanmarpractice.app.beta")
    }
}

ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:34.7.0"))
    implementation("com.google.firebase:firebase-analytics")
    implementation("com.google.firebase:firebase-crashlytics")
    implementation(platform("androidx.compose:compose-bom:2026.02.01"))
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.9.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.navigation:navigation-compose:2.8.5")

    implementation("com.google.dagger:hilt-android:2.59.2")
    ksp("com.google.dagger:hilt-android-compiler:2.59.2")
    implementation("androidx.hilt:hilt-work:1.3.0")
    ksp("androidx.hilt:hilt-compiler:1.3.0")

    implementation("com.squareup.retrofit2:retrofit:3.0.0")
    implementation("com.squareup.retrofit2:converter-gson:3.0.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.room:room-runtime:2.8.4")
    ksp("androidx.room:room-compiler:2.8.4")
    implementation("androidx.work:work-runtime-ktx:2.11.0")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(platform("androidx.compose:compose-bom:2026.02.01"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.7.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
