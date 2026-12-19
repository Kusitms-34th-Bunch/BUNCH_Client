import ExpoModulesCore
import UIKit
import WebKit

// BFF 요청에 붙일 인증 쿠키(운영·테스터 앱). refresh 토큰은 업로드에 필요 없어 읽지 않음
private let authCookieNames: Set<String> = ["accessToken", "accessToken_stg"]

public class UploadSessionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("UploadSession")

    // 사진함 BFF에 JSON POST(묶음 presign, #798). 인증 쿠키는 여기서 WebView 쿠키 저장소에서 붙이고 JS에는 넘기지 않음
    // 리다이렉트는 따르지 않음(붙인 쿠키가 다른 주소로 가지 않게). 응답은 상태와 본문(UTF-8, 상한 안)만
    AsyncFunction("postJson") { (url: String, body: String, userAgent: String, promise: Promise) in
      guard let target = URL(string: url), let host = target.host,
            target.scheme == "https" || target.scheme == "http" else {
        promise.reject("ERR_UPLOAD_SESSION_URL", "주소가 올바르지 않아요.")
        return
      }
      DispatchQueue.main.async {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
          let cookie = cookies
            .filter {
              authCookieNames.contains($0.name) && Self.domain($0.domain, matches: host)
                && (!$0.isSecure || target.scheme == "https")
            }
            .map { "\($0.name)=\($0.value)" }
            .joined(separator: "; ")
          var request = URLRequest(url: target, timeoutInterval: 30)
          request.httpMethod = "POST"
          request.httpShouldHandleCookies = false
          request.httpBody = Data(body.utf8)
          request.setValue("application/json", forHTTPHeaderField: "Content-Type")
          request.setValue("application/json", forHTTPHeaderField: "Accept")
          request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
          if !cookie.isEmpty { request.setValue(cookie, forHTTPHeaderField: "Cookie") }
          Self.session.dataTask(with: request) { data, response, error in
            guard error == nil, let http = response as? HTTPURLResponse else {
              promise.reject("ERR_UPLOAD_SESSION_NETWORK", "연결하지 못했어요.")
              return
            }
            let text = data.flatMap { String(data: $0.prefix(Self.maxBody), encoding: .utf8) } ?? ""
            promise.resolve(["status": http.statusCode, "body": text])
          }.resume()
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

  private static let maxBody = 256 * 1024
  private static let session = URLSession(
    configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)

  // 쿠키 domain(앞 점 포함 가능)이 그 호스트에 보내지는지
  private static func domain(_ domain: String, matches host: String) -> Bool {
    let trimmed = domain.hasPrefix(".") ? String(domain.dropFirst()) : domain
    return host == trimmed || host.hasSuffix(".\(trimmed)")
  }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}
