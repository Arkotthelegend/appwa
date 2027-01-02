package org.myanmarpractice.app

import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

internal class InvalidCompetitionImage : IOException()

data class PreparedAnswerImage(
    val id: String = UUID.randomUUID().toString(),
    val bytes: ByteArray,
    val mimeType: String,
    val fileName: String,
    val preview: Bitmap,
    val sizeKb: Int,
)

private const val maxAnswerEdgePx = 1600
private const val maxPreviewEdgePx = 640
private const val targetCompressedBytes = 450 * 1024
private const val hardMaxCompressedBytes = 900 * 1024
private const val captureSubdir = "competition_captures"
private const val staleCaptureMaxAgeMs = 24L * 60L * 60L * 1000L

internal fun pruneStaleCompetitionCaptures(
    cacheDir: File,
    maxAgeMs: Long = staleCaptureMaxAgeMs,
    nowMs: Long = System.currentTimeMillis(),
) {
    val directory = File(cacheDir, captureSubdir)
    if (!directory.isDirectory) return
    runCatching {
        directory.listFiles()?.forEach { file ->
            if (file.isFile && nowMs - file.lastModified() >= maxAgeMs) {
                runCatching { file.delete() }
            }
        }
    }
}

internal fun deleteCompetitionCaptureFile(context: Context, uri: Uri) {
    runCatching {
        val fileName = uri.lastPathSegment?.substringAfterLast('/') ?: return
        if (!fileName.startsWith("capture_")) return
        val directory = File(context.cacheDir, captureSubdir).canonicalFile
        val target = File(directory, fileName).canonicalFile
        if (target.parentFile == directory && target.isFile) {
            target.delete()
        }
    }
}

internal fun createCompetitionCaptureUri(context: Context): Uri {
    pruneStaleCompetitionCaptures(context.cacheDir)
    val directory = File(context.cacheDir, captureSubdir).apply { mkdirs() }
    val file = File(directory, "capture_${UUID.randomUUID()}.jpg")
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
}

internal suspend fun prepareCustomCompetitionImage(
    resolver: ContentResolver,
    uri: Uri,
): PreparedAnswerImage = withContext(Dispatchers.IO) {
    var decoded: Bitmap? = null
    var oriented: Bitmap? = null
    var scaled: Bitmap? = null
    var preview: Bitmap? = null
    try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw InvalidCompetitionImage()

        val longestSide = max(bounds.outWidth, bounds.outHeight)
        val sampleRatio = max(longestSide / maxAnswerEdgePx, 1)
        val sample = BitmapFactory.Options().apply {
            inSampleSize = Integer.highestOneBit(sampleRatio)
        }
        val raw = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, sample) }
            ?: throw InvalidCompetitionImage()
        decoded = raw

        val orientation = try {
            resolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            } ?: ExifInterface.ORIENTATION_NORMAL
        } catch (_: IOException) {
            ExifInterface.ORIENTATION_NORMAL
        } catch (_: RuntimeException) {
            ExifInterface.ORIENTATION_NORMAL
        } catch (_: SecurityException) {
            ExifInterface.ORIENTATION_NORMAL
        }

        val transform = Matrix().apply {
            when (orientation) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> setScale(-1f, 1f)
                ExifInterface.ORIENTATION_ROTATE_180 -> setRotate(180f)
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> setScale(1f, -1f)
                ExifInterface.ORIENTATION_TRANSPOSE -> { setRotate(90f); postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_90 -> setRotate(90f)
                ExifInterface.ORIENTATION_TRANSVERSE -> { setRotate(-90f); postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_270 -> setRotate(-90f)
            }
        }

        // Preserve full aspect ratio so essays, letters, and drawings are never cropped.
        val upright = if (!transform.isIdentity) {
            Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, transform, true).also {
                if (it !== raw && !raw.isRecycled) raw.recycle()
            }
        } else raw
        decoded = null
        oriented = upright

        val maxDim = max(upright.width, upright.height)
        val resized = if (maxDim > maxAnswerEdgePx) {
            val factor = maxAnswerEdgePx.toFloat() / maxDim
            val targetW = max(1, (upright.width * factor).roundToInt())
            val targetH = max(1, (upright.height * factor).roundToInt())
            Bitmap.createScaledBitmap(upright, targetW, targetH, true).also {
                if (it !== upright && !upright.isRecycled) upright.recycle()
            }
        } else upright
        oriented = null
        scaled = resized

        val useWebp = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        val format = if (useWebp) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.JPEG
        val mimeType = if (useWebp) "image/webp" else "image/jpeg"
        val extension = if (useWebp) "webp" else "jpg"

        var compressed: ByteArray? = null
        for (quality in listOf(82, 72, 62, 52)) {
            val output = ByteArrayOutputStream()
            if (!resized.compress(format, quality, output)) throw InvalidCompetitionImage()
            val candidate = output.toByteArray()
            compressed = candidate
            if (candidate.size <= targetCompressedBytes) break
        }
        val bytes = compressed ?: throw InvalidCompetitionImage()
        if (bytes.isEmpty() || bytes.size > hardMaxCompressedBytes) {
            throw InvalidCompetitionImage()
        }

        val previewMax = max(resized.width, resized.height)
        val previewBitmap = if (previewMax > maxPreviewEdgePx) {
            val factor = maxPreviewEdgePx.toFloat() / previewMax
            val targetW = max(1, (resized.width * factor).roundToInt())
            val targetH = max(1, (resized.height * factor).roundToInt())
            Bitmap.createScaledBitmap(resized, targetW, targetH, true).also {
                if (it !== resized && !resized.isRecycled) resized.recycle()
            }
        } else resized
        scaled = null
        preview = previewBitmap

        val result = PreparedAnswerImage(
            bytes = bytes,
            mimeType = mimeType,
            fileName = "answer_${System.currentTimeMillis()}.$extension",
            preview = previewBitmap,
            sizeKb = max(1, (bytes.size + 512) / 1024),
        )
        preview = null
        result
    } catch (_: OutOfMemoryError) {
        decoded?.let { if (!it.isRecycled) it.recycle() }
        oriented?.let { if (!it.isRecycled) it.recycle() }
        scaled?.let { if (!it.isRecycled) it.recycle() }
        preview?.let { if (!it.isRecycled) it.recycle() }
        throw InvalidCompetitionImage()
    } catch (_: IllegalArgumentException) {
        decoded?.let { if (!it.isRecycled) it.recycle() }
        oriented?.let { if (!it.isRecycled) it.recycle() }
        scaled?.let { if (!it.isRecycled) it.recycle() }
        preview?.let { if (!it.isRecycled) it.recycle() }
        throw InvalidCompetitionImage()
    } catch (_: SecurityException) {
        decoded?.let { if (!it.isRecycled) it.recycle() }
        oriented?.let { if (!it.isRecycled) it.recycle() }
        scaled?.let { if (!it.isRecycled) it.recycle() }
        preview?.let { if (!it.isRecycled) it.recycle() }
        throw InvalidCompetitionImage()
    } catch (error: IOException) {
        decoded?.let { if (!it.isRecycled) it.recycle() }
        oriented?.let { if (!it.isRecycled) it.recycle() }
        scaled?.let { if (!it.isRecycled) it.recycle() }
        preview?.let { if (!it.isRecycled) it.recycle() }
        throw error
    }
}
