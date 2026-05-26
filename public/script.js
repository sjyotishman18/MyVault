const token = localStorage.getItem('token');
const username = localStorage.getItem('username');

// Redirect to login if not logged in
if (!token) window.location.href = '/login.html';

// Show welcome message
document.getElementById('welcomeUser').textContent = `👤 ${username}`;

// ── Logout ────────────────────────────────────────────────────────────────
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  window.location.href = '/login.html';
}

// ── Format bytes to readable size ─────────────────────────────────────────
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

// ── Load Storage Info ─────────────────────────────────────────────────────
async function loadStorage() {
  const res = await fetch('/api/files/storage', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();

  const percent = ((data.used / data.total) * 100).toFixed(1);
  document.getElementById('storageFill').style.width = percent + '%';
  document.getElementById('storageText').textContent =
    `${formatSize(data.used)} used of ${formatSize(data.total)} (${formatSize(data.remaining)} free)`;
}

// ── Load File List ────────────────────────────────────────────────────────
async function loadFiles() {
  const search = document.getElementById('searchInput').value.trim();
  const url = search ? `/api/files?search=${encodeURIComponent(search)}` : '/api/files';

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const files = await res.json();

  const fileList = document.getElementById('fileList');

  if (!files.length) {
    fileList.innerHTML = `<div class="empty-state">📂 No files found.</div>`;
    return;
  }

  fileList.innerHTML = files.map(file => `
    <div class="file-item" id="file-${file.id}">
      <div class="file-info">
        <span class="file-name">📄 ${file.original_name}</span>
        <span class="file-meta">${formatSize(file.size)} · ${new Date(file.uploaded_at).toLocaleString()}</span>
      </div>
      <div class="file-actions">
        <button class="btn-download" onclick="downloadFile(${file.id})">⬇ Download</button>
        <button class="btn-rename" onclick="renameFile(${file.id}, '${file.original_name.replace(/'/g, "\\'")}')">✏ Rename</button>
        <button class="btn-delete" onclick="deleteFile(${file.id})">🗑 Delete</button>
      </div>
    </div>
  `).join('');
}

// ── Upload File ───────────────────────────────────────────────────────────
async function uploadFile() {
  const fileInput = document.getElementById('fileInput');
  const msg = document.getElementById('uploadMessage');

  if (!fileInput.files[0]) {
    msg.textContent = 'Please select a file first.';
    msg.style.color = 'red';
    return;
  }

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  msg.textContent = 'Uploading...';
  msg.style.color = '#aaa';

  const res = await fetch('/api/files/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  const data = await res.json();
  if (res.ok) {
    msg.textContent = '✅ File uploaded successfully!';
    msg.style.color = '#4ade80';
    fileInput.value = '';
    loadFiles();
    loadStorage();
  } else {
    msg.textContent = '❌ ' + data.error;
    msg.style.color = 'red';
  }
}

// ── Download File ─────────────────────────────────────────────────────────
async function downloadFile(id) {
  const res = await fetch(`/api/files/download/${id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    alert('Failed to download file.');
    return;
  }

  const blob = await res.blob();
  const contentDisposition = res.headers.get('Content-Disposition');
  let filename = 'download';
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Rename File ───────────────────────────────────────────────────────────
async function renameFile(id, currentName) {
  const newName = prompt('Enter new name:', currentName);
  if (!newName || newName.trim() === currentName) return;

  const res = await fetch(`/api/files/rename/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ newName: newName.trim() })
  });

  const data = await res.json();
  if (res.ok) {
    loadFiles();
    loadStorage();
  } else {
    alert('❌ ' + data.error);
  }
}

// ── Delete File ───────────────────────────────────────────────────────────
async function deleteFile(id) {
  if (!confirm('Are you sure you want to delete this file?')) return;

  const res = await fetch(`/api/files/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });

  const data = await res.json();
  if (res.ok) {
    loadFiles();
    loadStorage();
  } else {
    alert('❌ ' + data.error);
  }
}

// ── Init ──────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadStorage();
  loadFiles();
});