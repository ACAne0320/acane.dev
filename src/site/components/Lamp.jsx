// A status light: a small glass lamp, lit in the site's gold or switched
// off (CSS: .led). Every indicator lamp on the site uses this one.
export function Lamp({ on }) {
  return <i aria-hidden="true" className="led" data-on={on ? "" : undefined} />;
}
