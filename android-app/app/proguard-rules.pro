# Keep generic signatures, annotations, and line numbers for Gson, Retrofit, Room, Hilt, and Crashlytics.
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Preserve Reed data classes and enums used by Gson / Retrofit reflection.
# Many DTOs in org.myanmarpractice.app omit @SerializedName and rely on Kotlin field names.
-keep class org.myanmarpractice.app.** {
    @com.google.gson.annotations.SerializedName <fields>;
}
-keepclassmembers,allowobfuscation class org.myanmarpractice.app.** {
    <init>(...);
}
-keep class kotlin.Metadata { *; }
-keep @androidx.room.Entity class org.myanmarpractice.app.** { *; }
-keep @androidx.room.Dao interface org.myanmarpractice.app.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }

# Keep all top-level Retrofit/Gson DTOs and enums in org.myanmarpractice.app
# so field names match the backend JSON contracts without renaming.
-keepnames class org.myanmarpractice.app.Account
-keepclassmembers class org.myanmarpractice.app.* {
    !static !transient <fields>;
}
-keepclassmembers enum org.myanmarpractice.app.** {
    public static **[] values();
    public static ** valueOf(java.lang.String);
    public static final <fields>;
}

# Retrofit service interfaces
-keep interface org.myanmarpractice.app.PracticeApi { *; }
-keep interface org.myanmarpractice.app.AuthApi { *; }
-keep interface org.myanmarpractice.app.OfflineApi { *; }
-keep interface org.myanmarpractice.app.CompetitionApi { *; }
-keepattributes MethodParameters

# Keep Hilt/WorkManager workers constructed via reflection
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep @androidx.hilt.work.HiltWorker class * { *; }

# Retrofit / OkHttp optional platform classes
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn retrofit2.**
-dontwarn javax.annotation.**
-dontwarn com.google.errorprone.annotations.**
