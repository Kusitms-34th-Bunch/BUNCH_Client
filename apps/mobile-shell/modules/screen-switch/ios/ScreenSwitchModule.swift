import ExpoModulesCore
import UIKit
import WebKit

// 인스타 계정 전환 녹화(2026-11-23, 30fps 프레임) 기준: 붙잡은 화면이 왼쪽으로 밀려 나가는 동안 새 화면이 92% 카드로
// 오른쪽에서 들어오고(약 170ms), 이어서 원래 크기로 커짐(약 300ms). 뒤는 검정
private let slideDuration: TimeInterval = 0.17
private let growDuration: TimeInterval = 0.3
private let cardScale: CGFloat = 0.92
private let cardRadius: CGFloat = 40
// 끝 신호가 오지 않으면 덮개를 치우는 기본 상한(JS가 멈춰도 입력이 막힌 채 남지 않게, 쉘 JS가 같은 값을 넘김)
private let coverCap: TimeInterval = 3
// 로그아웃·온보딩 완료·다시 불러오기에서 덮개를 페이드로 걷는 시간(#611, 실기기 미검증 값)
private let fadeDuration: TimeInterval = 0.3
// 앱으로 돌아온 뒤 이 시간 안에 WebView가 다시 불러오면 떠날 때 찍어 둔 화면으로 덮음(그 뒤에는 오래된 화면이라 버림)
private let backgroundSnapshotTTL: TimeInterval = 10
// 숨은 탭 미리 그리기: 웹이 다 그렸다는 표시(`data-app-ready`)를 기다리는 탭별 상한과 확인 간격(#608)
private let warmUpCap: TimeInterval = 5
private let warmUpPoll: TimeInterval = 0.1
// 붙이기 전 「이미 다 그렸는지」 확인 응답을 기다리는 상한(응답이 없으면 그 탭을 건너뜀)
private let readyCheckCap: TimeInterval = 1
private let appReadyScript = "document.documentElement.hasAttribute('data-app-ready')"

public class ScreenSwitchModule: Module {
  private var cover: UIView?
  private var capWork: DispatchWorkItem?
  // 덮기부터 움직임이 끝날 때까지(겹친 전환이 창 배경·변형을 덮어쓰지 않게 이 동안의 begin은 거절)
  private var busy = false
  // 미리 그리기가 앱 비활성으로 멈춤: 다시 활성화되면 처음부터 이어 감(다 그린 탭은 건너뜀)
  private var warmUpInterrupted = false
  // 미리 그리기가 도는 중(다시 불려도 두 줄이 동시에 붙이지 않게)
  private var warmingUp = false
  private var activeObserver: NSObjectProtocol?
  private var memoryObserver: NSObjectProtocol?
  // 앱이 백그라운드로 갈 때 찍어 둔 화면(돌아와서 WebView 웹 프로세스가 끝나 다시 불러올 때 덮개로 씀, #611)
  private var backgroundSnapshot: UIView?
  private var snapshotExpiry: DispatchWorkItem?

  public func definition() -> ModuleDefinition {
    Name("ScreenSwitch")

    OnCreate {
      self.activeObserver = NotificationCenter.default.addObserver(
        forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
      ) { [weak self] _ in
        guard let self, self.warmUpInterrupted else { return }
        self.warmUpInterrupted = false
        self.startWarmUp()
      }
      // 메모리가 부족하면 찍어 둔 화면을 버림(들고 있다 웹 프로세스 정리를 앞당기지 않게)
      self.memoryObserver = NotificationCenter.default.addObserver(
        forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main
      ) { [weak self] _ in
        self?.backgroundSnapshot = nil
      }
    }

    OnDestroy {
      if let observer = self.activeObserver { NotificationCenter.default.removeObserver(observer) }
      if let observer = self.memoryObserver { NotificationCenter.default.removeObserver(observer) }
    }

    OnAppEntersBackground {
      self.snapshotExpiry?.cancel()
      self.backgroundSnapshot = Self.keyWindow()?.screen.snapshotView(afterScreenUpdates: false)
    }

    OnAppBecomesActive {
      self.snapshotExpiry?.cancel()
      guard self.backgroundSnapshot != nil else { return }
      let work = DispatchWorkItem { [weak self] in self?.backgroundSnapshot = nil }
      self.snapshotExpiry = work
      DispatchQueue.main.asyncAfter(deadline: .now() + backgroundSnapshotTTL, execute: work)
    }

    // 지금 화면 전체(상태 바 포함)를 사진으로 덮음. 새 화면을 받는 동안 그 아래에서 바뀜
    // label: VoiceOver가 덮는 동안 읽는 안내, cap: 끝 신호가 없을 때 치우는 상한(초)
    AsyncFunction("begin") { (label: String?, cap: Double?) -> Bool in
      guard !self.busy, !UIAccessibility.isReduceMotionEnabled, let window = Self.keyWindow() else {
        return false
      }
      let snapshot = window.screen.snapshotView(afterScreenUpdates: false)
      self.addCover(snapshot, to: window, label: label ?? "번치를 바꾸는 중", cap: cap ?? coverCap)
      return true
    }.runOnQueue(.main)

    // 백그라운드로 갈 때 찍어 둔 화면으로 덮음(돌아와서 다시 불러오는 동안 흰 화면 대신). 찍은 화면이 없거나 오래됐으면 false
    AsyncFunction("coverWithBackgroundSnapshot") { (label: String?, cap: Double?) -> Bool in
      guard !self.busy, let snapshot = self.backgroundSnapshot, let window = Self.keyWindow() else {
        return false
      }
      self.backgroundSnapshot = nil
      self.snapshotExpiry?.cancel()
      self.addCover(snapshot, to: window, label: label ?? "화면을 다시 불러오는 중", cap: cap ?? coverCap)
      return true
    }.runOnQueue(.main)

    // 덮개를 제자리에서 흐리게 걷음(로그아웃·온보딩 완료·다시 불러오기, #611). 동작 줄이기면 바로 치움
    AsyncFunction("fadeOut") { (promise: Promise) in
      self.capWork?.cancel()
      guard let cover = self.cover else {
        self.removeCover()
        promise.resolve(nil)
        return
      }
      self.cover = nil
      let duration = UIAccessibility.isReduceMotionEnabled ? 0 : fadeDuration
      UIView.animate(withDuration: duration, delay: 0, options: [.curveEaseOut]) {
        cover.alpha = 0
      } completion: { _ in
        cover.removeFromSuperview()
        self.busy = false
        promise.resolve(nil)
        // 바뀐 화면을 VoiceOver가 처음부터 읽게
        UIAccessibility.post(notification: .screenChanged, argument: nil)
      }
    }.runOnQueue(.main)

    AsyncFunction("finish") { (promise: Promise) in
      self.capWork?.cancel()
      guard let cover = self.cover, let window = Self.keyWindow(),
        let content = window.rootViewController?.view
      else {
        self.removeCover()
        promise.resolve(nil)
        return
      }
      self.cover = nil
      let width = window.bounds.width
      let background = window.backgroundColor
      window.backgroundColor = .black
      content.layer.cornerRadius = cardRadius
      content.layer.cornerCurve = .continuous
      content.layer.masksToBounds = true
      content.transform = CGAffineTransform(translationX: width, y: 0).scaledBy(x: cardScale, y: cardScale)
      UIView.animate(withDuration: slideDuration, delay: 0, options: [.curveEaseOut]) {
        cover.transform = CGAffineTransform(translationX: -width, y: 0)
        content.transform = CGAffineTransform(scaleX: cardScale, y: cardScale)
      } completion: { _ in
        cover.removeFromSuperview()
        // 커지기 시작할 때 끝을 알림: JS가 상태 바를 커지는 동안 함께 다시 보임(다 커진 뒤 따로 나타나면 깜빡여 보임, #532)
        promise.resolve(nil)
        UIView.animate(withDuration: growDuration, delay: 0, options: [.curveEaseOut]) {
          content.transform = .identity
          content.layer.cornerRadius = 0
        } completion: { _ in
          content.layer.masksToBounds = false
          window.backgroundColor = background
          self.busy = false
          // 새 번치 화면을 VoiceOver가 처음부터 읽게
          UIAccessibility.post(notification: .screenChanged, argument: nil)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("cancel") { () in
      self.removeCover()
    }.runOnQueue(.main)

    // 선택되지 않은 탭 WebView는 창에 붙을 때에야 WKWebView를 만들고 주소를 불러옴(react-native-webview). 처음 누르면 그때부터 불러와 늦음(#532, #608)
    // 지금 화면 뒤(가장 아래)에 차례로 붙여 탭마다 웹이 다 그릴 때까지 둠. 스플래시가 닫힌 뒤 쉘 JS가 부름(뒤 탭의 준비 신호가 스플래시를 닫지 않게)
    // 붙인 탭이 다 그리기를 기다리지 않고 바로 다음 탭을 붙임(앱을 켜고 곧 누른 탭도 그려져 있게, #664)
    AsyncFunction("warmUpTabs") { () in
      self.startWarmUp()
    }.runOnQueue(.main)
  }

  private func startWarmUp() {
    guard !warmingUp, let window = Self.keyWindow(), let controller = Self.findTabBarController(window.rootViewController) else {
      return
    }
    warmingUp = true
    warmUp(controller, index: 0)
  }

  // 탭마다 차례로 붙임: 지금 탭·이미 창에 붙은 탭·다 그린 탭은 건너뜀. 탭 화면이 창에서 떨어지면 멈추고, 앱이 비활성이면 멈췄다가 활성화될 때 이어 감
  private func warmUp(_ controller: UITabBarController, index: Int) {
    let children = controller.viewControllers ?? []
    guard index < children.count, controller.view.window != nil else {
      warmingUp = false
      return
    }
    guard UIApplication.shared.applicationState == .active else {
      warmingUp = false
      warmUpInterrupted = true
      return
    }
    let child = children[index]
    guard child !== controller.selectedViewController, child.isViewLoaded, child.view.window == nil else {
      warmUp(controller, index: index + 1)
      return
    }
    var settled = false
    let proceed = { [weak self, weak controller] (ready: Bool?) in
      guard !settled else { return }
      settled = true
      guard let self, let controller else {
        self?.warmingUp = false
        return
      }
      if ready == false {
        self.attach(child, to: controller, index: index)
      } else {
        self.warmUp(controller, index: index + 1)
      }
    }
    // 응답이 늦으면 다음 탭으로(늦게 온 응답은 무시)
    DispatchQueue.main.asyncAfter(deadline: .now() + readyCheckCap) { proceed(nil) }
    Self.isAppReady(child.view) { ready in proceed(ready) }
  }

  private func attach(_ child: UIViewController, to controller: UITabBarController, index: Int) {
    // 확인 응답을 기다리는 사이 바뀐 상태를 다시 봄(탭 화면이 떨어졌거나 앱이 비활성이면 붙이지 않음)
    guard controller.view.window != nil else {
      warmingUp = false
      return
    }
    guard UIApplication.shared.applicationState == .active else {
      warmingUp = false
      warmUpInterrupted = true
      return
    }
    guard child !== controller.selectedViewController, child.view.window == nil else {
      warmUp(controller, index: index + 1)
      return
    }
    let host = controller.view!
    let view = child.view!
    let hidden = view.accessibilityElementsHidden
    // 붙여 둔 동안 VoiceOver가 뒤 탭을 읽지 않게
    view.accessibilityElementsHidden = true
    view.frame = host.bounds
    host.insertSubview(view, at: 0)
    // 이 탭이 다 그리기를 기다리지 않고 다음 탭으로(각 탭은 아래 check가 따로 뗌)
    warmUp(controller, index: index + 1)
    let deadline = Date().addingTimeInterval(warmUpCap)
    var detached = false
    // 그사이 그 탭을 골랐으면 떼지 않음(iOS가 옮겨 갔거나 아직 같은 자리에 둔 채 보이는 중)
    let detach = { [weak self, weak controller, weak child] (interrupted: Bool) in
      guard !detached else { return }
      detached = true
      view.accessibilityElementsHidden = hidden
      if view.superview === host, let controller, child !== controller.selectedViewController {
        view.removeFromSuperview()
      }
      // 앱이 비활성이 되어 뗐으면 다시 활성화될 때 처음부터 다시 돎(다 그린 탭은 건너뜀)
      if interrupted {
        self?.warmingUp = false
        self?.warmUpInterrupted = true
      }
    }
    func check() {
      // 그 탭을 골랐으면 바로 끝냄(같은 자리에 둔 채 보여도 VoiceOver 감춤을 오래 두지 않게)
      guard view.superview === host, child !== controller.selectedViewController else {
        detach(false)
        return
      }
      if UIApplication.shared.applicationState != .active {
        detach(true)
        return
      }
      Self.isAppReady(view) { ready in
        if ready || Date() >= deadline {
          detach(false)
        } else {
          DispatchQueue.main.asyncAfter(deadline: .now() + warmUpPoll, execute: check)
        }
      }
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + warmUpPoll, execute: check)
    // 확인 응답이 끝내 오지 않아도(웹 프로세스 멈춤) 붙인 채·도는 중으로 남지 않게
    DispatchQueue.main.asyncAfter(deadline: .now() + warmUpCap + 1) { detach(false) }
  }

  // 그 탭 웹이 다 그렸는지(WKWebView가 아직 없거나 페이지가 바뀌는 중이면 false)
  private static func isAppReady(_ view: UIView, completion: @escaping (Bool) -> Void) {
    guard let webView = findWebView(view) else {
      completion(false)
      return
    }
    // 페이지와 분리된 content world에서 읽음(페이지 스크립트가 바꾼 전역에 영향받지 않게, DOM은 같음)
    webView.evaluateJavaScript(appReadyScript, in: nil, in: .defaultClient) { result in
      completion((try? result.get()) as? Bool == true)
    }
  }

  private static func findWebView(_ view: UIView) -> WKWebView? {
    if let webView = view as? WKWebView { return webView }
    for subview in view.subviews {
      if let found = findWebView(subview) { return found }
    }
    return nil
  }

  private static func findTabBarController(_ controller: UIViewController?) -> UITabBarController? {
    guard let controller else { return nil }
    if let tabs = controller as? UITabBarController { return tabs }
    for child in controller.children {
      if let found = findTabBarController(child) { return found }
    }
    return findTabBarController(controller.presentedViewController)
  }

  private func addCover(_ view: UIView, to window: UIWindow, label: String, cap: TimeInterval) {
    view.frame = window.bounds
    view.alpha = 1
    // 덮는 동안 VoiceOver가 아래 옛 화면을 탐색·활성화하지 않게
    view.isAccessibilityElement = true
    view.accessibilityLabel = label
    view.accessibilityViewIsModal = true
    window.addSubview(view)
    cover = view
    busy = true
    let work = DispatchWorkItem { [weak self] in self?.removeCover() }
    capWork = work
    DispatchQueue.main.asyncAfter(deadline: .now() + cap, execute: work)
    // VoiceOver 초점을 덮개로 옮겨 안내를 읽게 함(가려진 옛 화면 요소에 초점이 남지 않게)
    UIAccessibility.post(notification: .screenChanged, argument: view)
  }

  // 움직이지 않고 치움(취소·상한). 움직이는 중이면 그 마무리가 busy를 푼다
  private func removeCover() {
    capWork?.cancel()
    capWork = nil
    guard let cover else { return }
    cover.removeFromSuperview()
    self.cover = nil
    busy = false
    // 덮개에 있던 VoiceOver 초점을 아래 화면으로 돌려줌(상한·취소로 치울 때도)
    UIAccessibility.post(notification: .screenChanged, argument: nil)
  }

  private static func keyWindow() -> UIWindow? {
    UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .first(where: \.isKeyWindow)
  }
}
