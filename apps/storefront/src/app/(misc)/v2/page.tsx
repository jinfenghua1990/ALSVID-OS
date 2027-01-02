import { permanentRedirect } from 'next/navigation';

// 无语言前缀的新版入口 /v2 不再 404，308 到德语新版首页（与根路径 / 同口径）。
export default function V2RootPage() {
  permanentRedirect('/de/v2');
}
