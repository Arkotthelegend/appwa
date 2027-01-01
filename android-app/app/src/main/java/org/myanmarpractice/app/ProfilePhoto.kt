package org.myanmarpractice.app

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import kotlin.math.roundToInt

internal class InvalidProfilePhoto : IOException()

data class ProfilePhoto(val bitmap: Bitmap, val shared: Boolean = false, val version: String? = null)

data class ProfilePhotoCrop(
    val centerX: Float = 0.5f,
    val centerY: Float = 0.5f,
    val zoom: Float = 1f,
)

internal data class SquareCropBounds(val left: Int, val top: Int, val size: Int)

private const val uploadSize = 512
private const val cropPreviewMaxSize = 1536
internal const val profilePhotoMinZoom = 1f
internal const val profilePhotoMaxZoom = 5f

internal fun computeSquareCropBounds(width: Int, height: Int, crop: ProfilePhotoCrop): SquareCropBounds {
    require(width > 0 && height > 0) { "Image dimensions must be positive" }
    val zoom = crop.zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val baseSide = minOf(width, height).toFloat()
    val size = (baseSide / zoom).roundToInt().coerceIn(1, minOf(width, height))
    val maxLeft = (width - size).coerceAtLeast(0)
    val maxTop = (height - size).coerceAtLeast(0)
    val targetLeft = (crop.centerX.coerceIn(0f, 1f) * width - size / 2f).roundToInt()
    val targetTop = (crop.centerY.coerceIn(0f, 1f) * height - size / 2f).roundToInt()
    return SquareCropBounds(
        left = targetLeft.coerceIn(0, maxLeft),
        top = targetTop.coerceIn(0, maxTop),
        size = size,
    )
}

internal suspend fun loadProfilePhotoForCrop(resolver: ContentResolver, uri: Uri): Bitmap = withContext(Dispatchers.IO) {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw InvalidProfilePhoto()
    val longestSide = maxOf(bounds.outWidth, bounds.outHeight)
    val sampleRatio = maxOf(longestSide / cropPreviewMaxSize, 1)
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
    val upright = if (transform.isIdentity) decoded else Bitmap.createBitmap(
        decoded, 0, 0, decoded.width, decoded.height, transform, true,
    )
    if (upright !== decoded && !decoded.isRecycled) decoded.recycle()
    val maxSide = maxOf(upright.width, upright.height)
    if (maxSide <= cropPreviewMaxSize) return@withContext upright
    val scale = cropPreviewMaxSize.toFloat() / maxSide
    val scaledW = (upright.width * scale).roundToInt().coerceAtLeast(1)
    val scaledH = (upright.height * scale).roundToInt().coerceAtLeast(1)
    val scaled = Bitmap.createScaledBitmap(upright, scaledW, scaledH, true)
    if (scaled !== upright && !upright.isRecycled) upright.recycle()
    scaled
}

internal suspend fun encodeCroppedProfilePhoto(source: Bitmap, crop: ProfilePhotoCrop): ByteArray = withContext(Dispatchers.IO) {
    if (source.isRecycled || source.width <= 0 || source.height <= 0) throw InvalidProfilePhoto()
    val bounds = computeSquareCropBounds(source.width, source.height, crop)
    val cropped = Bitmap.createBitmap(source, bounds.left, bounds.top, bounds.size, bounds.size)
    val size = minOf(bounds.size, uploadSize)
    val resized = if (cropped.width == size && cropped.height == size) cropped else Bitmap.createScaledBitmap(cropped, size, size, true)
    try {
        ByteArrayOutputStream().use { output ->
            if (!resized.compress(Bitmap.CompressFormat.JPEG, 88, output)) throw InvalidProfilePhoto()
            output.toByteArray()
        }
    } finally {
        if (resized !== cropped && resized !== source && !resized.isRecycled) resized.recycle()
        if (cropped !== source && !cropped.isRecycled) cropped.recycle()
    }
}

internal suspend fun prepareProfilePhoto(resolver: ContentResolver, uri: Uri): ByteArray {
    val source = loadProfilePhotoForCrop(resolver, uri)
    return try {
        encodeCroppedProfilePhoto(source, ProfilePhotoCrop())
    } finally {
        if (!source.isRecycled) source.recycle()
    }
}

@Composable
internal fun ProfilePhotoCropDialog(
    bitmap: Bitmap,
    busy: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (ProfilePhotoCrop) -> Unit,
) {
    val imageBitmap = remember(bitmap) { bitmap.asImageBitmap() }
    val imgW = bitmap.width.toFloat().coerceAtLeast(1f)
    val imgH = bitmap.height.toFloat().coerceAtLeast(1f)
    val baseSide = minOf(imgW, imgH)

    var zoom by remember(bitmap) { mutableFloatStateOf(1f) }
    var offsetX by remember(bitmap) { mutableFloatStateOf(0f) }
    var offsetY by remember(bitmap) { mutableFloatStateOf(0f) }

    fun clampOffsets(rawX: Float, rawY: Float, currentZoom: Float, viewportPx: Float): Pair<Float, Float> {
        val baseScale = viewportPx / baseSide
        val dispW = imgW * baseScale * currentZoom
        val dispH = imgH * baseScale * currentZoom
        val maxX = ((dispW - viewportPx) / 2f).coerceAtLeast(0f)
        val maxY = ((dispH - viewportPx) / 2f).coerceAtLeast(0f)
        return rawX.coerceIn(-maxX, maxX) to rawY.coerceIn(-maxY, maxY)
    }

    var lastViewportPx by remember(bitmap) { mutableFloatStateOf(0f) }

    StudyDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(stringResource(R.string.crop_profile_photo_title)) },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    stringResource(R.string.crop_profile_photo_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxWidth()
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.Black),
                    contentAlignment = Alignment.Center,
                ) {
                    val density = LocalDensity.current
                    val viewportPx = with(density) { maxWidth.toPx() }.coerceAtLeast(1f)
                    lastViewportPx = viewportPx
                    val baseScale = viewportPx / baseSide
                    val dispW = imgW * baseScale
                    val dispH = imgH * baseScale
                    val dispWDp = with(density) { dispW.toDp() }
                    val dispHDp = with(density) { dispH.toDp() }

                    Image(
                        bitmap = imageBitmap,
                        contentDescription = stringResource(R.string.profile_photo),
                        contentScale = ContentScale.FillBounds,
                        modifier = Modifier
                            .size(dispWDp, dispHDp)
                            .pointerInput(bitmap, viewportPx, busy) {
                                if (busy) return@pointerInput
                                detectTransformGestures { _, pan, gestureZoom, _ ->
                                    val nextZoom = (zoom * gestureZoom).coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
                                    val scaleRatio = if (zoom > 0f) nextZoom / zoom else 1f
                                    val (clampedX, clampedY) = clampOffsets(
                                        offsetX * scaleRatio + pan.x,
                                        offsetY * scaleRatio + pan.y,
                                        nextZoom,
                                        viewportPx,
                                    )
                                    zoom = nextZoom
                                    offsetX = clampedX
                                    offsetY = clampedY
                                }
                            }
                            .graphicsLayer {
                                scaleX = zoom
                                scaleY = zoom
                                translationX = offsetX
                                translationY = offsetY
                            },
                    )

                    Canvas(
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen),
                    ) {
                        val radius = size.minDimension / 2f
                        val center = Offset(size.width / 2f, size.height / 2f)
                        drawRect(color = Color.Black.copy(alpha = 0.56f))
                        drawCircle(color = Color.Transparent, radius = radius, center = center, blendMode = BlendMode.Clear)
                        // Subtle 3x3 rule-of-thirds guides inside the crop square
                        val guideColor = Color.White.copy(alpha = 0.25f)
                        val thirdW = size.width / 3f
                        val thirdH = size.height / 3f
                        drawLine(guideColor, Offset(thirdW, 0f), Offset(thirdW, size.height), strokeWidth = 1.dp.toPx())
                        drawLine(guideColor, Offset(thirdW * 2f, 0f), Offset(thirdW * 2f, size.height), strokeWidth = 1.dp.toPx())
                        drawLine(guideColor, Offset(0f, thirdH), Offset(size.width, thirdH), strokeWidth = 1.dp.toPx())
                        drawLine(guideColor, Offset(0f, thirdH * 2f), Offset(size.width, thirdH * 2f), strokeWidth = 1.dp.toPx())
                        drawCircle(
                            color = Color.White.copy(alpha = 0.92f),
                            radius = radius - 1.dp.toPx(),
                            center = center,
                            style = Stroke(width = 2.dp.toPx()),
                        )
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        stringResource(R.string.crop_zoom),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Slider(
                        value = zoom,
                        onValueChange = { next ->
                            val clampedZoom = next.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
                            val ratio = if (zoom > 0f) clampedZoom / zoom else 1f
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            val (cx, cy) = clampOffsets(offsetX * ratio, offsetY * ratio, clampedZoom, vp)
                            zoom = clampedZoom
                            offsetX = cx
                            offsetY = cy
                        },
                        valueRange = profilePhotoMinZoom..profilePhotoMaxZoom,
                        enabled = !busy,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(
                        enabled = !busy && (zoom != 1f || offsetX != 0f || offsetY != 0f),
                        onClick = {
                            zoom = 1f
                            offsetX = 0f
                            offsetY = 0f
                        },
                    ) {
                        Text(stringResource(R.string.crop_reset))
                    }
                }
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 2.dp))
            }
        },
        confirmButton = {
            TextButton(
                enabled = !busy,
                onClick = {
                    val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                    val baseScale = vp / baseSide
                    val dispW = imgW * baseScale * zoom
                    val dispH = imgH * baseScale * zoom
                    val crop = ProfilePhotoCrop(
                        centerX = (0.5f - offsetX / dispW).coerceIn(0f, 1f),
                        centerY = (0.5f - offsetY / dispH).coerceIn(0f, 1f),
                        zoom = zoom,
                    )
                    onConfirm(crop)
                },
            ) {
                Text(stringResource(R.string.crop_save_photo))
            }
        },
        dismissButton = {
            TextButton(enabled = !busy, onClick = onDismiss) {
                Text(stringResource(R.string.cancel))
            }
        },
    )
}
