package ai.amina.launcher

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

/**
 * Isolated Android app-launcher bridge for Amina AI.
 *
 * Exposes `window.AminaAndroidBridge` to the existing Amina WebView without modifying
 * any existing UI, avatar, voice, memory, browser, UNO, or Žandari modules.
 *
 * Security guarantees:
 * - Only opens apps via explicit launch Intents or 3 allowlisted read-only system actions
 *   (Camera, Settings, Alarms).
 * - Never sends SMS/messages, places calls, initiates payments, or modifies system settings.
 * - Never bypasses Android 11+ (API 30+) package visibility rules (relies on <queries> in Manifest).
 * - Only returns `ok: true, launched: true` AFTER `startActivity(...)` succeeds without error.
 */
class AminaAppLauncherModule(
    private val context: Context,
    private val hostActivityClass: Class<out Activity>
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val packageManager: PackageManager = context.packageManager

    companion object {
        private val PACKAGE_NAME_PATTERN: Pattern =
            Pattern.compile("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z0-9_]+)+$")

        private val ALLOWED_SYSTEM_ACTIONS: Set<String> = setOf(
            MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA,
            Settings.ACTION_SETTINGS,
            "android.intent.action.SHOW_ALARMS"
        )
    }

    @JavascriptInterface
    fun getPlatformInfo(): String {
        return JSONObject().apply {
            put("platform", "android_native")
            put("sdkInt", Build.VERSION.SDK_INT)
            put("release", Build.VERSION.RELEASE ?: "")
            put("selfPackage", context.packageName)
        }.toString()
    }

    /**
     * Lists user-visible launchable apps allowed by AndroidManifest.xml `<queries>`.
     */
    @JavascriptInterface
    fun listLaunchableApps(): String {
        val result = JSONArray()
        val seen = HashSet<String>()

        try {
            val mainIntent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.queryIntentActivities(
                    mainIntent,
                    PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                packageManager.queryIntentActivities(mainIntent, PackageManager.MATCH_DEFAULT_ONLY)
            }

            for (info in resolved) {
                val pkg = info.activityInfo?.packageName ?: continue
                if (pkg == context.packageName || !seen.add(pkg)) continue
                val label = info.loadLabel(packageManager)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                result.put(
                    JSONObject().apply {
                        put("label", label)
                        put("packageName", pkg)
                    }
                )
            }

            // Include safe allowlisted system actions when an activity exists to handle them
            for (action in ALLOWED_SYSTEM_ACTIONS) {
                val sysIntent = Intent(action)
                val target = sysIntent.resolveActivity(packageManager)
                if (target != null) {
                    val label = when (action) {
                        MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA -> "Kamera"
                        Settings.ACTION_SETTINGS -> "Postavke telefona"
                        else -> "Sat"
                    }
                    result.put(
                        JSONObject().apply {
                            put("label", label)
                            put("packageName", target.packageName)
                            put("intentAction", action)
                        }
                    )
                }
            }
        } catch (_: SecurityException) {
            // Respect Android security restrictions honestly; return whatever was visible.
        }

        return result.toString()
    }

    @JavascriptInterface
    fun isAppInstalled(packageOrAction: String?): Boolean {
        val key = packageOrAction?.trim().orEmpty()
        if (key.isEmpty()) return false

        return try {
            if (ALLOWED_SYSTEM_ACTIONS.contains(key)) {
                Intent(key).resolveActivity(packageManager) != null
            } else if (PACKAGE_NAME_PATTERN.matcher(key).matches()) {
                packageManager.getLaunchIntentForPackage(key) != null
            } else {
                false
            }
        } catch (_: SecurityException) {
            false
        }
    }

    /**
     * Launches an installed app or allowlisted read-only system Intent on the main thread
     * and waits briefly for Android's `startActivity` outcome before replying to JS.
     */
    @JavascriptInterface
    fun launchApp(packageOrAction: String?): String {
        val key = packageOrAction?.trim().orEmpty()
        if (key.isEmpty()) {
            return errorJson("Nedostaje naziv ili paket aplikacije.")
        }

        val isSystemAction = ALLOWED_SYSTEM_ACTIONS.contains(key)
        val isValidPackage = PACKAGE_NAME_PATTERN.matcher(key).matches()
        if (!isSystemAction && !isValidPackage) {
            return errorJson("Neispravna ili nedozvoljena aplikacija / sistemska radnja.")
        }

        val intent: Intent? = try {
            if (isSystemAction) {
                val candidate = Intent(key).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (candidate.resolveActivity(packageManager) != null) candidate else null
            } else {
                packageManager.getLaunchIntentForPackage(key)?.apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
                }
            }
        } catch (_: SecurityException) {
            return errorJson("Android sigurnosna pravila nisu dozvolila provjeru ove aplikacije.")
        }

        if (intent == null) {
            return errorJson("Aplikacija nije instalirana na telefonu.")
        }

        val appLabel = try {
            if (isSystemAction) {
                when (key) {
                    MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA -> "Kamera"
                    Settings.ACTION_SETTINGS -> "Postavke telefona"
                    else -> "Sat"
                }
            } else {
                val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getApplicationInfo(
                        key,
                        PackageManager.ApplicationInfoFlags.of(0)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getApplicationInfo(key, 0)
                }
                packageManager.getApplicationLabel(appInfo).toString()
            }
        } catch (_: Exception) {
            key
        }

        val latch = CountDownLatch(1)
        var outcomeJson = errorJson("Isteklo je vrijeme za potvrdu pokretanja aplikacije.")

        mainHandler.post {
            outcomeJson = try {
                context.startActivity(intent)
                JSONObject().apply {
                    put("ok", true)
                    put("launched", true)
                    put("appName", appLabel)
                    if (isSystemAction) {
                        put("intentAction", key)
                    } else {
                        put("packageName", key)
                    }
                }.toString()
            } catch (_: ActivityNotFoundException) {
                errorJson("$appLabel nije instaliran na telefonu.")
            } catch (_: SecurityException) {
                errorJson("Android nije dozvolio pokretanje aplikacije $appLabel.")
            } catch (e: Exception) {
                errorJson("Pokretanje nije uspjelo: ${e.message ?: "nepoznata greška"}")
            } finally {
                latch.countDown()
            }
        }

        latch.await(2500, TimeUnit.MILLISECONDS)
        return outcomeJson
    }

    /**
     * Returns user cleanly to the existing Amina AI Activity instance without recreating it.
     */
    @JavascriptInterface
    fun returnToAmina(): String {
        val latch = CountDownLatch(1)
        var outcomeJson = errorJson("Nije moguće vratiti Amina AI u prvi plan.")

        mainHandler.post {
            outcomeJson = try {
                val intent = Intent(context, hostActivityClass).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
                }
                context.startActivity(intent)
                JSONObject().apply {
                    put("ok", true)
                    put("launched", true)
                    put("appName", "Amina AI")
                }.toString()
            } catch (e: Exception) {
                errorJson("Povratak u Amina AI nije uspio: ${e.message ?: "nepoznata greška"}")
            } finally {
                latch.countDown()
            }
        }

        latch.await(2000, TimeUnit.MILLISECONDS)
        return outcomeJson
    }

    private fun errorJson(message: String): String {
        return JSONObject().apply {
            put("ok", false)
            put("launched", false)
            put("error", message)
        }.toString()
    }
}
