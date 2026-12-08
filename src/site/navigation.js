// Lets code outside the router (the console) move between pages the same
// way a click on a link does. App registers the implementation on mount.
let impl = null;

export function setNavigator(next) {
  impl = next;
}

export function navigate(href) {
  if (impl) impl.go(href);
  else window.location.assign(href);
}

// Re-renders the current page with fresh data, keeping the scroll position.
export function refresh() {
  impl?.refresh();
}
