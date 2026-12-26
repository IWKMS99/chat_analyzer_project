# Build the desktop app

Use Node.js 22.12+, pnpm 10.30.3, Python 3.11 in a dedicated virtual environment, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. For exact runner images and system libraries see [Desktop CI](../.github/workflows/desktop.yml). Use a native machine for each target. Run from the repository root.

```sh
pnpm install --frozen-lockfile
python -m pip install -r apps/desktop/backend/requirements.txt pytest
python -m pytest apps/desktop/backend/tests -q
python apps/desktop/backend/build.py
python apps/desktop/backend/check_binary.py apps/desktop/runtime/chat-library/chat-library.exe
python apps/desktop/backend/notices.py --rust
pnpm --filter @chat-analyzer/desktop tauri build --ci --bundles nsis
```

On Linux and macOS remove the engine's `.exe` suffix. Replace `nsis` with `deb` (Ubuntu 24.04 x64) or `dmg` (Apple Silicon, macOS 14+). Find the installer under `apps/desktop/src-tauri/target/release/bundle`. Local builds are unsigned. Keep the complete engine directory with its native dependencies and notices.

## Checks

- The protocol test runs the frozen process with temporary data. For model tests set `LOCAL_MODELS` to a directory containing the local model packs and `LOCAL_TEST_OGG` to a short spoken recording. See the [model manifest](../apps/desktop/backend/models.json) and [user guide](desktop.en.md). Model weights are separate downloads.
- After building, run `node apps/web/tests/desktop-smoke.mjs apps/desktop/runtime/chat-library/chat-library.exe` with Chrome installed. This exercises the desktop webview code with a test bridge and a real backend. Dialogs are simulated. Remove the suffix on Unix.
- From `apps/desktop/src-tauri`, run `cargo test --locked --release exports::tests` to verify native file writes.
- CI also runs the engine inside the mounted DMG, extracted DEB and staged Windows resources. Manually verify file selection, an incrementally updated chat, auto-lock, save dialogs and audio playback on the target system before publishing a signed release.

## References

[Tauri resources](https://v2.tauri.app/develop/resources/) · [SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/) · [Multilingual E5](https://huggingface.co/intfloat/multilingual-e5-small) · [ONNX model](https://huggingface.co/Xenova/multilingual-e5-small) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [Whisper Small](https://huggingface.co/Systran/faster-whisper-small)
