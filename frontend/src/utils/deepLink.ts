/* Navigate via the #tab= deep-link router in App.tsx. Re-dispatches the
   hashchange event when the hash is already set, since assigning an identical
   value would otherwise be a no-op. */
export const deepLink = (hash: string) => {
  if (window.location.hash === `#${hash}`) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
};
