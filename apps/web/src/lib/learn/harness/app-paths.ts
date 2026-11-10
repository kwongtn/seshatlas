// The harness has no router; the only thing the shared Beginner-mode code asks of `$app/paths` is a path to resolve.
export const resolve = (path: string): string => path;
