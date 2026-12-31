// A full-window look at one design: fit to the screen, zoom in or out, real full screen and download.
export function view(src: string, alt: string, name: string) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);
  const box = el('dialog', { className: 'viewer' });
  box.setAttribute('aria-label', 'Design preview');
  const stage = el('div', { className: 'viewer-stage' });
  const img = el('img', { src, alt, title: 'Click to zoom' });
  const size = el('input', { type: 'range', min: '50', max: '300', step: '10', value: '100' });
  size.setAttribute('aria-label', 'Image size');
  const label = el('span', { className: 'viewer-size' });
  // 100% means the whole design fits on the screen.
  const apply = () => {
    const zoom = Number(size.value) / 100;
    // 24 is the padding around the design.
    const fit = Math.min((stage.clientWidth - 24) / img.naturalWidth, (stage.clientHeight - 24) / img.naturalHeight);
    if (img.naturalWidth && fit > 0) img.style.width = `${Math.floor(img.naturalWidth * fit * zoom)}px`;
    label.textContent = `${size.value}%`;
    img.classList.toggle('zoomed', zoom > 1);
  };
  const set = (value: number) => { size.value = String(value); apply(); };
  size.oninput = apply;
  img.onload = apply;
  img.onclick = () => set(Number(size.value) > 100 ? 100 : 200);
  const button = (text: string, onclick: () => void) => el('button', { type: 'button', textContent: text, onclick });
  const bar = el('div', { className: 'viewer-bar' });
  bar.append(button('−', () => set(Number(size.value) - 25)), size, button('+', () => set(Number(size.value) + 25)), label, button('Fit', () => set(100)));
  if (box.requestFullscreen) bar.append(button('Full screen', () => { if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen().catch(() => {}); }));
  bar.append(el('a', { className: 'btn', textContent: 'Download', href: src, download: name }), Object.assign(button('Close', () => box.close()), { autofocus: true }));
  stage.append(img);
  stage.onclick = (e) => { if (e.target === stage) box.close(); };
  box.append(bar, stage);
  window.addEventListener('resize', apply);
  box.addEventListener('close', () => { window.removeEventListener('resize', apply); if (document.fullscreenElement) document.exitFullscreen(); box.remove(); });
  document.body.append(box);
  box.showModal();
  apply();
}
