# iOS 27 example app fixes: working notes

Personal notes for [#770](https://github.com/xybrid-ai/xybrid/issues/770) and
[#771](https://github.com/xybrid-ai/xybrid/issues/771). Not part of any PR.
Last updated: 2026-12-15.

## Status

| Work | State |
|---|---|
| #770 Flutter example | Committed (`6b15472a`) and pushed. **Not yet built or run.** |
| #770 React Native example | Committed (`43bb754b`) and pushed. **Plugin not yet run.** |
| #770 comment to maintainers | Posted. Waiting for a reply |
| #771 item 1, Expo JSI | Not started. Blocks the React Native test on Xcode 27.2 |
| #771 item 2, Flutter pods | On branch `fix/flutter-example-pods-ios16`. **Not yet verified.** |
| #771 item 3, NDK 30 | Not started (Android only) |

Branches on the fork, all based on `7d53dcde`:

- `fix/ios27-uiscene-examples`: the #770 fix
- `fix/flutter-example-pods-ios16`: the #771 `Podfile` change
- `notes/ios27-uiscene`: these notes

## Continue on another computer

Needs a Mac with Xcode 27.2 and the tools under "Local setup". Installed
packages and build output don't carry over.

```bash
git clone https://github.com/GozdeAA/xybrid.git
cd xybrid
git remote add upstream https://github.com/xybrid-ai/xybrid.git
git switch fix/ios27-uiscene-examples
```

## The problem in #770

An app built with the iOS 27 SDK must adopt the UIScene lifecycle, or iOS stops
it at launch, before any screen appears:

> UIScene life cycle is required

Both example apps still used the older setup, where the app delegate owns the
window.

### What we tested

Blank `flutter create` apps on the iOS 27.2 simulator, with Xcode 27.2:

| Flutter | Scene setup | Result |
|---|---|---|
| 3.35.7 (the version CI pins) | None | Stops at launch |
| 3.35.7 | Manual fix | Launches; hot reload and hot restart work |
| 3.38.10 | None | Stops at launch |
| 3.50.x | Built into the template | Launches with no changes |

These results show that the approach works. They don't prove that
`examples/flutter` works, because it has many more plugins than a blank app.

## How the fix works

Both apps get the same two changes:

1. `Info.plist` declares one window scene, handled by a class called
   `SceneDelegate`.
2. `SceneDelegate` creates the window. The app delegate no longer does.

### Flutter (`examples/flutter/ios/Runner`)

- `AppDelegate` creates and starts one `FlutterEngine`, then registers the
  plugins with it.
- `SceneDelegate` shows that engine in the scene's window.
- `UIMainStoryboardFile` is removed from `Info.plist`, so the storyboard doesn't
  create a second Flutter screen.
- `SceneDelegate` is in `AppDelegate.swift`, so the Xcode project file doesn't
  need to change.

Flutter 3.50's template has its own scene support. When the example moves to a
Flutter version that has it, replace this manual code with the template's.

### React Native (`bindings/react-native/example`)

`expo prebuild` regenerates `ios/`, so editing that folder by hand wouldn't
last. The fix is an Expo config plugin, `plugins/withSceneLifecycleIos.js`,
listed in `app.json`. On each prebuild it:

- adds the scene settings to `Info.plist`
- removes the window and React Native startup code from `AppDelegate.swift`
- adds a `SceneDelegate` that does both

The plugin looks for exact lines in Expo's template. It was written without
seeing the Expo 56 output, so the first run may stop with "not found in
AppDelegate.swift". That means the pattern in the plugin needs updating.

### Known limit

Neither `SceneDelegate` forwards scene events, such as opened URLs, to plugins.
Code that listens for `UIApplication` notifications still gets them.

## Local setup

| Tool | Notes |
|---|---|
| Xcode 27.2, iOS 27.2 simulator | Needed to reproduce #770 |
| Flutter 3.35.7 | Matches CI |
| Node 26 | CI uses 22. `npm ci` worked on 26 |
| CocoaPods 1.17.0 | The repo's lock file was written by 1.16.2 |
| rustup and cmake | The Flutter plugin builds Rust from source here, because no prebuilt library was published for v0.22.0 |

### Safety choices

- Set `XYBRID_TELEMETRY_OPTOUT=1` in the shell. It is read once, when first
  needed, and there is no setting for it in Dart.
- Claude Code asks before every shell command, through
  `.claude/settings.local.json`. That file is ignored through
  `.git/info/exclude`.
- LuLu shows which servers a build contacts. A Rust build needs
  `index.crates.io` and other crates.io hosts.
- Run `git submodule status` before a Rust build.

### Problems we hit

| Error | Cause | Fix |
|---|---|---|
| `rustup not found in PATH` | No prebuilt library, so the plugin falls back to a Rust build | Install rustup |
| `node` fails with a missing `libsimdjson` | Homebrew libraries out of step | `brew upgrade` |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE` in `npm ci` | The network's firewall intercepts HTTPS | Use another network |

Don't fix the certificate error with `strict-ssl=false` or
`NODE_TLS_REJECT_UNAUTHORIZED=0`. They turn certificate checks off.

To check a network before downloading:

```bash
openssl s_client -connect registry.npmjs.org:443 -servername registry.npmjs.org \
  </dev/null 2>/dev/null | openssl x509 -noout -issuer
```

The issuer should be a public certificate authority (it was Google Trust
Services on a clean network), not a firewall vendor.

## Finish #770 first

### Flutter

1. In `examples/flutter`, run `flutter run` on the iOS 27.2 simulator. The first
   build compiles Rust and may take a while.
2. Check that the app launches and the first screen appears.
3. Check hot reload and hot restart.
4. Go to the Home Screen and reopen the app. The draft comment says this works,
   but we haven't confirmed it.

The #770 branch doesn't include the `Podfile` change from #771. If the build
fails on old iOS targets, add that change locally to test, and say in the #770
PR that it depends on it.

### React Native

Use a clean network. Run these from `bindings/react-native/example`, after
`npm ci`:

1. Generate the iOS project:

   ```bash
   CI=1 EXPO_NO_GIT_STATUS=1 npx expo prebuild --platform ios --clean --no-install
   ```

   Then check `ios/example/AppDelegate.swift` and `ios/example/Info.plist`.
   Run `git status` too, because prebuild can edit `package.json`.
2. Install the pods: `bash ../scripts/pod-install.sh .`
3. Apply the Expo JSI workaround (#771 item 1 below).
4. Build and launch: `npx expo run:ios`
5. Repeat the Flutter checks: launch, reload, and reopening the app.

### Then

1. Wait for a reply to the #770 comment (posted). It asks the maintainers to
   choose between keeping Flutter 3.35.7 with the manual fix and moving to a
   newer Flutter. If the comment says the app survives backgrounding, check that
   or edit it out.
2. Open the PR against `master`. `CONTRIBUTING.md` asks for one change per PR,
   and we offered to split Flutter and React Native. The two commits make that
   easy.

## What comes next for #771

The issue has three unrelated problems, so each should get its own branch and
PR. Comment on the issue first to say which one you're taking.

Suggested order: item 2 (smallest, already started), item 1 (needed for the
React Native test anyway), then item 3 (needs Android tools).

### Item 2: Flutter pods with old iOS targets

**Problem:** some pods target iOS 9, which Xcode 27.2 rejects.

**Fix:** in the `post_install` block of `examples/flutter/ios/Podfile`, raise
any pod below iOS 16.0 to 16.0. The app already requires 16.0, so this drops no
supported devices. The edit is on `fix/flutter-example-pods-ios16`.

**Next:**

1. Run `pod install`, then build with Xcode 27.2 with and without the change.
   That shows whether the change is what fixes the build.
2. Most `Podfile.lock` changes on the branch seem to come from CocoaPods 1.17.0,
   not from the fix. Ask whether the maintainers want them.
3. Leave `pubspec.lock` out. Its only change is the local xybrid version, 0.9.0
   to 0.22.0.

On iOS 27 the app also needs the #770 fix to launch, so a successful build is
the right test for this PR.

### Item 1: Expo JSI doesn't compile

**Problem:** `JavaScriptRuntime.swift` in `expo-modules-jsi` chooses a C callback
with `set == nil ? nil : setter`. Xcode 27's Swift doesn't accept that.

**Current workaround:** `patch_expo_jsi_for_xcode27` in
`tools/scripts/observability_staging/react-native-lane.sh` edits the copy in
`node_modules`. Running `npm ci` again removes the edit.

**Options, from the issue:**

- **Upgrade Expo**, if a release has the fix. This is the cleanest option, so
  check for it first. The example uses `~56.0.9`.
- **Add a `patch-package` patch** to the example. This adds a dependency and an
  install script, so ask the maintainers first.

**Next:**

1. Check whether a newer Expo 56 release has the fix.
2. Make the change, then do a clean `npm ci`, prebuild, pod install and build.
3. Remove `patch_expo_jsi_for_xcode27` and its call from the lane script, as the
   issue asks.

### Item 3: NDK 30 rejects the Android target

**Problem:** NDK 30's clang rejects the target name that bindgen passes for
llama.cpp. The issue says Android builds need NDK 27.2 for now.

**Where:** `crates/llama-cpp-sys/build.rs`, around lines 146-150. It passes
Rust's target name to clang unchanged, except for iOS simulators, which already
have a similar workaround.

**Possible cause, not confirmed:** Android target names for clang normally end
in an API level, such as `aarch64-linux-android28`, and Rust's don't. Reproduce
the error and read clang's message before choosing a fix.

**Next:**

1. Reproduce it with NDK 30, and confirm that NDK 27 works.
2. Either correct the target name in `build.rs`, or pin the NDK in CI and the
   docs. The issue accepts both.
3. Test every Android target, not only arm64.

**Watch out:** any edit to `build.rs` makes the prebuilt llama.cpp downloads not
match, so builds compile llama.cpp from source until the maintainers republish
them. This is expected. Don't edit `natives-manifest.txt` by hand.
