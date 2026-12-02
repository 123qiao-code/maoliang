(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const targets = 'a[href], button:not(:disabled), img, .pill, .card-mark, .cat-photo, .b-portrait';
  const running = new WeakMap();
  let pendingLink;
  let pendingTimer;

  function linkLabel(link) {
    const text = [...link.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (text.length === 1) {
      const label = document.createElement('span');
      label.className = 'motion-label';
      text[0].replaceWith(label);
      label.append(text[0]);
      return label;
    }
    const label = link.querySelector('.motion-label, .account-label, h2, h3, strong, .module-copy');
    if (label) label.classList.add('motion-label');
    return label;
  }

  function play(element, frames, duration) {
    if (!element?.animate || reducedMotion.matches) return false;
    running.get(element)?.cancel();
    running.set(element, element.animate(frames, {duration, easing: 'linear'}));
    return true;
  }

  const hoverFrames = [
    {scale: '1', offset: 0, easing: 'ease-out'},
    {scale: '1.10', offset: .28, easing: 'ease-out'},
    {scale: '1.035', offset: .57, easing: 'ease-in-out'},
    {scale: '1.05', offset: .76, easing: 'ease-out'},
    {scale: '1.04', offset: 1},
  ];
  const clickFrames = [
    {scale: '.98', offset: 0, easing: 'ease-out'},
    {scale: '1.15', offset: .37, easing: 'ease-out'},
    {scale: '1.07', offset: .77, easing: 'ease-in-out'},
    {scale: '1.09', offset: 1},
  ];

  function hoverPart(target) {
    if (target.matches('a')) return linkLabel(target);
    return target.querySelector('.spring-icon') || target;
  }

  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const target = event.target.closest(targets);
    if (!target || target === event.relatedTarget?.closest?.(targets) || target === pendingLink) return;
    const element = hoverPart(target);
    if (!element?.animate) return;
    play(element, [{...hoverFrames[0], scale: getComputedStyle(element).scale}, ...hoverFrames.slice(1)], 250);
    running.get(element).effect.updateTiming({fill: 'forwards'});
  });

  document.addEventListener('pointerout', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const target = event.target.closest(targets);
    if (!target || target === event.relatedTarget?.closest?.(targets) || target === pendingLink) return;
    const element = hoverPart(target);
    if (!element || !running.has(element)) return;
    const scale = getComputedStyle(element).scale;
    play(element, [{scale, easing: 'ease-out'}, {scale: '1'}], 145);
  });

  function clearPending() {
    clearTimeout(pendingTimer);
    pendingLink = undefined;
  }

  window.addEventListener('hashchange', clearPending);
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#"]:not(.skip)');
    if (!link || link.target || link.hasAttribute('download') || reducedMotion.matches) return;
    if (!play(linkLabel(link), clickFrames, 175)) return;
    event.preventDefault();
    clearPending();
    pendingLink = link;
    pendingTimer = setTimeout(() => {
      clearPending();
      go(link.getAttribute('href'));
    }, 175);
  });
})();
