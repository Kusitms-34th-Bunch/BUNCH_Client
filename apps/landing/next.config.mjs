/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // CI는 앞 단계(tsc)에서 타입 검사를 하므로 빌드 안의 검사를 건너뜀. 배포 빌드는 이 값이 없어 그대로 검사(결정 036)
  typescript: { ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === 'true' },
  // next dev가 AGENTS.md에 넣는 안내 블록 끄기(저장소 agent 문서는 docs/·AGENTS.md 라우팅이 정본)
  agentRules: false,
};

export default nextConfig;
