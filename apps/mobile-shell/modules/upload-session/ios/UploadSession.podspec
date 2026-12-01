Pod::Spec.new do |s|
  s.name           = 'UploadSession'
  s.version        = '1.0.0'
  s.summary        = '사진함 백그라운드 업로드의 인증 쿠키 읽기와 앱을 떠난 직후 작업 이어 가기(#660)'
  s.license        = 'UNLICENSED'
  s.author         = 'Bunch'
  s.homepage       = 'https://github.com/Kusitms-34th-Bunch/BUNCH_Client'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'UIKit', 'WebKit'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
