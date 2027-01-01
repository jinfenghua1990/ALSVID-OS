// A cache callback does not verify a rendered page or any preview receipts.
export function releaseNotice(action, result) {
  const refresh = result?.storefrontRevalidate;
  if (refresh?.ok === true && !refresh.skipped) {
    return action + '。缓存回调已确认，请打开前台核对实际页面。';
  }
  const state = refresh?.skipped ? '已跳过' : refresh?.ok === false ? '失败' : '未确认';
  return action + '。前台缓存刷新' + state + '，访客可能仍看到旧内容，请检查刷新配置并重试刷新。';
}
