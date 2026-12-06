package com.kampus.studentlife

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest

class KampusUpdateInstallerModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName() = "KampusUpdateInstaller"

  @ReactMethod
  fun verifyApk(
    fileUri: String,
    expectedPackageId: String,
    expectedVersionName: String,
    expectedVersionCode: Double,
    expectedCertificateSha256: String,
    expectedApkSha256: String,
    promise: Promise
  ) {
    try {
      if (expectedPackageId != reactContext.packageName ||
        !expectedCertificateSha256.matches(Regex("^[a-fA-F0-9]{64}$")) ||
        !expectedApkSha256.matches(Regex("^[a-fA-F0-9]{64}$"))) {
        promise.reject("INVALID_RELEASE_METADATA", "The release identity could not be verified.")
        return
      }

      val apkFile = File(Uri.parse(fileUri).path ?: "")
      if (!apkFile.isFile || !apkFile.canRead()) {
        promise.reject("APK_NOT_FOUND", "The downloaded update file is unavailable.")
        return
      }

      val apkDigest = MessageDigest.getInstance("SHA-256")
      FileInputStream(apkFile).buffered(64 * 1024).use { input ->
        val buffer = ByteArray(64 * 1024)
        var count = input.read(buffer)
        while (count != -1) {
          apkDigest.update(buffer, 0, count)
          count = input.read(buffer)
        }
      }
      val actualApkSha256 = apkDigest.digest().joinToString("") { byte -> "%02x".format(byte.toInt() and 0xff) }
      if (actualApkSha256 != expectedApkSha256.lowercase()) {
        promise.reject("APK_CHECKSUM_MISMATCH", "The APK checksum does not match the published release.")
        return
      }

      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        PackageManager.GET_SIGNING_CERTIFICATES
      } else {
        @Suppress("DEPRECATION")
        PackageManager.GET_SIGNATURES
      }
      val archive = reactContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, flags)
      if (archive == null ||
        archive.packageName != expectedPackageId ||
        archive.versionName != expectedVersionName ||
        archive.versionCodeValue() != expectedVersionCode.toLong()) {
        promise.reject("APK_METADATA_MISMATCH", "The downloaded APK does not match the published app package and version.")
        return
      }

      val trustedCertificate = expectedCertificateSha256.lowercase()
      val archiveCertificates = archive.signingCertificates()
      val installedCertificates = reactContext.packageManager
        .getPackageInfo(reactContext.packageName, flags)
        .signingCertificates()
      if (archiveCertificates.size != 1 || archiveCertificates.single() != trustedCertificate ||
        installedCertificates.size != 1 || installedCertificates.single() != trustedCertificate) {
        promise.reject("APK_SIGNATURE_MISMATCH", "The APK signing identity does not match this installed KAMPUS app.")
        return
      }

      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("APK_VERIFICATION_FAILED", "The downloaded APK could not be verified.", error)
    }
  }

  @ReactMethod
  fun openInstaller(fileUri: String, promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !reactContext.packageManager.canRequestPackageInstalls()) {
        val settingsIntent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
          .setData(Uri.parse("package:${reactContext.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(settingsIntent)
        promise.reject("INSTALL_PERMISSION_REQUIRED", "Allow KAMPUS to install this update, return to the app, and tap Install again.")
        return
      }

      val apkFile = File(Uri.parse(fileUri).path ?: "")
      val contentUri = FileProvider.getUriForFile(
        reactContext,
        "${reactContext.packageName}.kampusupdates.fileprovider",
        apkFile
      )
      val installIntent = Intent(Intent.ACTION_VIEW)
        .setDataAndType(contentUri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(installIntent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("INSTALLER_UNAVAILABLE", "Android could not open the verified update installer.", error)
    }
  }

  private fun PackageInfo.versionCodeValue(): Long =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) longVersionCode else @Suppress("DEPRECATION") versionCode.toLong()

  private fun PackageInfo.signingCertificates(): List<String> {
    val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      signingInfo?.apkContentsSigners
    } else {
      @Suppress("DEPRECATION")
      this.signatures
    } ?: emptyArray()

    return signatures.map { signature ->
      MessageDigest.getInstance("SHA-256")
        .digest(signature.toByteArray())
        .joinToString("") { byte -> "%02x".format(byte.toInt() and 0xff) }
    }
  }
}
