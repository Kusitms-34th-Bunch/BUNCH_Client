import ExpoModulesCore
import UIKit
import WebKit

// 백그라운드 업로드가 붙일 인증 쿠키(운영·테스터 앱). refresh 토큰은 업로드에 필요 없어 읽지 않음
private let authCookieNames: Set<String> = ["accessToken", "accessToken_stg"]

public class UploadSessionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("UploadSession")

    // WebView 쿠키 저장소에서 그 주소로 갈 인증 쿠키만 Cookie 헤더 값으로(없으면 nil). 값은 로그에 남기지 않음
    AsyncFunction("authCookieHeader") { (url: String, promise: Promise) in
      guard let host = URL(string: url)?.host else {
        promise.resolve(nil)
        return
      }
      DispatchQueue.main.async {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
          let header = cookies
            .filter { authCookieNames.contains($0.name) && Self.domain($0.domain, matches: host) }
            .map { "\($0.name)=\($0.value)" }
            .joined(separator: "; ")
          promise.resolve(header.isEmpty ? nil : header)
        }
      }
    }

    // 앱을 떠난 직후에도 가공·전송 넣기를 잠시 이어 가게 함(시스템이 정한 시간 안, 보통 30초 안팎). 끝나면 반드시 end
    // beginBackgroundTask는 어느 스레드에서 불러도 됨(메인 스레드를 동기로 기다리면 JS와 교착할 수 있어 바로 부름)
    Function("beginBackgroundTask") { () -> Int in
      var id = UIBackgroundTaskIdentifier.invalid
      id = UIApplication.shared.beginBackgroundTask(withName: "photo-upload") {
        UIApplication.shared.endBackgroundTask(id)
        id = .invalid
      }
      return id.rawValue
    }

    Function("endBackgroundTask") { (rawValue: Int) in
      let id = UIBackgroundTaskIdentifier(rawValue: rawValue)
      guard id != .invalid else { return }
      DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(id) }
    }
  }

  // 쿠키 domain(앞 점 포함 가능)이 그 호스트에 보내지는지
  private static func domain(_ domain: String, matches host: String) -> Bool {
    let trimmed = domain.hasPrefix(".") ? String(domain.dropFirst()) : domain
    return host == trimmed || host.hasSuffix(".\(trimmed)")
  }
}
