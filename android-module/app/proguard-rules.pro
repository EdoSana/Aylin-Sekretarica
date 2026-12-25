# Keep JavascriptInterface bridge methods on AminaAppLauncherModule
-keepclassmembers class ai.amina.launcher.AminaAppLauncherModule {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
