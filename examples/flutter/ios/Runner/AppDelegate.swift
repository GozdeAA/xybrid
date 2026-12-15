import Flutter
import UIKit

// iOS 27 refuses to launch an app built with its SDK unless the app adopts
// the UIScene lifecycle (#770). Flutter 3.35 (the version CI pins) has no
// scene support of its own, so the app delegate owns the engine and the
// scene delegate below shows it in the scene's window.
//
// Flutter 3.50's `flutter create` template adopts scenes itself
// (`FlutterSceneDelegate` + `FlutterImplicitEngineDelegate`); 3.38's does
// not yet. When this example moves to a Flutter that provides them, switch to
// that template: it also forwards app events (URLs, background/foreground) to
// plugins, which this scene delegate does not.
@main
@objc class AppDelegate: FlutterAppDelegate {
  lazy var flutterEngine = FlutterEngine(name: "main")

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    flutterEngine.run()
    GeneratedPluginRegistrant.register(with: flutterEngine)
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

// Kept in this file so it needs no new entry in the Xcode project.
// Info.plist names it in UIApplicationSceneManifest.
@objc(SceneDelegate)
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    let window = UIWindow(windowScene: windowScene)
    window.rootViewController = FlutterViewController(
      engine: appDelegate.flutterEngine, nibName: nil, bundle: nil)
    window.makeKeyAndVisible()
    self.window = window
  }
}
