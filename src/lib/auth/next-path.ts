/** Where to go after logging in: only addresses inside this app are accepted. */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/(?![/\\])[\w\-./?=&%]*$/.test(next) && !next.startsWith('/login') && !next.startsWith('/api') ? next : '/';
}
