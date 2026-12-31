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

internal fun createCompetitionCaptureUri(context: Context): Uri {
    val directory = File(context.cacheDir, "competition_captures").apply { mkdirs() }
    val file = File(directory, "capture_${UUID.randomUUID()}.jpg")
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
}

internal suspend fun prepareCustomCompetitionImage(
    resolver: ContentResolver,
    uri: Uri,
): PreparedAnswerImage = withContext(Dispatchers.IO) {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw InvalidCompetitionImage()

    val longestSide = max(bounds.outWidth, bounds.outHeight)
    val sampleRatio = max(longestSide / maxAnswerEdgePx, 1)
    val sample = BitmapFactory.Options().apply {
        inSampleSize = Integer.highestOneBit(sampleRatio)
    }
    val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, sample) }
        ?: throw InvalidCompetitionImage()

    val orientation = try {
        resolver.openInputStream(uri)?.use {
            ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        } ?: ExifInterface.ORIENTATION_NORMAL
    } catch (_: IOException) {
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
    val oriented = if (!transform.isIdentity) {
        Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, transform, true).also {
            if (it !== decoded) decoded.recycle()
        }
    } else decoded

    val maxDim = max(oriented.width, oriented.height)
    val scaled = if (maxDim > maxAnswerEdgePx) {
        val factor = maxAnswerEdgePx.toFloat() / maxDim
        val targetW = max(1, (oriented.width * factor).roundToInt())
        val targetH = max(1, (oriented.height * factor).roundToInt())
        Bitmap.createScaledBitmap(oriented, targetW, targetH, true).also {
            if (it !== oriented) oriented.recycle()
        }
    } else oriented

    val useWebp = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
    val format = if (useWebp) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.JPEG
    val mimeType = if (useWebp) "image/webp" else "image/jpeg"
    val extension = if (useWebp) "webp" else "jpg"

    var compressed: ByteArray? = null
    for (quality in listOf(82, 72, 62, 52)) {
        val output = ByteArrayOutputStream()
        if (!scaled.compress(format, quality, output)) throw InvalidCompetitionImage()
        val candidate = output.toByteArray()
        compressed = candidate
        if (candidate.size <= targetCompressedBytes) break
    }
    val bytes = compressed ?: throw InvalidCompetitionImage()
    if (bytes.isEmpty() || bytes.size > hardMaxCompressedBytes) {
        scaled.recycle()
        throw InvalidCompetitionImage()
    }

    val previewMax = max(scaled.width, scaled.height)
    val preview = if (previewMax > maxPreviewEdgePx) {
        val factor = maxPreviewEdgePx.toFloat() / previewMax
        val targetW = max(1, (scaled.width * factor).roundToInt())
        val targetH = max(1, (scaled.height * factor).roundToInt())
        Bitmap.createScaledBitmap(scaled, targetW, targetH, true).also {
            if (it !== scaled) scaled.recycle()
        }
    } else scaled

    PreparedAnswerImage(
        bytes = bytes,
        mimeType = mimeType,
        fileName = "answer_${System.currentTimeMillis()}.$extension",
        preview = preview,
        sizeKb = max(1, (bytes.size + 512) / 1024),
    )
}
