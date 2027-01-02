package org.myanmarpractice.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.doubleClick
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pinch
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class ProfilePhotoTest {
    @get:Rule val compose = createComposeRule()

    @Test fun profileOffersUploadReplacementRemovalAndOfflineFeedback() {
        val profile = mutableStateOf(PracticeState(account = Account("learner", "Learner")))
        var picks = 0
        var removals = 0
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                LearnerProfileCard(profile.value, choosePhoto = { picks++ }, removePhoto = { removals++ }, retryPhoto = {})
            }
        }
        compose.onNodeWithText("Show my photo in rankings").assertDoesNotExist()
        compose.onNodeWithContentDescription("Profile photo").assertDoesNotExist()
        compose.onNodeWithText("Add profile photo").performClick()
        compose.runOnIdle {
            assertEquals(1, picks)
            profile.value = profile.value.copy(profilePhoto = ProfilePhoto(Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888),
                version = "uploaded-photo"))
        }
        val avatar = compose.onNode(hasContentDescription("Profile photo") and hasClickAction())
        val preview = compose.onNode(hasContentDescription("Profile photo") and hasAnyAncestor(isDialog()))
        val avatarBounds = avatar.getUnclippedBoundsInRoot()
        avatar.performClick()
        val previewBounds = preview.getUnclippedBoundsInRoot()
        assertTrue(previewBounds.bottom - previewBounds.top > avatarBounds.bottom - avatarBounds.top)
        val zoomOut = compose.onNodeWithContentDescription("Zoom out")
        zoomOut.assertIsNotEnabled()
        preview.performTouchInput { doubleClick() }
        zoomOut.assertIsEnabled()
        preview.performTouchInput { doubleClick() }
        zoomOut.assertIsNotEnabled()
        preview.performTouchInput {
            val distance = width / 10f
            val spread = Offset(distance, 0f)
            pinch(center - spread, center + spread, center - spread * 3f, center + spread * 3f)
        }
        zoomOut.assertIsEnabled()
        compose.onNodeWithText("Close").performClick()
        preview.assertDoesNotExist()
        val sharing = compose.onNodeWithText("Show my photo in rankings")
        sharing.assertDoesNotExist()
        compose.onNodeWithText("Change profile photo").performClick()
        compose.onNodeWithText("Remove photo").performClick()
        compose.onNodeWithText("Keep photo").performClick()
        compose.runOnIdle {
            assertEquals(2, picks)
            assertEquals(0, removals)
        }
        compose.onNodeWithText("Remove photo").performClick()
        compose.onNodeWithText("Remove your profile photo?").assertExists()
        compose.onNode(hasText("Remove photo") and hasAnyAncestor(isDialog())).performClick()
        compose.runOnIdle {
            assertEquals(1, removals)
            profile.value = profile.value.copy(offline = true)
        }
        compose.onNodeWithText("Change profile photo").assertIsNotEnabled()
        compose.onNodeWithText("Remove photo").assertIsNotEnabled()
        sharing.assertDoesNotExist()
        compose.onNodeWithText("Connect to the internet to update your profile photo.").assertExists()
        avatar.performClick()
        preview.assertExists()
        zoomOut.assertIsNotEnabled()
        compose.runOnIdle { profile.value = profile.value.copy(profilePhoto = null) }
        preview.assertDoesNotExist()
    }

    @Test fun selectedImageIsResizedCroppedAndOrientedBeforeUpload() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        val file = File.createTempFile("reed-profile", ".jpg", context.cacheDir)
        try {
            val source = Bitmap.createBitmap(4096, 2048, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(source)
            val paint = Paint().apply { color = Color.RED }
            canvas.drawRect(0f, 0f, 2048f, 2048f, paint)
            paint.color = Color.BLUE
            canvas.drawRect(2048f, 0f, 4096f, 2048f, paint)
            file.outputStream().use { assertTrue(source.compress(Bitmap.CompressFormat.JPEG, 94, it)) }
            ExifInterface(file.absolutePath).apply {
                setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_ROTATE_90.toString())
                saveAttributes()
            }
            val bytes = prepareProfilePhoto(context.contentResolver, Uri.fromFile(file))
            val result = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            assertEquals(512, result.width)
            assertEquals(512, result.height)
            assertTrue(Color.red(result.getPixel(256, 64)) > 200)
            assertTrue(Color.blue(result.getPixel(256, 448)) > 200)
            assertTrue(bytes.size < 1_048_576)
        } finally {
            file.delete()
        }
    }

    @Test fun encodeCroppedProfilePhotoPreservesAspectRatioRotatesAndFlattensAlpha() = runBlocking {
        // 1600x900 landscape split into Red (left), Green (center), Blue (right)
        val landscape = Bitmap.createBitmap(1600, 900, Bitmap.Config.ARGB_8888)
        Canvas(landscape).apply {
            val paint = Paint()
            paint.color = Color.RED
            drawRect(0f, 0f, 533f, 900f, paint)
            paint.color = Color.GREEN
            drawRect(533f, 0f, 1066f, 900f, paint)
            paint.color = Color.BLUE
            drawRect(1066f, 0f, 1600f, 900f, paint)
        }
        val rightCropBytes = encodeCroppedProfilePhoto(landscape, ProfilePhotoCrop(centerX = 1f, centerY = 0.5f, zoom = 1f))
        val rightCrop = BitmapFactory.decodeByteArray(rightCropBytes, 0, rightCropBytes.size)
        assertEquals(512, rightCrop.width)
        assertEquals(512, rightCrop.height)
        assertTrue(Color.blue(rightCrop.getPixel(400, 256)) > 200)
        assertTrue(Color.green(rightCrop.getPixel(64, 256)) > 180)
        assertTrue(rightCropBytes.size < 1_048_576)

        // Rotated 90° CW: left red band moves to the top of the oriented 900x1600 frame
        val rotatedBytes = encodeCroppedProfilePhoto(
            landscape,
            ProfilePhotoCrop(centerX = 0.5f, centerY = 0f, zoom = 1f, rotationDegrees = 90),
        )
        val rotated = BitmapFactory.decodeByteArray(rotatedBytes, 0, rotatedBytes.size)
        assertEquals(512, rotated.width)
        assertEquals(512, rotated.height)
        assertTrue(Color.red(rotated.getPixel(256, 64)) > 200)
        assertTrue(Color.green(rotated.getPixel(256, 448)) > 180)

        // Portrait 900x1600 cropped near bottom yields pure blue region without stretching
        val portrait = Bitmap.createBitmap(900, 1600, Bitmap.Config.ARGB_8888)
        Canvas(portrait).apply {
            val paint = Paint()
            paint.color = Color.RED
            drawRect(0f, 0f, 900f, 800f, paint)
            paint.color = Color.BLUE
            drawRect(0f, 800f, 900f, 1600f, paint)
        }
        val bottomBytes = encodeCroppedProfilePhoto(portrait, ProfilePhotoCrop(centerX = 0.5f, centerY = 1f, zoom = 1f))
        val bottom = BitmapFactory.decodeByteArray(bottomBytes, 0, bottomBytes.size)
        assertEquals(512, bottom.width)
        assertEquals(512, bottom.height)
        assertTrue(Color.blue(bottom.getPixel(256, 256)) > 200)

        // Transparent bitmap flattens to neutral #EEEEEE instead of black
        val transparent = Bitmap.createBitmap(600, 600, Bitmap.Config.ARGB_8888)
        val flattenedBytes = encodeCroppedProfilePhoto(transparent, ProfilePhotoCrop())
        val flattened = BitmapFactory.decodeByteArray(flattenedBytes, 0, flattenedBytes.size)
        val pixel = flattened.getPixel(256, 256)
        assertTrue(Color.red(pixel) > 220 && Color.green(pixel) > 220 && Color.blue(pixel) > 220)
    }

    @Test fun cropDialogSupportsZoomRotateResetAndProducesSquareCrop() = runBlocking {
        val landscape = Bitmap.createBitmap(1600, 900, Bitmap.Config.ARGB_8888)
        Canvas(landscape).apply {
            val paint = Paint()
            paint.color = Color.RED
            drawRect(0f, 0f, 533f, 900f, paint)
            paint.color = Color.GREEN
            drawRect(533f, 0f, 1066f, 900f, paint)
            paint.color = Color.BLUE
            drawRect(1066f, 0f, 1600f, 900f, paint)
        }
        var captured: ProfilePhotoCrop? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                ProfilePhotoCropDialog(
                    bitmap = landscape,
                    busy = false,
                    onDismiss = {},
                    onConfirm = { captured = it },
                )
            }
        }
        compose.onNodeWithText("Reset").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Zoom in").performClick()
        compose.onNodeWithText("Rotate 90°").performClick()
        compose.onNodeWithText("Reset").assertIsEnabled()
        compose.onNodeWithText("Save photo").performClick()
        compose.waitForIdle()
        val crop = requireNotNull(captured)
        assertTrue("Expected zoom > 1.1f, got ${crop.zoom}", crop.zoom > 1.1f)
        assertEquals(90, crop.rotationDegrees)
        val encoded = encodeCroppedProfilePhoto(landscape, crop)
        val decoded = BitmapFactory.decodeByteArray(encoded, 0, encoded.size)
        assertEquals(512, decoded.width)
        assertEquals(512, decoded.height)
        assertTrue(encoded.size < 1_048_576)
    }
}
