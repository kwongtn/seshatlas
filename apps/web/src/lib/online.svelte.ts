// Network status for the offline banner. `navigator.onLine` can be optimistic; a failed request
// (NETWORK_ERROR) also marks the app offline until the next `online` event.
let online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => (online = true));
  window.addEventListener('offline', () => (online = false));
}

export const network = {
  get online(): boolean {
    return online;
  },
  markOffline() {
    online = false;
  },
};
