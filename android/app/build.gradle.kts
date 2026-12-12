plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.bremusic.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.bremusic.app"
        minSdk = 23
        targetSdk = 35
        versionCode = 5
        versionName = "1.2.1"

        // Change this URL if you redeploy Bre Music to another domain.
        buildConfigField("String", "BASE_URL", "\"https://bre-music.vercel.app/\"")
        // Automatically uses your GitHub repository when built in GitHub Actions (GITHUB_REPOSITORY=owner/repo),
        // or set UPDATE_REPO env var / replace fallback string for local Android Studio builds.
        val ghRepo = System.getenv("GITHUB_REPOSITORY") ?: System.getenv("UPDATE_REPO") ?: ""
        val updateUrl = if (ghRepo.isNotBlank()) "https://api.github.com/repos/$ghRepo/releases/latest" else ""
        buildConfigField("String", "UPDATE_CHECK_URL", "\"$updateUrl\"")
    }

    signingConfigs {
        create("release") {
            enableV1Signing = true
            enableV2Signing = true
            val ksPath = System.getenv("KEYSTORE_FILE") ?: ""
            if (ksPath.isNotBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("KEY_ALIAS") ?: ""
                keyPassword = System.getenv("KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            val relSigning = signingConfigs.findByName("release")
            if (relSigning?.storeFile != null) {
                signingConfig = relSigning
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.media:media:1.7.0")
}
