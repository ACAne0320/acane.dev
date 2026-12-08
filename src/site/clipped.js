// Shows the full text as a tooltip only when it is cut off with an
// ellipsis; text that fits gets no tooltip. Use as onPointerEnter.
export function titleIfClipped(event) {
  const element = event.currentTarget;
  if (element.scrollWidth > element.clientWidth + 1) element.title = element.textContent.trim();
  else element.removeAttribute("title");
}
