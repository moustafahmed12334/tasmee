# Tasmee (مُسمِّع)

Free, ad-free Quran recitation checker that runs entirely on the phone (no server).

- Words: Tarteel Whisper model (nael239/tasme3-whisper-base-ar-quran-web) running locally with transformers.js.
- Tajweed notes from your voice: a distilled wav2vec2 phoneme model derived from obadx/quran-muaalem (QML 1.0 license), re-quantized to int8 and run with onnxruntime-web.
- Quran text: api.alquran.cloud. Sheikh audio: everyayah.com.

## Live web version (no install)
Open https://moustafahmed12334.github.io/tasmee/ in a phone browser. It runs the same app; the files at the repository root are a copy of `web/` published by GitHub Pages.

## Install (Android)
Download `tasmee.apk` from the latest Release, open it, and allow install from your browser when asked. About 0.5 MB. On first launch the app downloads the AI model files (about 250 MB, from the `models-v1` release) once, then works offline for recording once a surah's text is cached.

## Layout
- `web/` the app (static, no build step; models are bundled only in the APK build).
- `android/` WebView wrapper project that bundles `web/` + models as assets.

## Important notice (QML)
This is an AI model that can make mistakes. It is a study aid only and does not replace a qualified teacher; the Quran is taken by oral transmission (talaqqi). The app shows this notice before first use. See `LICENSE-QML.txt`. No ads or tracking code, ever.
