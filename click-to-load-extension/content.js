(() => {
  const PLACEHOLDER_CLASS = 'ctli-placeholder';
  const PROCESSED_ATTR = 'data-ctli-processed';
  const LOADED_ATTR = 'data-ctli-loaded';
  const LOADING_ATTR = 'data-ctli-loading';
  const ORIG_SRC_ATTR = 'data-ctli-original-src';
  const ORIG_SRCSET_ATTR = 'data-ctli-original-srcset';
  const BLANK_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  let observer = null;
  let enabled = true;

  function processImage(img) {
    if (img.getAttribute(PROCESSED_ATTR)) return;
    if (img.getAttribute(LOADED_ATTR)) return;
    if (img.getAttribute(LOADING_ATTR)) return;
    const src = img.getAttribute('src') || '';
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
    const w = img.getAttribute('width');
    const h = img.getAttribute('height');
    if (w && h && parseInt(w) <= 2 && parseInt(h) <= 2) return;

    // Mark processed first, before any DOM changes that trigger observer
    img.setAttribute(PROCESSED_ATTR, '1');

    img.setAttribute(ORIG_SRC_ATTR, src);
    const srcset = img.getAttribute('srcset');
    if (srcset) img.setAttribute(ORIG_SRCSET_ATTR, srcset);

    preserveDimensions(img);

    img.setAttribute('src', BLANK_SRC);
    if (srcset) img.removeAttribute('srcset');
    img.classList.add(PLACEHOLDER_CLASS);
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

    // Prevent observer from re-processing while we work
    img.setAttribute(LOADING_ATTR, '1');

    chrome.runtime.sendMessage({ type: 'allowImage', url: origSrc }, (resp) => {
      if (chrome.runtime.lastError || !resp?.ok) {
        // Allow rule failed — revert to placeholder state for retry
        img.removeAttribute(LOADING_ATTR);
        return;
      }

      // Keep placeholder styling until image actually loads
      img.setAttribute('src', origSrc);
      if (origSrcset) img.setAttribute('srcset', origSrcset);

      img.onload = () => {
        img.setAttribute(LOADED_ATTR, '1');
        img.removeAttribute(PROCESSED_ATTR);
        img.removeAttribute(LOADING_ATTR);
        img.classList.remove(PLACEHOLDER_CLASS);
        img.removeAttribute(ORIG_SRC_ATTR);
        img.removeAttribute(ORIG_SRCSET_ATTR);
        if (img.style.minWidth === '100px') img.style.minWidth = '';
        if (img.style.minHeight === '60px') img.style.minHeight = '';
        img.onload = null;
        img.onerror = null;
      };

      img.onerror = () => {
        // Image failed to load — revert to placeholder for retry
        img.setAttribute('src', BLANK_SRC);
        if (origSrcset) img.removeAttribute('srcset');
        img.removeAttribute(LOADING_ATTR);
        img.onload = null;
        img.onerror = null;
      };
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
    document.querySelectorAll(`img[${PROCESSED_ATTR}], img[${LOADING_ATTR}]`).forEach((img) => {
      const origSrc = img.getAttribute(ORIG_SRC_ATTR);
      const origSrcset = img.getAttribute(ORIG_SRCSET_ATTR);
      img.classList.remove(PLACEHOLDER_CLASS);
      img.removeAttribute(PROCESSED_ATTR);
      img.removeAttribute(LOADING_ATTR);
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
          if (img.getAttribute(LOADED_ATTR)) continue;
          if (img.getAttribute(LOADING_ATTR)) continue;
          if (img.getAttribute(PROCESSED_ATTR)) continue;
          processImage(img);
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
