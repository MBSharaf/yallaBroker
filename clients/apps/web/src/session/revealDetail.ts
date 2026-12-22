/** On a phone the details are below the list, so a choice in the list moves the page to them. */
export function revealDetail() {
  if (window.innerWidth >= 768) return;
  requestAnimationFrame(() => document.getElementById('detail')?.scrollIntoView({ block: 'start' }));
}
