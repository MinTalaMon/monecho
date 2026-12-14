// One directly accessed Next.js server. Never trust client-supplied forwarding headers.
export function budget(perMinute: number) {
  let remaining = perMinute;
  let reset = Date.now() + 60_000;
  return () => {
    if (Date.now() >= reset) {
      reset = Date.now() + 60_000;
      remaining = perMinute;
    }
    if (remaining === 0) return false;
    remaining--;
    return true;
  };
}

export const allowSearch = budget(240);
export const allowSuggestions = budget(600);
