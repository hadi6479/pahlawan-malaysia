# Pahlawan Malaysia

Game lawan 1 lawan 1 untuk Android dengan 6 pahlawan Malaysia (Melayu, Cina, India — lelaki & wanita).

**Mod main**
- **Lawan Komputer** — main seorang.
- **Bluetooth (Dekat)** — dua telefon berdekatan (Google Nearby Connections: Bluetooth + WiFi Direct). Tak perlu internet.
- **Online (Kod Bilik)** — seorang Cipta Bilik, seorang lagi masukkan kod 5 huruf (WebRTC melalui PeerJS).

**Kawalan:** joystick kiri; butang Tumbuk, Tendang, Tahan, Elak, Lompat dan Kuasa (jurus istimewa) di kanan.

## Muat turun
Setiap push ke `main` membina APK secara automatik. Ambil fail `.apk` terbaru di bahagian **Releases**.

## Struktur
- `app/src/main/assets/www/` — enjin game (HTML5 Canvas + JavaScript)
- `app/src/main/java/my/pahlawan/game/` — app Android (WebView + jambatan Nearby)
