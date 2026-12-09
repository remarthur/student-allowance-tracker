// IndexedDB Setup for high-capacity photo & dictionary storage
const DB_NAME = 'LexiVaultDB';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

let db;
let allEntries = [];
let activeFilter = 'all';
let currentImageBase64 = '';
let selectedEntryId = null;

// DOM Elements
const vaultGrid = document.getElementById('vaultGrid');
const emptyState = document.getElementById('emptyState');
const entryCount = document.getElementById('entryCount');
const searchInput = document.getElementById('searchInput');
const filterPills = document.getElementById('filterPills');

// Modal Elements
const entryModal = document.getElementById('entryModal');
const entryForm = document.getElementById('entryForm');
const imageInput = document.getElementById('imageInput');
const imagePreview = document.getElementById('imagePreview');
const dropPrompt = document.getElementById('dropPrompt');
const dropZone = document.getElementById('dropZone');

// Detail Modal Elements
const detailModal = document.getElementById('detailModal');

// 1. Initialize IndexedDB
function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = (event) => {
      db = event.target.result;
      resolve(db);
    };

    request.onerror = (event) => {
      console.error('IndexedDB error:', event.target.error);
      reject(event.target.error);
    };
  });
}

// 2. Database CRUD Helpers
function getAllEntriesFromDB() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result.sort((a, b) => b.createdAt - a.createdAt));
    req.onerror = () => reject(req.error);
  });
}

function saveEntryToDB(entry) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteEntryFromDB(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// 3. Compress & Resize Image so phone photos load fast & save space
function compressImage(file, maxWidth = 1000, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// 4. Seed Starter Entries on First Visit
async function seedStarterData() {
  const existing = await getAllEntriesFromDB();
  if (existing.length > 0) return existing;

  const starters = [
    {
      id: 'starter-1',
      title: 'Apricity',
      category: 'dictionary',
      phonetic: '/əˈprɪsɪti/ • noun',
      meaning: 'The warmth of the sun in winter. A rare, comforting word for that crisp golden sunlight you feel on a chilly morning.',
      tags: ['vocabulary', 'sunlight', 'aesthetic'],
      image: '',
      createdAt: Date.now()
    },
    {
      id: 'starter-2',
      title: 'Welcome to Your Vault',
      category: 'memory',
      phonetic: 'Personal Archive',
      meaning: 'Tap "+ Add Entry" at the top to upload photos from your phone or computer, save definitions, and build your personal memory library.',
      tags: ['guide', 'memories'],
      image: '',
      createdAt: Date.now() - 1000
    }
  ];

  for (const item of starters) {
    await saveEntryToDB(item);
  }
  return starters;
}

// 5. Render Vault Grid
function renderVault() {
  const query = searchInput.value.trim().toLowerCase();

  const filtered = allEntries.filter((item) => {
    const matchesCategory = activeFilter === 'all' || item.category === activeFilter;
    const matchesSearch =
      item.title.toLowerCase().includes(query) ||
      item.meaning.toLowerCase().includes(query) ||
      (item.phonetic && item.phonetic.toLowerCase().includes(query)) ||
      item.tags.some((t) => t.toLowerCase().includes(query));

    return matchesCategory && matchesSearch;
  });

  entryCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} shown`;

  if (filtered.length === 0) {
    vaultGrid.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  const categoryLabels = {
    memory: '📸 Memory',
    dictionary: '📖 Dictionary',
    concept: '💡 Concept'
  };

  vaultGrid.innerHTML = filtered
    .map((item) => {
      const initial = item.title.charAt(0).toUpperCase();
      const mediaHTML = item.image
        ? `<img src="${item.image}" alt="${escapeHTML(item.title)}" loading="lazy" />`
        : `<div class="card-placeholder-art">${escapeHTML(initial)}</div>`;

      const tagsHTML = item.tags
        .slice(0, 3)
        .map((tag) => `<span class="tag">#${escapeHTML(tag)}</span>`)
        .join('');

      return `
        <article class="vault-card" data-id="${item.id}">
          <div class="card-img-box">
            ${mediaHTML}
            <span class="card-badge">${categoryLabels[item.category] || 'Entry'}</span>
          </div>
          <div class="card-content">
            <h3 class="card-title">${escapeHTML(item.title)}</h3>
            ${item.phonetic ? `<div class="card-phonetic">${escapeHTML(item.phonetic)}</div>` : ''}
            <p class="card-meaning">${escapeHTML(item.meaning)}</p>
            <div class="tag-list">${tagsHTML}</div>
          </div>
        </article>
      `;
    })
    .join('');

  // Attach click listeners to open detail modal
  document.querySelectorAll('.vault-card').forEach((card) => {
    card.addEventListener('click', () => openDetailModal(card.dataset.id));
  });
}

// 6. Modal Handlers
function openAddModal() {
  entryForm.reset();
  currentImageBase64 = '';
  imagePreview.src = '';
  imagePreview.classList.add('hidden');
  dropPrompt.classList.remove('hidden');
  entryModal.classList.remove('hidden');
}

function closeAddModal() {
  entryModal.classList.add('hidden');
}

function openDetailModal(id) {
  const item = allEntries.find((e) => e.id === id);
  if (!item) return;

  selectedEntryId = id;
  const categoryLabels = {
    memory: '📸 Memory',
    dictionary: '📖 Dictionary',
    concept: '💡 Concept'
  };

  const imgWrapper = document.getElementById('detailImageWrapper');
  const detailImg = document.getElementById('detailImage');

  if (item.image) {
    detailImg.src = item.image;
    imgWrapper.classList.remove('hidden');
  } else {
    imgWrapper.classList.add('hidden');
  }

  document.getElementById('detailBadge').textContent = categoryLabels[item.category] || 'Entry';
  document.getElementById('detailDate').textContent = new Date(item.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
  document.getElementById('detailTitle').textContent = item.title;
  document.getElementById('detailPhonetic').textContent = item.phonetic || '';
  document.getElementById('detailMeaning').textContent = item.meaning;
  document.getElementById('detailTags').innerHTML = item.tags
    .map((tag) => `<span class="tag">#${escapeHTML(tag)}</span>`)
    .join('');

  detailModal.classList.remove('hidden');
}

function closeDetailModal() {
  detailModal.classList.add('hidden');
  selectedEntryId = null;
}

// 7. Image Selection & Drag/Drop
async function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  currentImageBase64 = await compressImage(file);
  imagePreview.src = currentImageBase64;
  imagePreview.classList.remove('hidden');
  dropPrompt.classList.add('hidden');
}

imageInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleImageFile(e.target.files[0]);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
});

// 8. Form Submission
entryForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = document.getElementById('entryTitle').value.trim();
  const category = document.getElementById('entryCategory').value;
  const phonetic = document.getElementById('entryPhonetic').value.trim();
  const meaning = document.getElementById('entryMeaning').value.trim();
  const rawTags = document.getElementById('entryTags').value;

  const tags = rawTags
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean);

  const newEntry = {
    id: 'entry-' + Date.now(),
    title,
    category,
    phonetic,
    meaning,
    tags,
    image: currentImageBase64,
    createdAt: Date.now()
  };

  await saveEntryToDB(newEntry);
  allEntries = await getAllEntriesFromDB();
  renderVault();
  closeAddModal();
});

// 9. Delete Entry
document.getElementById('deleteEntryBtn').addEventListener('click', async () => {
  if (!selectedEntryId) return;
  if (confirm('Remove this entry from your vault?')) {
    await deleteEntryFromDB(selectedEntryId);
    allEntries = await getAllEntriesFromDB();
    renderVault();
    closeDetailModal();
  }
});

// 10. Backup & Restore (Export / Import JSON)
document.getElementById('exportBtn').addEventListener('click', () => {
  const dataStr = JSON.stringify(allEntries, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lexivault-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('importInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const imported = JSON.parse(event.target.result);
      if (!Array.isArray(imported)) throw new Error('Invalid backup file');

      for (const item of imported) {
        if (item.id && item.title) {
          await saveEntryToDB(item);
        }
      }
      allEntries = await getAllEntriesFromDB();
      renderVault();
      alert(`Successfully restored ${imported.length} entries!`);
    } catch (err) {
      alert('Could not read backup file. Make sure it is a valid LexiVault JSON export.');
    }
  };
  reader.readAsText(file);
});

// 11. Search & Filter Listeners
searchInput.addEventListener('input', renderVault);

filterPills.addEventListener('click', (e) => {
  if (!e.target.classList.contains('pill')) return;
  document.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
  e.target.classList.add('active');
  activeFilter = e.target.dataset.filter;
  renderVault();
});

// Button Bindings
document.getElementById('openModalBtn').addEventListener('click', openAddModal);
document.getElementById('emptyAddBtn').addEventListener('click', openAddModal);
document.getElementById('closeModalBtn').addEventListener('click', closeAddModal);
document.getElementById('cancelModalBtn').addEventListener('click', closeAddModal);
document.getElementById('closeDetailBtn').addEventListener('click', closeDetailModal);

// Close modals when clicking outside card
entryModal.addEventListener('click', (e) => {
  if (e.target === entryModal) closeAddModal();
});
detailModal.addEventListener('click', (e) => {
  if (e.target === detailModal) closeDetailModal();
});

// Security helper against XSS
function escapeHTML(str) {
  return str.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

// App Boot
(async function startApp() {
  await initDB();
  allEntries = await seedStarterData();
  renderVault();
})();