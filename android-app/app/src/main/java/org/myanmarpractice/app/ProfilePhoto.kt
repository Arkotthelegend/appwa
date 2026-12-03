package org.myanmarpractice.app

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException

internal class InvalidProfilePhoto : IOException()

data class ProfilePhoto(val bitmap: Bitmap, val shared: Boolean = false, val version: String? = null)

private const val uploadSize = 512

internal suspend fun prepareProfilePhoto(resolver: ContentResolver, uri: Uri): ByteArray = withContext(Dispatchers.IO) {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw InvalidProfilePhoto()
    val shortestSide = minOf(bounds.outWidth, bounds.outHeight)
    val longestSide = maxOf(bounds.outWidth, bounds.outHeight)
    // Keep detail in the square crop while bounding allocations for panoramas.
    val sampleRatio = maxOf(shortestSide / uploadSize, longestSide / (uploadSize * 4), 1)
    val sample = BitmapFactory.Options().apply {
        inSampleSize = Integer.highestOneBit(sampleRatio)
    }
    val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, sample) }
        ?: throw InvalidProfilePhoto()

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
    val side = minOf(decoded.width, decoded.height)
    val square = Bitmap.createBitmap(decoded, (decoded.width - side) / 2, (decoded.height - side) / 2, side, side, transform, true)
    val size = minOf(side, uploadSize)
    val resized = Bitmap.createScaledBitmap(square, size, size, true)
    ByteArrayOutputStream().use { output ->
        if (!resized.compress(Bitmap.CompressFormat.JPEG, 88, output)) throw InvalidProfilePhoto()
        output.toByteArray()
    }
}
