package org.myanmarpractice.app

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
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
    val rotationDegrees: Int = 0,
)

internal data class SquareCropBounds(val left: Int, val top: Int, val size: Int)

internal data class CropViewportMetrics(
    val orientedWidth: Float,
    val orientedHeight: Float,
    val baseScale: Float,
    val totalScale: Float,
    val displayedWidth: Float,
    val displayedHeight: Float,
    val maxOffsetX: Float,
    val maxOffsetY: Float,
)

internal data class CropTransformState(
    val zoom: Float = 1f,
    val offsetX: Float = 0f,
    val offsetY: Float = 0f,
    val rotationDegrees: Int = 0,
)

private const val uploadSize = 512
private const val maxUploadBytes = 1_048_576
private const val cropPreviewMaxLongSide = 2048
private const val cropPreviewHardMaxSide = 3072
private const val cropPreviewMinShortSide = 768
private const val cropPreviewMaxPixels = 4_200_000L
private const val alphaFlattenBackgroundArgb = 0xFFEEEEEE.toInt()
internal const val profilePhotoMinZoom = 1f
internal const val profilePhotoMaxZoom = 5f

internal fun normalizeQuarterTurnDegrees(degrees: Int): Int = ((degrees / 90) % 4 + 4) % 4 * 90

internal fun orientedDimensions(width: Int, height: Int, rotationDegrees: Int): Pair<Int, Int> =
    when (normalizeQuarterTurnDegrees(rotationDegrees)) {
        90, 270 -> height to width
        else -> width to height
    }

internal fun cropViewportMetrics(
    imageWidth: Float,
    imageHeight: Float,
    rotationDegrees: Int,
    zoom: Float,
    viewportPx: Float,
): CropViewportMetrics {
    val safeW = imageWidth.coerceAtLeast(1f)
    val safeH = imageHeight.coerceAtLeast(1f)
    val (orientedW, orientedH) = when (normalizeQuarterTurnDegrees(rotationDegrees)) {
        90, 270 -> safeH to safeW
        else -> safeW to safeH
    }
    val safeViewport = viewportPx.coerceAtLeast(1f)
    val safeZoom = zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val baseSide = minOf(orientedW, orientedH)
    val baseScale = safeViewport / baseSide
    val totalScale = baseScale * safeZoom
    val displayedWidth = orientedW * totalScale
    val displayedHeight = orientedH * totalScale
    val maxOffsetX = ((displayedWidth - safeViewport) / 2f).coerceAtLeast(0f)
    val maxOffsetY = ((displayedHeight - safeViewport) / 2f).coerceAtLeast(0f)
    return CropViewportMetrics(
        orientedWidth = orientedW,
        orientedHeight = orientedH,
        baseScale = baseScale,
        totalScale = totalScale,
        displayedWidth = displayedWidth,
        displayedHeight = displayedHeight,
        maxOffsetX = maxOffsetX,
        maxOffsetY = maxOffsetY,
    )
}

internal fun applyCropTransform(
    current: CropTransformState,
    imageWidth: Float,
    imageHeight: Float,
    viewportPx: Float,
    zoomFactor: Float = 1f,
    panX: Float = 0f,
    panY: Float = 0f,
    focalX: Float = viewportPx / 2f,
    focalY: Float = viewportPx / 2f,
): CropTransformState {
    val safeViewport = viewportPx.coerceAtLeast(1f)
    val prevZoom = current.zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val safeFactor = if (zoomFactor.isFinite() && zoomFactor > 0f) zoomFactor else 1f
    val nextZoom = (prevZoom * safeFactor).coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val ratio = nextZoom / prevZoom
    val relX = focalX - safeViewport / 2f
    val relY = focalY - safeViewport / 2f
    val rawOffsetX = relX + (current.offsetX - relX) * ratio + panX
    val rawOffsetY = relY + (current.offsetY - relY) * ratio + panY
    val metrics = cropViewportMetrics(imageWidth, imageHeight, current.rotationDegrees, nextZoom, safeViewport)
    return CropTransformState(
        zoom = nextZoom,
        offsetX = rawOffsetX.coerceIn(-metrics.maxOffsetX, metrics.maxOffsetX),
        offsetY = rawOffsetY.coerceIn(-metrics.maxOffsetY, metrics.maxOffsetY),
        rotationDegrees = normalizeQuarterTurnDegrees(current.rotationDegrees),
    )
}

internal fun rotateCropTransformClockwise(
    current: CropTransformState,
    imageWidth: Float,
    imageHeight: Float,
    viewportPx: Float,
): CropTransformState {
    val nextRotation = normalizeQuarterTurnDegrees(current.rotationDegrees + 90)
    val rotatedX = -current.offsetY
    val rotatedY = current.offsetX
    val metrics = cropViewportMetrics(imageWidth, imageHeight, nextRotation, current.zoom, viewportPx)
    return CropTransformState(
        zoom = current.zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom),
        offsetX = rotatedX.coerceIn(-metrics.maxOffsetX, metrics.maxOffsetX),
        offsetY = rotatedY.coerceIn(-metrics.maxOffsetY, metrics.maxOffsetY),
        rotationDegrees = nextRotation,
    )
}

internal fun cropFromTransform(
    state: CropTransformState,
    imageWidth: Float,
    imageHeight: Float,
    viewportPx: Float,
): ProfilePhotoCrop {
    val rotation = normalizeQuarterTurnDegrees(state.rotationDegrees)
    val zoom = state.zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val metrics = cropViewportMetrics(imageWidth, imageHeight, rotation, zoom, viewportPx)
    val centerX = (0.5f - state.offsetX / metrics.displayedWidth).coerceIn(0f, 1f)
    val centerY = (0.5f - state.offsetY / metrics.displayedHeight).coerceIn(0f, 1f)
    return ProfilePhotoCrop(
        centerX = centerX,
        centerY = centerY,
        zoom = zoom,
        rotationDegrees = rotation,
    )
}

internal fun computeSquareCropBounds(width: Int, height: Int, crop: ProfilePhotoCrop): SquareCropBounds {
    val (orientedW, orientedH) = orientedDimensions(width, height, crop.rotationDegrees)
    require(orientedW > 0 && orientedH > 0) { "Image dimensions must be positive" }
    val zoom = crop.zoom.coerceIn(profilePhotoMinZoom, profilePhotoMaxZoom)
    val baseSide = minOf(orientedW, orientedH).toFloat()
    val size = (baseSide / zoom).roundToInt().coerceIn(1, minOf(orientedW, orientedH))
    val maxLeft = (orientedW - size).coerceAtLeast(0)
    val maxTop = (orientedH - size).coerceAtLeast(0)
    val targetLeft = (crop.centerX.coerceIn(0f, 1f) * orientedW - size / 2f).roundToInt()
    val targetTop = (crop.centerY.coerceIn(0f, 1f) * orientedH - size / 2f).roundToInt()
    return SquareCropBounds(
        left = targetLeft.coerceIn(0, maxLeft),
        top = targetTop.coerceIn(0, maxTop),
        size = size,
    )
}

internal fun computeProfilePhotoSampleSize(width: Int, height: Int): Int {
    if (width <= 0 || height <= 0) return 1
    val longSide = maxOf(width, height)
    val shortSide = minOf(width, height)
    var sample = 1
    while (longSide / sample > cropPreviewMaxLongSide && shortSide / (sample * 2) >= cropPreviewMinShortSide) {
        sample *= 2
    }
    while (longSide / sample > cropPreviewHardMaxSide) {
        sample *= 2
    }
    return sample
}

internal suspend fun loadProfilePhotoForCrop(resolver: ContentResolver, uri: Uri): Bitmap = withContext(Dispatchers.IO) {
    try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw InvalidProfilePhoto()
        val sample = BitmapFactory.Options().apply {
            inSampleSize = computeProfilePhotoSampleSize(bounds.outWidth, bounds.outHeight)
        }
        val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, sample) }
            ?: throw InvalidProfilePhoto()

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
        val upright = if (transform.isIdentity) {
            decoded
        } else {
            Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, transform, true)
        }
        if (upright !== decoded && !decoded.isRecycled) decoded.recycle()

        val maxSide = maxOf(upright.width, upright.height)
        val pixels = upright.width.toLong() * upright.height.toLong()
        if (maxSide <= cropPreviewHardMaxSide && pixels <= cropPreviewMaxPixels) {
            return@withContext upright
        }
        val sideScale = if (maxSide > cropPreviewHardMaxSide) cropPreviewHardMaxSide.toFloat() / maxSide else 1f
        val pixelScale = if (pixels > cropPreviewMaxPixels) {
            kotlin.math.sqrt(cropPreviewMaxPixels.toDouble() / pixels.toDouble()).toFloat()
        } else 1f
        val scale = minOf(sideScale, pixelScale)
        val scaledW = (upright.width * scale).roundToInt().coerceAtLeast(1)
        val scaledH = (upright.height * scale).roundToInt().coerceAtLeast(1)
        val scaled = Bitmap.createScaledBitmap(upright, scaledW, scaledH, true)
        if (scaled !== upright && !upright.isRecycled) upright.recycle()
        scaled
    } catch (_: OutOfMemoryError) {
        throw InvalidProfilePhoto()
    } catch (_: IllegalArgumentException) {
        throw InvalidProfilePhoto()
    }
}

internal suspend fun encodeCroppedProfilePhoto(source: Bitmap, crop: ProfilePhotoCrop): ByteArray = withContext(Dispatchers.IO) {
    if (source.isRecycled || source.width <= 0 || source.height <= 0) throw InvalidProfilePhoto()
    var output: Bitmap? = null
    try {
        val normalizedRotation = normalizeQuarterTurnDegrees(crop.rotationDegrees)
        val (orientedW, orientedH) = orientedDimensions(source.width, source.height, normalizedRotation)
        val bounds = computeSquareCropBounds(source.width, source.height, crop)
        val targetSize = minOf(bounds.size, uploadSize).coerceAtLeast(1)
        val target = Bitmap.createBitmap(targetSize, targetSize, Bitmap.Config.ARGB_8888)
        output = target
        val canvas = AndroidCanvas(target)
        canvas.drawColor(alphaFlattenBackgroundArgb)
        val matrix = Matrix().apply {
            postTranslate(-source.width / 2f, -source.height / 2f)
            if (normalizedRotation != 0) postRotate(normalizedRotation.toFloat())
            postTranslate(orientedW / 2f, orientedH / 2f)
            postTranslate(-bounds.left.toFloat(), -bounds.top.toFloat())
            val scale = targetSize.toFloat() / bounds.size.toFloat()
            postScale(scale, scale)
        }
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG or Paint.DITHER_FLAG)
        canvas.drawBitmap(source, matrix, paint)

        for (quality in intArrayOf(88, 80, 72, 62)) {
            val bytes = ByteArrayOutputStream().use { stream ->
                if (!target.compress(Bitmap.CompressFormat.JPEG, quality, stream)) throw InvalidProfilePhoto()
                stream.toByteArray()
            }
            if (bytes.isNotEmpty() && bytes.size <= maxUploadBytes) return@withContext bytes
        }
        throw InvalidProfilePhoto()
    } catch (_: OutOfMemoryError) {
        throw InvalidProfilePhoto()
    } catch (_: IllegalArgumentException) {
        throw InvalidProfilePhoto()
    } finally {
        output?.let { if (!it.isRecycled) it.recycle() }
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
    offline: Boolean = false,
    @StringRes errorRes: Int? = null,
    onDismiss: () -> Unit,
    onConfirm: (ProfilePhotoCrop) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val imageBitmap = remember(bitmap) { bitmap.asImageBitmap() }
    val imgW = bitmap.width.toFloat().coerceAtLeast(1f)
    val imgH = bitmap.height.toFloat().coerceAtLeast(1f)
    val maxCropSide = (LocalConfiguration.current.screenHeightDp.dp * 0.44f).coerceIn(200.dp, 360.dp)
    val photoLabel = stringResource(R.string.profile_photo)
    val zoomOutLabel = stringResource(R.string.image_zoom_out)
    val zoomInLabel = stringResource(R.string.image_zoom_in)

    var transform by remember(bitmap) { mutableStateOf(CropTransformState()) }
    var lastViewportPx by remember(bitmap) { mutableFloatStateOf(0f) }

    Dialog(
        onDismissRequest = { if (!busy) onDismiss() },
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = !busy,
            dismissOnClickOutside = !busy,
        ),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .widthIn(max = 440.dp),
            shape = MaterialTheme.shapes.extraLarge,
            color = colors.surfaceContainer,
            tonalElevation = 0.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    stringResource(R.string.crop_profile_photo_title),
                    style = MaterialTheme.typography.headlineSmall,
                    color = colors.onSurface,
                )
                Text(
                    stringResource(R.string.crop_profile_photo_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceVariant,
                )

                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = maxCropSide)
                        .aspectRatio(1f)
                        .align(Alignment.CenterHorizontally)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color(0xFF141414)),
                ) {
                    val density = LocalDensity.current
                    val viewportPx = with(density) { minOf(maxWidth, maxHeight).toPx() }.coerceAtLeast(1f)

                    LaunchedEffect(viewportPx) {
                        val previous = lastViewportPx
                        if (previous > 0f && previous != viewportPx) {
                            val scale = viewportPx / previous
                            transform = applyCropTransform(
                                current = transform.copy(
                                    offsetX = transform.offsetX * scale,
                                    offsetY = transform.offsetY * scale,
                                ),
                                imageWidth = imgW,
                                imageHeight = imgH,
                                viewportPx = viewportPx,
                            )
                        }
                        lastViewportPx = viewportPx
                    }

                    val gestureModifier = Modifier
                        .fillMaxSize()
                        .pointerInput(bitmap, viewportPx, busy) {
                            if (busy) return@pointerInput
                            detectTransformGestures { centroid, pan, gestureZoom, _ ->
                                transform = applyCropTransform(
                                    current = transform,
                                    imageWidth = imgW,
                                    imageHeight = imgH,
                                    viewportPx = viewportPx,
                                    zoomFactor = gestureZoom,
                                    panX = pan.x,
                                    panY = pan.y,
                                    focalX = centroid.x,
                                    focalY = centroid.y,
                                )
                            }
                        }
                        .pointerInput(bitmap, viewportPx, busy) {
                            if (busy) return@pointerInput
                            detectTapGestures(
                                onDoubleTap = { tap ->
                                    transform = if (transform.zoom < 1.5f) {
                                        applyCropTransform(
                                            current = transform,
                                            imageWidth = imgW,
                                            imageHeight = imgH,
                                            viewportPx = viewportPx,
                                            zoomFactor = 2.5f / transform.zoom,
                                            focalX = tap.x,
                                            focalY = tap.y,
                                        )
                                    } else {
                                        CropTransformState(rotationDegrees = transform.rotationDegrees)
                                    }
                                },
                            )
                        }

                    Canvas(
                        modifier = gestureModifier.semantics { contentDescription = photoLabel },
                    ) {
                        val metrics = cropViewportMetrics(
                            imageWidth = imgW,
                            imageHeight = imgH,
                            rotationDegrees = transform.rotationDegrees,
                            zoom = transform.zoom,
                            viewportPx = size.minDimension,
                        )
                        withTransform({
                            translate(
                                left = size.width / 2f + transform.offsetX,
                                top = size.height / 2f + transform.offsetY,
                            )
                            scale(
                                scaleX = metrics.totalScale,
                                scaleY = metrics.totalScale,
                                pivot = Offset.Zero,
                            )
                            rotate(
                                degrees = transform.rotationDegrees.toFloat(),
                                pivot = Offset.Zero,
                            )
                            translate(left = -imgW / 2f, top = -imgH / 2f)
                        }) {
                            drawRect(color = Color(0xFFEEEEEE), size = Size(imgW, imgH))
                            drawImage(image = imageBitmap, filterQuality = FilterQuality.Medium)
                        }
                    }

                    Canvas(
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen),
                    ) {
                        val radius = size.minDimension / 2f
                        val center = Offset(size.width / 2f, size.height / 2f)
                        drawRect(color = Color.Black.copy(alpha = 0.60f))
                        drawCircle(
                            color = Color.Transparent,
                            radius = radius,
                            center = center,
                            blendMode = BlendMode.Clear,
                        )
                        val circlePath = Path().apply {
                            addOval(
                                Rect(
                                    left = center.x - radius,
                                    top = center.y - radius,
                                    right = center.x + radius,
                                    bottom = center.y + radius,
                                ),
                            )
                        }
                        clipPath(circlePath) {
                            val guideColor = Color.White.copy(alpha = 0.25f)
                            val thirdW = size.width / 3f
                            val thirdH = size.height / 3f
                            drawLine(guideColor, Offset(thirdW, 0f), Offset(thirdW, size.height), strokeWidth = 1.dp.toPx())
                            drawLine(guideColor, Offset(thirdW * 2f, 0f), Offset(thirdW * 2f, size.height), strokeWidth = 1.dp.toPx())
                            drawLine(guideColor, Offset(0f, thirdH), Offset(size.width, thirdH), strokeWidth = 1.dp.toPx())
                            drawLine(guideColor, Offset(0f, thirdH * 2f), Offset(size.width, thirdH * 2f), strokeWidth = 1.dp.toPx())
                        }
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
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    TextButton(
                        onClick = {
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            transform = applyCropTransform(
                                current = transform,
                                imageWidth = imgW,
                                imageHeight = imgH,
                                viewportPx = vp,
                                zoomFactor = 1f / 1.25f,
                            )
                        },
                        enabled = !busy && transform.zoom > profilePhotoMinZoom + 0.001f,
                        modifier = Modifier.semantics { contentDescription = zoomOutLabel },
                    ) {
                        Text("−", style = MaterialTheme.typography.titleLarge)
                    }
                    Slider(
                        value = transform.zoom,
                        onValueChange = { next ->
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            val factor = if (transform.zoom > 0f) next / transform.zoom else 1f
                            transform = applyCropTransform(
                                current = transform,
                                imageWidth = imgW,
                                imageHeight = imgH,
                                viewportPx = vp,
                                zoomFactor = factor,
                            )
                        },
                        valueRange = profilePhotoMinZoom..profilePhotoMaxZoom,
                        enabled = !busy,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(
                        onClick = {
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            transform = applyCropTransform(
                                current = transform,
                                imageWidth = imgW,
                                imageHeight = imgH,
                                viewportPx = vp,
                                zoomFactor = 1.25f,
                            )
                        },
                        enabled = !busy && transform.zoom < profilePhotoMaxZoom - 0.001f,
                        modifier = Modifier.semantics { contentDescription = zoomInLabel },
                    ) {
                        Text("+", style = MaterialTheme.typography.titleLarge)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TextButton(
                        enabled = !busy,
                        onClick = {
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            transform = rotateCropTransformClockwise(
                                current = transform,
                                imageWidth = imgW,
                                imageHeight = imgH,
                                viewportPx = vp,
                            )
                        },
                    ) {
                        Text(stringResource(R.string.crop_rotate))
                    }
                    TextButton(
                        enabled = !busy && transform != CropTransformState(),
                        onClick = { transform = CropTransformState() },
                    ) {
                        Text(stringResource(R.string.crop_reset))
                    }
                }

                if (busy) {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                }
                val notice = if (offline) R.string.profile_photo_online else errorRes
                if (notice != null) {
                    Text(
                        stringResource(notice),
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (offline) colors.onSurfaceVariant else colors.error,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TextButton(enabled = !busy, onClick = onDismiss) {
                        Text(stringResource(R.string.cancel))
                    }
                    Spacer(Modifier.widthIn(min = 8.dp))
                    Button(
                        enabled = !busy && !offline,
                        onClick = {
                            val vp = if (lastViewportPx > 0f) lastViewportPx else 1f
                            onConfirm(cropFromTransform(transform, imgW, imgH, vp))
                        },
                    ) {
                        Text(stringResource(R.string.crop_save_photo))
                    }
                }
            }
        }
    }
}
