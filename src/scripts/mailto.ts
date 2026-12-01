/**
 * Email links also copy the address, because a mailto: link does nothing when the browser
 * has no mail app set up. The default action still runs for people who do.
 */
export function initMailto() {
  let toast: HTMLElement | null = null;
  let timer = 0;
  const show = (text: string) => {
    if (!toast) {
      toast = document.createElement('p');
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      document.body.append(toast);
    }
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(timer);
    timer = window.setTimeout(() => toast?.classList.remove('show'), 3500);
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="mailto:"]');
    if (!a) return;
    const address = a.getAttribute('href')!.slice('mailto:'.length).split('?')[0];
    // If the clipboard is blocked or slow, still show the address after a moment.
    const wait = new Promise<never>((_, no) => setTimeout(no, 800));
    Promise.race([navigator.clipboard?.writeText(address) ?? wait, wait]).then(
      () => show(`Copied ${address} to your clipboard`),
      () => show(`My email is ${address}`),
    );
  });
}
