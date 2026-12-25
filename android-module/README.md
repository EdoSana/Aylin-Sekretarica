# Amina AI — Kompletan Android APK projekat

Ovaj direktorij (`android-module`) je kompletan, spreman Android Studio / Gradle projekat (`ai.amina.launcher`) koji pakuje Amina AI u nativnu Android aplikaciju (`.apk`) sa podrškom za:
- **Glasovni razgovor Uživo (mikrofon)** (`RECORD_AUDIO`, automatska `WebChromeClient.onPermissionRequest` dozvola)
- **Google prijavu, Gmail i Kalendar** (in-app OAuth popup prozor + trajni kolačići)
- **Slanje slika, videa i PDF dokumenata** (`onShowFileChooser`)
- **GPS lokaciju i alarme** (`ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`)
- **Otvaranje instaliranih aplikacija na telefonu** (`window.AminaAndroidBridge` preko `PackageManager` i `Intent` sistema za YouTube, Spotify, Google Maps, Gmail, WhatsApp, Viber, Telegram, Instagram, Chrome, Kameru, Postavke, Sat i Play Store)

## Kako napraviti `.apk` fajl (2 najbrža načina)

### Način 1: Android Studio (preporučeno, 1 klik)
1. Preuzmi Android projekat (folder `android-module` ili dugme **Preuzmi Android projekat (.zip)** u postavkama aplikacije) i raspakuj ga.
2. Otvori **Android Studio** → **Open** → odaberi folder `android-module`.
3. Sačekaj da Gradle završi sinhronizaciju (automatski preuzima SDK 35 i biblioteke).
4. U meniju klikni **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. Gotov APK fajl se nalazi u:
   `android-module/app/build/outputs/apk/debug/app-debug.apk`
   Prebaci ga na Android telefon i instaliraj! (Za Google Play Store objavu koristi **Build → Generate Signed Bundle / APK**.)

### Način 2: Automatski putem GitHub Actions (bez instaliranja Android Studija)
1. Poveži projekat sa GitHub repozitorijem i pošalji kod (`git push`).
2. Uključen je workflow `.github/workflows/build-android-apk.yml`.
3. Na GitHub-u otvori tab **Actions → Build Amina AI Android APK → Run workflow**.
4. Nakon ~2 minute preuzmi gotov fajl **`Amina-AI-Android-Debug-APK`** direktno iz sekcije **Artifacts**.

## Promjena ciljne URL adrese aplikacije
U fajlu `app/build.gradle.kts` promijeni `AMINA_APP_URL` ako objavljuješ aplikaciju na vlastitoj domeni. Trenutno je podešen na aktivnu adresu:
`https://ais-pre-gicziu2ioqtepijuruqtl6-33648251036.europe-west2.run.app`

## Sigurnosna ograničenja
- Ne koristi `QUERY_ALL_PACKAGES`, `SEND_SMS`, `CALL_PHONE` niti `WRITE_SETTINGS`.
- Dozvoljava isključivo otvaranje aplikacija i tri bezbjedne sistemske akcije (`STILL_IMAGE_CAMERA`, `SETTINGS`, `SHOW_ALARMS`).
- Nikada ne tvrdi da je aplikacija otvorena prije potvrde Android sistema.
