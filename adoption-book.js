let adoptionBookCatId;

function adoptionBookIndex(cats) {
  return Math.max(0,cats.findIndex(cat => cat.id === adoptionBookCatId));
}

function adoptionBookSpread(cat) {
  const name = esc(cat.name);
  return '<div class="adoption-book-copy">' +
    '<p class="adoption-book-code">' + esc(cat.status) + ' · ' + esc(cat.age) + ' · ' + esc(cat.sex) + '</p>' +
    '<h3>' + name + '</h3>' + para(cat.story) +
    '<div class="adoption-book-traits">' + icon('paw') + '<span>' + esc(cat.traits) + '</span></div>' +
    '</div><div class="adoption-book-portrait">' +
    '<a class="adoption-book-photo" href="' + joinPath('adopt',cat.id) + '" aria-label="查看' + name + '的领养档案">' +
    picture(cat) + '<span class="motion-label">查看' + name + '的档案</span></a></div>';
}

function adoptionBookStatus(cats, index) {
  return '第 ' + (index + 1) + ' 页 / 共 ' + cats.length + ' 页 · ' + cats[index].name;
}

function renderAdoptionBook(cats) {
  const index = adoptionBookIndex(cats);
  const hasPages = cats.length > 1;
  return '<section class="adoption-book" aria-labelledby="adoption-book-title" data-adopt-page="' + index + '">' +
    '<div class="adoption-book-heading"><div><h2 id="adoption-book-title">猫咪领养图册</h2>' +
    '<p class="adoption-book-tip">点击照片查看领养档案' +
    (hasPages ? '<span class="adoption-book-mouse-tip">，移到右页页角可翻页</span>' : '') + '。</p></div></div>' +
    '<div class="adoption-book-frame"><div class="adoption-book-spread">' + adoptionBookSpread(cats[index]) + '</div>' +
    (hasPages ? '<button type="button" class="adoption-book-edge" data-adopt-step="1" tabindex="-1" aria-label="翻到下一页"><span aria-hidden="true">翻页 ›</span></button>' : '') +
    '</div><div class="adoption-book-nav">' +
    (hasPages ? '<button type="button" class="secondary" data-adopt-step="-1">‹ 上一页</button>' : '') +
    '<p class="adoption-book-position" role="status" aria-live="polite" aria-atomic="true">' + esc(adoptionBookStatus(cats,index)) + '</p>' +
    (hasPages ? '<button type="button" class="secondary" data-adopt-step="1">下一页 ›</button>' : '') + '</div></section>';
}

function mountAdoptionBook(book, cats) {
  let index = adoptionBookIndex(cats);
  adoptionBookCatId = cats[index].id;
  if (cats.length === 1) return;
  const frame = book.querySelector('.adoption-book-frame');
  const spread = book.querySelector('.adoption-book-spread');
  const status = book.querySelector('.adoption-book-position');
  const edge = book.querySelector('.adoption-book-edge');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const singlePage = matchMedia('(max-width: 620px)');
  let hoverTimer;
  let flippedOnHover = false;
  let turnAnimation;

  function turn(step) {
    const oldPortrait = spread.lastElementChild;
    index = (index + step + cats.length) % cats.length;
    adoptionBookCatId = cats[index].id;
    book.dataset.adoptPage = index;
    spread.innerHTML = adoptionBookSpread(cats[index]);
    status.textContent = adoptionBookStatus(cats,index);
    turnAnimation?.cancel();
    if (reducedMotion.matches || !frame.animate) return;

    const portrait = step > 0 ? oldPortrait : spread.lastElementChild;
    const overlay = document.createElement('div');
    overlay.className = 'adoption-book-turn';
    overlay.setAttribute('aria-hidden','true');
    overlay.inert = true;
    const front = portrait.cloneNode(true);
    front.classList.add('adoption-book-turn-front');
    const back = document.createElement('div');
    back.className = 'adoption-book-turn-back';
    overlay.append(front,back);
    frame.append(overlay);

    const rest = {transform:'rotateY(0deg)'};
    const turned = {transform:'rotateY(' + (singlePage.matches ? '-90deg' : '-173deg') + ')'};
    turnAnimation = overlay.animate(step > 0 ? [rest,turned] : [turned,rest], {
      duration: 535,
      easing: 'cubic-bezier(.42,.12,.24,1)',
      fill: 'both',
    });
    turnAnimation.finished.then(() => overlay.remove(), () => overlay.remove());
  }

  book.addEventListener('click', event => {
    const control = event.target.closest('[data-adopt-step]');
    if (!control) return;
    clearTimeout(hoverTimer);
    if (control === edge && flippedOnHover) return;
    turn(Number(control.dataset.adoptStep));
  });

  const onPageEdge = target => target?.closest?.('.adoption-book-edge') || target?.matches?.('.adoption-book-portrait');

  frame.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || singlePage.matches || reducedMotion.matches ||
        !onPageEdge(event.target) || onPageEdge(event.relatedTarget) || flippedOnHover ||
        spread.contains(document.activeElement)) return;
    hoverTimer = setTimeout(() => {
      if (!book.isConnected) return;
      flippedOnHover = true;
      turn(1);
    }, 200);
  });
  frame.addEventListener('pointerout', event => {
    if (event.pointerType !== 'mouse' || !onPageEdge(event.target) || onPageEdge(event.relatedTarget)) return;
    clearTimeout(hoverTimer);
    flippedOnHover = false;
  });
}
