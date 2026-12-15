// Expo config plugin that moves the example's iOS app onto the UIScene
// lifecycle (#770). iOS 27 refuses to launch an app built with its SDK unless
// it adopts scenes, and the Expo 56 template does not. `expo prebuild`
// regenerates ios/, so the change is reapplied here on every prebuild.
//
// It makes two edits:
//
// 1. Info.plist: declares one window scene whose delegate is `SceneDelegate`.
//
// 2. AppDelegate.swift: the template creates a window in
//    application(_:didFinishLaunchingWithOptions:) and starts React Native in
//    it. Under the scene lifecycle that window is never shown, so the plugin
//    keeps the launch options instead and appends a `SceneDelegate` that
//    creates the scene's window and starts React Native there. The class goes
//    in AppDelegate.swift so no file has to be added to the Xcode project.
//
// The AppDelegate edit matches the template's exact lines. If a new Expo
// template changes them, prebuild fails here with a message rather than
// producing an app that starts React Native twice or not at all.
//
// Like a scene delegate written by hand, this one does not forward app events
// (URLs, background/foreground) that iOS now sends to the scene; modules that
// listen for UIApplication notifications still receive them.
const { withAppDelegate, withInfoPlist } = require('@expo/config-plugins');

const SCENE_DELEGATE_CLASS = 'SceneDelegate';

function withSceneManifest(config) {
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: SCENE_DELEGATE_CLASS,
          },
        ],
      },
    };
    return cfg;
  });
}

// `window = UIWindow(...)` followed by `factory.startReactNative(...)`; the
// module name is captured for the scene delegate.
const START_IN_APP_DELEGATE =
  /window = UIWindow\(frame: UIScreen\.main\.bounds\)\s*\n(\s*)factory\.startReactNative\(\s*withModuleName: "([^"]+)",\s*in: window,\s*launchOptions: launchOptions\s*\)/;

const FACTORY_PROPERTY = /(\n(\s*)var reactNativeFactory: RCTReactNativeFactory\?)/;

function fail(what) {
  throw new Error(
    `withSceneLifecycleIos: ${what} not found in AppDelegate.swift. ` +
      'The Expo template changed; update plugins/withSceneLifecycleIos.js.',
  );
}

function sceneDelegateSource(moduleName) {
  return `
@objc(${SCENE_DELEGATE_CLASS})
class ${SCENE_DELEGATE_CLASS}: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    // Code that reads the app delegate's window keeps finding the real one.
    appDelegate.window = window

    factory.startReactNative(
      withModuleName: "${moduleName}",
      in: window,
      launchOptions: appDelegate.launchOptions
    )
  }
}
`;
}

function withSceneDelegate(config) {
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('withSceneLifecycleIos: expected a Swift AppDelegate.');
    }
    let contents = cfg.modResults.contents;
    if (contents.includes(`class ${SCENE_DELEGATE_CLASS}`)) return cfg;

    const start = contents.match(START_IN_APP_DELEGATE);
    if (!start) fail('the window + startReactNative block');
    const [, indent, moduleName] = start;
    contents = contents.replace(
      START_IN_APP_DELEGATE,
      `// The scene delegate creates the window and starts React Native.\n${indent}self.launchOptions = launchOptions`,
    );

    if (!FACTORY_PROPERTY.test(contents)) fail('`var reactNativeFactory`');
    contents = contents.replace(
      FACTORY_PROPERTY,
      '$1\n$2var launchOptions: [UIApplication.LaunchOptionsKey: Any]?',
    );

    cfg.modResults.contents = contents + sceneDelegateSource(moduleName);
    return cfg;
  });
}

module.exports = function withSceneLifecycleIos(config) {
  return withSceneDelegate(withSceneManifest(config));
};
