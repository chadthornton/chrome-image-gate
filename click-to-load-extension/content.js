(() => {
  const PLACEHOLDER_CLASS = 'ctli-placeholder';
  const PROCESSED_ATTR = 'data-ctli-processed';
  const LOADED_ATTR = 'data-ctli-loaded'; // marks images user has clicked to load
  const ORIG_SRC_ATTR = 'data-ctli-original-src';
  const ORIG_SRCSET_ATTR = 'data-ctli-original-srcset';
  const BLANK_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  let observer = null;
  let enabled = true;

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function processImage(img) {
    if (img.getAttribute(PROCESSED_ATTR)) return;
    if (img.getAttribute(LOADED_ATTR)) return; // user already chose to load this
    const src = img.getAttribute('src') || '';
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
    // Skip tiny tracking pixels
    const w = img.getAttribute('width');
    const h = img.getAttribute('height');
    if (w && h && parseInt(w) <= 2 && parseInt(h) <= 2) return;

    img.setAttribute(ORIG_SRC_ATTR, src);
    const srcset = img.getAttribute('srcset');
    if (srcset) img.setAttribute(ORIG_SRCSET_ATTR, srcset);

    preserveDimensions(img);

    img.setAttribute('src', BLANK_SRC);
    if (srcset) img.removeAttribute('srcset');
    img.classList.add(PLACEHOLDER_CLASS);
    img.setAttribute(PROCESSED_ATTR, '1');
  }

  function preserveDimensions(img) {
    const attrW = img.getAttribute('width');
    const attrH = img.getAttribute('height');
    const styleW = img.style.width;
    const styleH = img.style.height;

    if ((attrW && attrH) || (styleW && styleH)) return;

    const rect = img.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      if (!img.style.width) img.style.width = `${rect.width}px`;
      if (!img.style.height) img.style.height = `${rect.height}px`;
      return;
    }

    if (!attrW && !styleW) img.style.minWidth = '100px';
    if (!attrH && !styleH) img.style.minHeight = '60px';
  }

  function restoreImage(img) {
    const origSrc = img.getAttribute(ORIG_SRC_ATTR);
    const origSrcset = img.getAttribute(ORIG_SRCSET_ATTR);
    if (!origSrc) return;

    // Mark as user-loaded so observer won't re-process it
    img.setAttribute(LOADED_ATTR, '1');

    // Ask background to allow this URL through the network block
    const urlPattern = escapeRegex(origSrc);
    chrome.runtime.sendMessage({ type: 'allowImage', urlPattern }, () => {
      if (chrome.runtime.lastError) {
        // Fallback: just try setting src anyway
      }
      img.removeAttribute(PROCESSED_ATTR);
      img.classList.remove(PLACEHOLDER_CLASS);
      img.removeAttribute(ORIG_SRC_ATTR);
      img.removeAttribute(ORIG_SRCSET_ATTR);
      if (img.style.minWidth === '100px') img.style.minWidth = '';
      if (img.style.minHeight === '60px') img.style.minHeight = '';
      // Set src last, after allow rule is in place
      img.setAttribute('src', origSrc);
      if (origSrcset) img.setAttribute('srcset', origSrcset);
    });
  }

  function handleClick(e) {
    const img = e.target.closest(`img.${PLACEHOLDER_CLASS}`);
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    restoreImage(img);
  }

  function processExistingImages() {
    document.querySelectorAll('img').forEach(processImage);
  }

  function restoreAllImages() {
    document.querySelectorAll(`img.${PLACEHOLDER_CLASS}`).forEach((img) => {
      const origSrc = img.getAttribute(ORIG_SRC_ATTR);
      const origSrcset = img.getAttribute(ORIG_SRCSET_ATTR);
      img.classList.remove(PLACEHOLDER_CLASS);
      img.removeAttribute(PROCESSED_ATTR);
      img.removeAttribute(ORIG_SRC_ATTR);
      img.removeAttribute(ORIG_SRCSET_ATTR);
      img.removeAttribute(LOADED_ATTR);
      if (img.style.minWidth === '100px') img.style.minWidth = '';
      if (img.style.minHeight === '60px') img.style.minHeight = '';
      if (origSrc) img.setAttribute('src', origSrc);
      if (origSrcset) img.setAttribute('srcset', origSrcset);
    });
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.tagName === 'IMG') {
            processImage(node);
          } else if (node.querySelectorAll) {
            node.querySelectorAll('img').forEach(processImage);
          }
        }
        if (mutation.type === 'attributes' && mutation.target.tagName === 'IMG') {
          const img = mutation.target;
          if (img.getAttribute(LOADED_ATTR)) continue; // user loaded, leave it
          if (img.getAttribute(PROCESSED_ATTR) && img.getAttribute('src') === BLANK_SRC) continue;
          // New src set by page JS (e.g. lazy loader) — intercept it
          if (!img.getAttribute(PROCESSED_ATTR)) {
            processImage(img);
          }
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'srcset'],
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function activate() {
    enabled = true;
    startObserver();
    processExistingImages();
    document.addEventListener('click', handleClick, true);
  }

  function deactivate() {
    enabled = false;
    stopObserver();
    restoreAllImages();
    document.removeEventListener('click', handleClick, true);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'toggle') {
      if (msg.enabled) activate();
      else deactivate();
    }
  });

  chrome.runtime.sendMessage({ type: 'getState' }, (response) => {
    if (chrome.runtime.lastError) {
      activate();
      return;
    }
    if (response?.enabled !== false) {
      activate();
    }
  });
})();
