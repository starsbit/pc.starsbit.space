// One shared request per page load, even if about.txt is closed and reopened.
let visitPromise;

export function recordPageVisit() {
  if (!visitPromise) {
    visitPromise = fetch('/api/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(4000),
    }).then(async (response) => {
      if (!response.ok) throw new Error('Visit counter unavailable');
      const data = await response.json();
      if (!Number.isSafeInteger(data.visits) || data.visits < 0) throw new Error('Invalid visit count');
      return data.visits;
    }).catch(() => null);
  }
  return visitPromise;
}
