import { AsyncLocalStorage } from 'node:async_hooks';

// Request-local flag; never accepted from URL query parameters or cookies.
// Call the real route renderers directly while preparing shell review content.
const shellReview = new AsyncLocalStorage<true>();
export const isShellReviewVisualOnly = () => shellReview.getStore() === true;
export function renderForShellReview<T>(render: () => T): T {
  return shellReview.run(true, render);
}
