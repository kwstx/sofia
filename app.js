/**
 * FORMLESS AI — Interactive Handlers & Query Bar
 */

document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const btnMakeRequest = document.getElementById('btnMakeRequest');
  const btnExplore = document.getElementById('btnExplore');
  const btnStartBuilding = document.getElementById('btnStartBuilding');
  const btnSubmitRequest = document.getElementById('btnSubmitRequest');
  const queryInput = document.getElementById('queryInput');

  // Modal elements
  const requestModal = document.getElementById('requestModal');
  const modalClose = document.getElementById('modalClose');
  const requestForm = document.getElementById('requestForm');
  const taskDescInput = document.getElementById('taskDesc');
  const taskLocInput = document.getElementById('taskLoc');
  const taskTypeSelect = document.getElementById('taskType');
  const toastPopup = document.getElementById('toastPopup');

  // Dropdown elements
  const locationWrapper = document.getElementById('locationDropdownWrapper');
  const locationTrigger = document.getElementById('locationTrigger');
  const currentLocation = document.getElementById('currentLocation');
  const locationPopover = document.getElementById('locationPopover');

  const categoryWrapper = document.getElementById('categoryDropdownWrapper');
  const categoryTrigger = document.getElementById('categoryTrigger');
  const currentCategory = document.getElementById('currentCategory');
  const categoryPopover = document.getElementById('categoryPopover');

  // Overlay Comparison elements
  const btnDiffToggle = document.getElementById('btnDiffToggle');
  const diffStatus = document.getElementById('diffStatus');
  const referenceOverlay = document.getElementById('referenceOverlay');

  // --- Location Dropdown ---
  if (locationTrigger && locationWrapper) {
    locationTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = locationWrapper.classList.toggle('is-open');
      locationTrigger.setAttribute('aria-expanded', isOpen);
      if (categoryWrapper) categoryWrapper.classList.remove('is-open');
    });

    if (locationPopover) {
      locationPopover.addEventListener('click', (e) => {
        const option = e.target.closest('.dropdown-option');
        if (!option) return;
        const val = option.getAttribute('data-value');
        if (currentLocation) currentLocation.textContent = val;
        locationPopover.querySelectorAll('.dropdown-option').forEach(el => el.classList.remove('is-selected'));
        option.classList.add('is-selected');
        locationWrapper.classList.remove('is-open');
        locationTrigger.setAttribute('aria-expanded', 'false');
      });
    }
  }

  // --- Category Dropdown ---
  if (categoryTrigger && categoryWrapper) {
    categoryTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = categoryWrapper.classList.toggle('is-open');
      categoryTrigger.setAttribute('aria-expanded', isOpen);
      if (locationWrapper) locationWrapper.classList.remove('is-open');
    });

    if (categoryPopover) {
      categoryPopover.addEventListener('click', (e) => {
        const option = e.target.closest('.dropdown-option');
        if (!option) return;
        const val = option.getAttribute('data-value');
        if (currentCategory) currentCategory.textContent = val;
        categoryPopover.querySelectorAll('.dropdown-option').forEach(el => el.classList.remove('is-selected'));
        option.classList.add('is-selected');
        categoryWrapper.classList.remove('is-open');
        categoryTrigger.setAttribute('aria-expanded', 'false');
      });
    }
  }

  // Close dropdowns on outside click
  document.addEventListener('click', () => {
    if (locationWrapper) locationWrapper.classList.remove('is-open');
    if (categoryWrapper) categoryWrapper.classList.remove('is-open');
  });

  // --- Modal Open / Close ---
  function openModal(desc, loc, type) {
    if (!requestModal) return;
    if (desc && taskDescInput) taskDescInput.value = desc;
    if (loc && taskLocInput) taskLocInput.value = loc;
    if (type && taskTypeSelect) {
      for (let i = 0; i < taskTypeSelect.options.length; i++) {
        if (taskTypeSelect.options[i].text.includes(type) || taskTypeSelect.options[i].value === type) {
          taskTypeSelect.selectedIndex = i;
          break;
        }
      }
    }
    requestModal.classList.add('is-open');
    requestModal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    if (!requestModal) return;
    requestModal.classList.remove('is-open');
    requestModal.setAttribute('aria-hidden', 'true');
  }

  if (btnMakeRequest) {
    btnMakeRequest.addEventListener('click', () => {
      openModal(queryInput ? queryInput.value : '', currentLocation ? currentLocation.textContent : '', currentCategory ? currentCategory.textContent : '');
    });
  }

  if (btnSubmitRequest) {
    btnSubmitRequest.addEventListener('click', () => {
      openModal(queryInput ? queryInput.value : '', currentLocation ? currentLocation.textContent : '', currentCategory ? currentCategory.textContent : '');
    });
  }

  if (btnExplore) {
    btnExplore.addEventListener('click', () => {
      showToast('Exploring the Formless AI agent-to-human network...');
    });
  }

  if (btnStartBuilding) {
    btnStartBuilding.addEventListener('click', () => {
      openModal('API Integration Task', 'Global', 'Inspection');
    });
  }

  if (modalClose) modalClose.addEventListener('click', closeModal);

  if (requestModal) {
    requestModal.addEventListener('click', (e) => {
      if (e.target === requestModal) closeModal();
    });
  }

  // Handle form submission
  if (requestForm) {
    requestForm.addEventListener('submit', (e) => {
      e.preventDefault();
      closeModal();
      showToast(`Task "${taskDescInput ? taskDescInput.value : 'Request'}" dispatched to human coordinator node.`);
    });
  }

  // Toast handler
  let toastTimer = null;
  function showToast(msg) {
    if (!toastPopup) return;
    toastPopup.textContent = msg;
    toastPopup.classList.add('is-active');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastPopup.classList.remove('is-active');
    }, 4000);
  }

  // --- Pixel Comparison Overlay Toggle ---
  function toggleOverlay() {
    if (!referenceOverlay || !diffStatus) return;
    const isVisible = referenceOverlay.classList.toggle('is-visible');
    diffStatus.textContent = isVisible ? '50% Match' : 'Off';
    diffStatus.classList.toggle('is-active', isVisible);
  }

  if (btnDiffToggle) btnDiffToggle.addEventListener('click', toggleOverlay);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
    if ((e.key === 'o' || e.key === 'O') && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      toggleOverlay();
    }
  });
});
