package org.myanmarpractice.app

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import androidx.hilt.work.HiltWorkerFactory
import androidx.room.Room
import androidx.work.Configuration
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.google.gson.Gson
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.HiltAndroidApp
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@HiltAndroidApp
class PracticeApplication : Application(), Configuration.Provider {
    @Inject lateinit var workerFactory: HiltWorkerFactory
    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder().setWorkerFactory(workerFactory).build()

    override fun onCreate() {
        super.onCreate()
        val prune = PeriodicWorkRequestBuilder<CachePruneWorker>(1, TimeUnit.DAYS).build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork("prune-question-cache", ExistingPeriodicWorkPolicy.KEEP, prune)
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            FormulaViewPool.clear()
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        FormulaViewPool.clear()
    }
}

@Module
@InstallIn(SingletonComponent::class)
object Dependencies {
    @Provides @Singleton fun gson(): Gson = Gson()

    @Provides @Singleton fun client(): OkHttpClient = OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(75, TimeUnit.SECONDS)
        .callTimeout(85, TimeUnit.SECONDS)
        .addInterceptor { chain ->
            val request = chain.request()
            val isApi = request.url.toString().startsWith(BuildConfig.API_URL)
            val next = if (isApi) {
                request.newBuilder()
                    .header("X-Reed-Distribution", if (BuildConfig.KPAY_REFERENCE_SUBMISSION) "beta" else "play")
                    .build()
            } else request
            val activeExam = next.url.encodedPath.startsWith("/v1/exams/")
            if (activeExam) chain.withConnectTimeout(10, TimeUnit.SECONDS).withReadTimeout(20, TimeUnit.SECONDS).proceed(next)
            else chain.proceed(next)
        }
        .build()

    @Provides @Singleton
    fun practiceApi(client: OkHttpClient, gson: Gson): PracticeApi =
        retrofit(BuildConfig.API_URL, client, gson).create(PracticeApi::class.java)

    @Provides @Singleton
    fun offlineApi(client: OkHttpClient, gson: Gson): OfflineApi =
        retrofit(BuildConfig.API_URL, client, gson).create(OfflineApi::class.java)

    @Provides @Singleton
    fun competitionApi(client: OkHttpClient, gson: Gson): CompetitionApi =
        retrofit(BuildConfig.API_URL, client, gson).create(CompetitionApi::class.java)

    @Provides @Singleton
    fun authApi(client: OkHttpClient, gson: Gson): AuthApi =
        retrofit("https://identitytoolkit.googleapis.com/", client, gson).create(AuthApi::class.java)

    @Provides @Singleton
    fun database(@ApplicationContext context: Context): LocalDatabase =
        Room.databaseBuilder(context, LocalDatabase::class.java, "practice.db").build()

    private fun retrofit(url: String, client: OkHttpClient, gson: Gson): Retrofit = Retrofit.Builder()
        .baseUrl(url).client(client).addConverterFactory(GsonConverterFactory.create(gson)).build()
}
