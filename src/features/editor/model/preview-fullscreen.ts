let previewRoot: HTMLElement | null = null;

export function registerPreviewRoot(el: HTMLElement) {
  previewRoot = el;
  return () => {
    if (previewRoot === el) previewRoot = null;
  };
}

export function togglePreviewFullscreen() {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return;
  }
  void previewRoot?.requestFullscreen().catch(() => undefined);
}
