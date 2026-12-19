// =========================================================
// RAYSTUDIO PHOTOBOOTH — MIRRORLESS / APS-C (3:2) ENGINE
// =========================================================

const STORAGE_KEY_THEMES = "raystudio_photobooth_themes_v1";
const DRIVE_CLIENT_ID_STORAGE_KEY = "raystudio_photobooth_drive_client_id_v1";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

// Tema Bawaan Studio
const DEFAULT_THEMES = [
  {
    id: "classic-white",
    name: "Raystudio Classic White",
    bgColor: "#ffffff",
    textColor: "#0f172a",
    accentColor: "#d97706",
    borderStyle: "clean",
    logoDataUrl: null,
    overlayDataUrl: null,
    builtin: true,
  },
  {
    id: "dark-elegance",
    name: "Dark Elegance Pro",
    bgColor: "#0f172a",
    textColor: "#f8fafc",
    accentColor: "#f59e0b",
    borderStyle: "double",
    logoDataUrl: null,
    overlayDataUrl: null,
    builtin: true,
  },
  {
    id: "warm-cream",
    name: "Minimalist Warm Cream",
    bgColor: "#fdf8f0",
    textColor: "#44403c",
    accentColor: "#b45309",
    borderStyle: "polaroid",
    logoDataUrl: null,
    overlayDataUrl: null,
    builtin: true,
  },
  {
    id: "retro-kodak",
    name: "Retro Kodak Film",
    bgColor: "#18181b",
    textColor: "#fbbf24",
    accentColor: "#ef4444",
    borderStyle: "film",
    logoDataUrl: null,
    overlayDataUrl: null,
    builtin: true,
  },
];

// State Aplikasi
const state = {
  stream: null,
  simulationMode: false,
  simAnimId: null,
  photoCount: 3,
  layout: "strip", // 'strip' atau 'grid'
  timerSeconds: 3,
  caption: "RAYSTUDIO • 2026",
  photos: [], // array dataURL 3:2 sesuai jumlah slot
  targetSlotIndex: 0,
  isCapturingSequence: false,
  themes: [],
  selectedThemeId: "classic-white",
  backgroundColor: "#ffffff",
  fontColor: "#0f172a",
  backgroundPattern: "none",
  stickers: [],
};

// Elemen DOM
const videoFeed = document.getElementById("videoFeed");
const simCanvas = document.getElementById("simCanvas");
const cameraColumn = document.getElementById("cameraColumn");
const captureControls = document.querySelector(".capture-controls");
const captureButtons = document.querySelector(".capture-buttons");
const photoResultsPanel = document.querySelector(".photo-results-panel");
const btnFullscreenCamera = document.getElementById("btnFullscreenCamera");
const cameraFullscreenStatus = document.getElementById(
  "cameraFullscreenStatus",
);
const cameraSelect = document.getElementById("cameraSelect");
const btnCloseCamera = document.getElementById("btnCloseCamera");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const cameraStatusText = document.getElementById("cameraStatusText");
const chkMirror = document.getElementById("chkMirror");
const chkGrid = document.getElementById("chkGrid");
const chkSimMode = document.getElementById("chkSimMode");
const gridOverlay = document.getElementById("gridOverlay");
const countdownOverlay = document.getElementById("countdownOverlay");
const countdownNumber = document.getElementById("countdownNumber");
const flashOverlay = document.getElementById("flashOverlay");

const inputPhotoCount = document.getElementById("inputPhotoCount");
const selectLayout = document.getElementById("selectLayout");
const inputTimer = document.getElementById("inputTimer");
const inputCaption = document.getElementById("inputCaption");
const slotsContainer = document.getElementById("slotsContainer");
const photoResultsHeading = document.getElementById("photoResultsHeading");
const photoViewer = document.getElementById("photoViewer");
const photoViewerImage = document.getElementById("photoViewerImage");
const photoViewerPosition = document.getElementById("photoViewerPosition");
const btnPreviousPhoto = document.getElementById("btnPreviousPhoto");
const btnNextPhoto = document.getElementById("btnNextPhoto");
const btnFullscreenPreview = document.getElementById("btnFullscreenPreview");
const previewModal = document.getElementById("previewModal");
const previewModalParent = previewModal.parentNode;
const previewModalNextSibling = previewModal.nextSibling;
let viewedPhotoIndex = null;
const progressText = document.getElementById("progressText");
const progressFill = document.getElementById("progressFill");
const btnOpenPreview = document.getElementById("btnOpenPreview");
const finalOutputCanvas = document.getElementById("finalOutputCanvas");
const backgroundColorInput = document.getElementById("backgroundColorInput");
const fontColorInput = document.getElementById("fontColorInput");
const backgroundPatternSelect = document.getElementById(
  "backgroundPatternSelect",
);
const driveClientIdInput = document.getElementById("driveClientId");
const btnConnectDrive = document.getElementById("btnConnectDrive");
const btnSaveToDrive = document.getElementById("btnSaveToDrive");
const driveSyncStatus = document.getElementById("driveSyncStatus");
let previewRenderTimer = null;
let previewRenderPromise = Promise.resolve();
let driveAccessToken = null;
let driveAccessTokenExpiresAt = 0;
let driveConnectedClientId = "";
let googleIdentityServicesPromise = null;

// =========================================================
// INISIALISASI
// =========================================================
document.addEventListener("DOMContentLoaded", async () => {
  loadThemes();
  state.backgroundColor = getActiveTheme().bgColor;
  backgroundColorInput.value = state.backgroundColor;
  state.fontColor = getActiveTheme().textColor;
  fontColorInput.value = state.fontColor;
  driveClientIdInput.value =
    localStorage.getItem(DRIVE_CLIENT_ID_STORAGE_KEY) || "";
  renderThemeSelector();
  renderSavedThemesList();
  setPhotoCount(3, "strip");
  bindEvents();
  initPrintPaperSelect();
  syncRemoteThemes();
  startRemoteThemePolling();
  const enterApp = () => {
    document.getElementById("welcomeScreen").classList.add("hidden");
    document.body.classList.remove("welcome-active");
  };
  if (sessionStorage.getItem(APP_UNLOCK_KEY) === "1") enterApp();
  const loginForm = document.getElementById("welcomeLoginForm");
  const loginInput = document.getElementById("welcomePassword");
  const loginError = document.getElementById("welcomeLoginError");
  const loginButton = document.getElementById("btnEnterApp");
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const entered = loginInput.value;
    if (!entered) return;
    loginButton.disabled = true;
    loginError.hidden = true;
    try {
      await supabaseRequest("/rest/v1/rpc/admin_check_pin", {
        method: "POST",
        body: JSON.stringify({ p_pin: entered }),
      });
      adminPin = entered;
      sessionStorage.setItem(APP_UNLOCK_KEY, "1");
      loginInput.value = "";
      enterApp();
    } catch (error) {
      loginError.textContent = /Password admin salah/.test(error.message)
        ? "Password salah."
        : "Tidak dapat memeriksa password. Periksa koneksi internet.";
      loginError.hidden = false;
      loginInput.select();
    } finally {
      loginButton.disabled = false;
    }
  });
});

// =========================================================
// SISTEM KAMERA MIRRORLESS / APS-C (3:2)
// =========================================================
function getCameraEnvironmentError() {
  const isLocalhost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(
    window.location.hostname,
  );

  if (window.location.protocol === "file:") {
    return "Safari tidak dapat mengakses kamera dari file://. Buka aplikasi melalui HTTPS. Jika server berjalan di komputer lain, HTTPS tetap diperlukan; localhost hanya berlaku pada iPad itu sendiri.";
  }
  if (window.location.protocol !== "https:" && !isLocalhost) {
    return "Safari memerlukan HTTPS untuk mengakses kamera. Alamat HTTP melalui jaringan lokal tidak diizinkan.";
  }
  if (
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    return "Browser ini tidak menyediakan akses kamera. Buka aplikasi melalui HTTPS di Safari versi terbaru.";
  }
  return "";
}

function getCameraErrorMessage(error) {
  if (error?.name === "CameraEnvironmentError") return error.message;

  switch (error?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Izin kamera ditolak. Izinkan akses kamera untuk situs ini di Safari dan Setelan iPad, lalu tekan Muat Ulang Kamera.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Safari tidak menemukan input video. Kamera harus terdeteksi oleh iPad sebagai UVC/USB webcam. Jika memakai HDMI, gunakan kartu capture USB UVC; kabel USB atau Wi-Fi saja belum tentu menyediakan video untuk browser.";
    case "NotReadableError":
    case "TrackStartError":
      return "Kamera terdeteksi tetapi tidak dapat dibuka. Tutup aplikasi lain yang memakai kamera, lalu periksa sambungan dan daya adaptor USB.";
    case "OverconstrainedError":
      return "Pengaturan kamera yang dipilih tidak tersedia. Tekan Muat Ulang Kamera dan pilih perangkat yang terdeteksi.";
    case "SecurityError":
      return "Akses kamera diblokir oleh keamanan browser. Buka aplikasi melalui HTTPS dan izinkan kamera untuk situs tersebut.";
    case "AbortError":
      return "Safari menghentikan proses membuka kamera. Periksa kembali sambungan kamera, lalu tekan Muat Ulang Kamera.";
    default:
      return `Safari gagal membuka kamera${error?.name ? ` (${error.name})` : ""}. Pastikan kamera tidak sedang dipakai aplikasi lain, lalu coba muat ulang.`;
  }
}

function showCameraError(error) {
  console.warn("Kamera tidak dapat dibuka:", error);
  cameraStatusText.textContent = getCameraErrorMessage(error);
  cameraPlaceholder.classList.remove("hidden");
}

async function initCameraSystem() {
  try {
    const environmentError = getCameraEnvironmentError();
    if (environmentError) {
      const error = new Error(environmentError);
      error.name = "CameraEnvironmentError";
      throw error;
    }

    if (state.stream) {
      state.stream.getTracks().forEach((track) => track.stop());
      state.stream = null;
    }
    btnCloseCamera.disabled = true;

    const preferredDeviceId = cameraSelect.value;
    const initialStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
    initialStream.getTracks().forEach((t) => t.stop());

    const videoDevices = await populateCameraList();
    if (videoDevices.length === 0) {
      showCameraError({ name: "NotFoundError" });
      return;
    }

    const selectedDevice = videoDevices.find(
      (device) => device.deviceId === preferredDeviceId,
    );
    const deviceId = selectedDevice?.deviceId || videoDevices[0].deviceId;
    cameraSelect.value = deviceId;
    await startCamera(deviceId);
  } catch (err) {
    showCameraError(err);
  }
}

async function populateCameraList() {
  const selectedDeviceId = cameraSelect.value;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const videoDevices = devices.filter((d) => d.kind === "videoinput");
  cameraSelect.innerHTML = "";

  if (videoDevices.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Tidak ada kamera terdeteksi";
    cameraSelect.appendChild(opt);
    return videoDevices;
  }

  videoDevices.forEach((device, idx) => {
    const opt = document.createElement("option");
    opt.value = device.deviceId;
    opt.textContent = device.label || `Kamera Studio #${idx + 1}`;
    cameraSelect.appendChild(opt);
  });

  if (videoDevices.some((device) => device.deviceId === selectedDeviceId)) {
    cameraSelect.value = selectedDeviceId;
  }
  return videoDevices;
}

async function startCamera(deviceId) {
  stopSimulation();
  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }
  btnCloseCamera.disabled = true;

  try {
    const environmentError = getCameraEnvironmentError();
    if (environmentError) {
      const error = new Error(environmentError);
      error.name = "CameraEnvironmentError";
      throw error;
    }

    const constraints = {
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: 1920 },
        height: { ideal: 1280 },
      },
      audio: false,
    };
    state.stream = await navigator.mediaDevices.getUserMedia(constraints);
    videoFeed.srcObject = state.stream;
    await videoFeed.play();
    videoFeed.classList.remove("hidden");
    simCanvas.classList.add("hidden");
    cameraPlaceholder.classList.add("hidden");
    state.simulationMode = false;
    chkSimMode.checked = false;
    btnCloseCamera.disabled = false;
  } catch (err) {
    state.stream?.getTracks().forEach((track) => track.stop());
    state.stream = null;
    videoFeed.srcObject = null;
    showCameraError(err);
  }
}

// Mode Simulasi Studio (untuk uji coba tanpa kamera fisik)
function startSimulation() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  state.simulationMode = true;
  chkSimMode.checked = true;
  btnCloseCamera.disabled = false;
  videoFeed.classList.add("hidden");
  cameraPlaceholder.classList.add("hidden");
  simCanvas.classList.remove("hidden");

  simCanvas.width = 1200;
  simCanvas.height = 800; // Rasio persis 3:2
  const ctx = simCanvas.getContext("2d");

  let frame = 0;
  function drawSim() {
    frame++;
    const grad = ctx.createLinearGradient(0, 0, 1200, 800);
    grad.addColorStop(0, "#1e293b");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 800);

    // Lingkaran cahaya studio bergerak
    const x = 600 + Math.cos(frame * 0.03) * 180;
    const y = 400 + Math.sin(frame * 0.04) * 90;
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 260);
    glow.addColorStop(0, "rgba(245, 158, 11, 0.55)");
    glow.addColorStop(1, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 800);

    // Siluet subjek uji
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(600, 320, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(600, 620, 190, 180, 0, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RAYSTUDIO APS-C SIMULATOR (1200×800 • 3:2)", 600, 740);

    state.simAnimId = requestAnimationFrame(drawSim);
  }
  drawSim();
}

function stopSimulation() {
  if (state.simAnimId) {
    cancelAnimationFrame(state.simAnimId);
    state.simAnimId = null;
  }
  state.simulationMode = false;
}

function stopCamera() {
  stopSimulation();
  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }

  videoFeed.pause();
  videoFeed.srcObject = null;
  videoFeed.classList.add("hidden");
  simCanvas.classList.add("hidden");
  chkSimMode.checked = false;
  cameraStatusText.textContent =
    "Kamera ditutup. Tekan Buka Kamera untuk menyambungkan kembali.";
  cameraPlaceholder.classList.remove("hidden");
  btnCloseCamera.disabled = true;
}

// =========================================================
// PENGATURAN SLOT & PROSES PEMOTRETAN (AUTO CROP 3:2)
// =========================================================
function setPhotoCount(count, forcedLayout = null) {
  const validCount = Math.max(1, Math.min(8, parseInt(count, 10) || 3));
  state.photoCount = validCount;
  inputPhotoCount.value = validCount;

  if (forcedLayout) {
    state.layout = forcedLayout;
    selectLayout.value = forcedLayout;
  }

  // Sesuaikan panjang array foto
  const newPhotos = new Array(validCount).fill(null);
  for (let i = 0; i < Math.min(state.photos.length, validCount); i++) {
    newPhotos[i] = state.photos[i];
  }
  state.photos = newPhotos;

  // Tentukan slot target kosong pertama
  const nextEmpty = state.photos.findIndex((p) => p === null);
  state.targetSlotIndex = nextEmpty === -1 ? 0 : nextEmpty;

  // Update tombol preset aktif
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    const btnCount = parseInt(btn.dataset.count, 10);
    const btnLayout = btn.dataset.layout;
    btn.classList.toggle(
      "active",
      btnCount === validCount && btnLayout === state.layout,
    );
  });

  renderSlots();
  updateProgressUI();
}

function renderSlots() {
  slotsContainer.innerHTML = "";
  for (let i = 0; i < state.photoCount; i++) {
    const slotDiv = document.createElement("button");
    slotDiv.type = "button";
    slotDiv.className = "slot-item";
    slotDiv.setAttribute(
      "aria-label",
      state.photos[i] && document.fullscreenElement === cameraColumn
        ? `Lihat foto ${i + 1}`
        : `Pilih slot ${i + 1} untuk ambil ulang`,
    );
    if (state.photos[i]) slotDiv.classList.add("filled");
    if (i === state.targetSlotIndex) slotDiv.classList.add("active-target");

    if (state.photos[i]) {
      const img = document.createElement("img");
      img.src = state.photos[i];
      img.alt = `Foto ${i + 1}`;
      slotDiv.appendChild(img);

      const badge = document.createElement("span");
      badge.className = "slot-retake-badge";
      badge.textContent =
        document.fullscreenElement === cameraColumn
          ? `#${i + 1} Lihat`
          : `#${i + 1} Retake`;
      slotDiv.appendChild(badge);
    } else {
      const lbl = document.createElement("span");
      lbl.className = "slot-label";
      lbl.textContent = `Slot #${i + 1}`;
      slotDiv.appendChild(lbl);
    }

    slotDiv.addEventListener("click", () => {
      if (state.isCapturingSequence) return;
      if (state.photos[i] && document.fullscreenElement === cameraColumn) {
        showPhotoViewer(i);
        return;
      }
      state.targetSlotIndex = i;
      renderSlots();
      updateProgressUI();
    });

    slotsContainer.appendChild(slotDiv);
  }
}

function showPhotoViewer(index) {
  const wasHidden = photoViewer.classList.contains("hidden");
  viewedPhotoIndex = index;
  photoViewerImage.src = state.photos[index];
  photoViewerImage.alt = `Foto ${index + 1}`;
  photoViewerPosition.textContent = `Foto ${index + 1} / ${state.photoCount}`;
  btnPreviousPhoto.disabled = !state.photos.slice(0, index).some(Boolean);
  btnNextPhoto.disabled = !state.photos.slice(index + 1).some(Boolean);
  photoViewer.classList.remove("hidden");
  if (wasHidden) document.getElementById("btnClosePhotoViewer").focus();
}

function closePhotoViewer() {
  if (!photoViewer.classList.contains("hidden")) {
    slotsContainer.children[viewedPhotoIndex]?.focus();
  }
  photoViewer.classList.add("hidden");
  viewedPhotoIndex = null;
}

function movePhotoViewer(direction) {
  for (
    let index = viewedPhotoIndex + direction;
    index >= 0 && index < state.photos.length;
    index += direction
  ) {
    if (state.photos[index]) {
      showPhotoViewer(index);
      return;
    }
  }
}

function updateProgressUI() {
  const filledCount = state.photos.filter(Boolean).length;
  progressText.textContent = `Terisi: ${filledCount} / ${state.photoCount} foto (Target: Slot #${state.targetSlotIndex + 1})`;
  const pct = (filledCount / state.photoCount) * 100;
  progressFill.style.width = `${pct}%`;
  btnOpenPreview.disabled = filledCount === 0;
  btnFullscreenPreview.disabled = filledCount === 0;
}

// Menangkap frame kamera dan melakukan center-crop presisi 3:2
async function captureFrame3to2() {
  if (!state.simulationMode) {
    if (videoFeed.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        !videoFeed.videoWidth ||
        !videoFeed.videoHeight) {
      throw new Error("Frame kamera belum siap. Tunggu live-view aktif, lalu coba lagi.");
    }
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  const outputW = 1500; // Resolusi cetak tajam 3:2
  const outputH = 1000;
  const canvas = document.createElement("canvas");
  canvas.width = outputW;
  canvas.height = outputH;
  const ctx = canvas.getContext("2d");

  // Efek flash layar
  flashOverlay.classList.add("active");
  setTimeout(() => flashOverlay.classList.remove("active"), 180);

  if (state.simulationMode) {
    ctx.drawImage(simCanvas, 0, 0, outputW, outputH);
    return canvas.toDataURL("image/jpeg", 0.95);
  }

  const vw = videoFeed.videoWidth || 1500;
  const vh = videoFeed.videoHeight || 1000;
  const targetRatio = 3 / 2;
  const sourceRatio = vw / vh;

  let sx = 0,
    sy = 0,
    sWidth = vw,
    sHeight = vh;

  if (sourceRatio > targetRatio) {
    // Input lebih lebar dari 3:2 (misal 16:9), potong kiri & kanan
    sWidth = vh * targetRatio;
    sx = (vw - sWidth) / 2;
  } else if (sourceRatio < targetRatio) {
    // Input lebih tinggi dari 3:2 (misal 4:3), potong atas & bawah
    sHeight = vw / targetRatio;
    sy = (vh - sHeight) / 2;
  }

  ctx.save();
  if (chkMirror.checked) {
    ctx.translate(outputW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoFeed, sx, sy, sWidth, sHeight, 0, 0, outputW, outputH);
  ctx.restore();

  return canvas.toDataURL("image/jpeg", 0.95);
}

function runCountdown(seconds) {
  return new Promise((resolve) => {
    let remaining = seconds;
    countdownNumber.textContent = remaining;
    countdownOverlay.classList.remove("hidden");

    const interval = setInterval(() => {
      remaining--;
      if (remaining > 0) {
        countdownNumber.textContent = remaining;
      } else {
        clearInterval(interval);
        countdownOverlay.classList.add("hidden");
        resolve();
      }
    }, 1000);
  });
}

async function captureSingleSlot() {
  if (state.isCapturingSequence) return;
  state.isCapturingSequence = true;

  const timer = Math.max(1, parseInt(inputTimer.value, 10) || 3);
  await runCountdown(timer);

  let dataUrl;
  try {
    dataUrl = await captureFrame3to2();
  } catch (error) {
    alert(error instanceof Error ? error.message : "Frame kamera belum siap.");
    state.isCapturingSequence = false;
    return;
  }
  state.photos[state.targetSlotIndex] = dataUrl;

  // Pindah ke slot kosong berikutnya jika ada
  const nextEmpty = state.photos.findIndex((p) => p === null);
  if (nextEmpty !== -1) {
    state.targetSlotIndex = nextEmpty;
  }

  renderSlots();
  updateProgressUI();
  // Jika semua slot sudah penuh, otomatis buka pratinjau
  try {
    if (state.photos.every(Boolean)) {
      await openPreviewModal();
    }
  } finally {
    state.isCapturingSequence = false;
  }
}

async function startAutoSession() {
  if (state.isCapturingSequence) return;
  state.isCapturingSequence = true;

  const timer = Math.max(1, parseInt(inputTimer.value, 10) || 3);

  // Mulai dari slot kosong pertama, atau ulang dari awal jika semua sudah terisi
  let startIndex = state.photos.findIndex((p) => p === null);
  if (startIndex === -1) {
    state.photos = new Array(state.photoCount).fill(null);
    startIndex = 0;
  }

  for (let i = startIndex; i < state.photoCount; i++) {
    state.targetSlotIndex = i;
    renderSlots();
    updateProgressUI();

    await runCountdown(timer);
    try {
      state.photos[i] = await captureFrame3to2();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Frame kamera belum siap.");
      state.isCapturingSequence = false;
      return false;
    }
    renderSlots();
    updateProgressUI();

    // Jeda singkat antar foto
    if (i < state.photoCount - 1) {
      await new Promise((r) => setTimeout(r, 700));
    }
  }

  try {
    return await openPreviewModal();
  } finally {
    state.isCapturingSequence = false;
  }
}

// =========================================================
// MANAJEMEN TEMA MANUAL (LOCALSTORAGE + IMPORT/EXPORT)
// =========================================================
function loadThemes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_THEMES);
    const customThemes = raw ? JSON.parse(raw) : [];
    state.themes = [...DEFAULT_THEMES, ...customThemes];
  } catch {
    state.themes = [...DEFAULT_THEMES];
  }
}

function saveCustomThemes() {
  const customOnly = state.themes.filter((t) => !t.builtin && !t.remote);
  localStorage.setItem(STORAGE_KEY_THEMES, JSON.stringify(customOnly));
}

let adminPin = "";

async function supabaseRequest(path, options = {}) {
  const { url, key } = getSupabaseSettings();
  const response = await fetch(`${url}${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    let message = `Permintaan gagal (${response.status})`;
    try {
      message = (await response.json()).message || message;
    } catch {}
    throw new Error(message);
  }
  return response;
}

const APP_UNLOCK_KEY = "raystudio_app_unlocked";
let remoteThemesSignature = null;
const REMOTE_THEMES_POLL_MS = 8000;

async function syncRemoteThemes() {
  try {
    const response = await supabaseRequest(
      "/rest/v1/themes?select=data&order=created_at.asc",
    );
    const rows = await response.json();
    const remoteThemes = rows
      .map((row) => row.data)
      .filter((t) => t?.id && t.name && t.bgColor)
      .map((t) => ({ ...t, builtin: false, remote: true }));
    const signature = JSON.stringify(remoteThemes);
    if (signature === remoteThemesSignature) return;
    const picker = document.getElementById("themePickerModal");
    if (picker && !picker.classList.contains("hidden")) return;
    remoteThemesSignature = signature;
    const remoteIds = new Set(remoteThemes.map((t) => t.id));
    state.themes = [
      ...state.themes.filter((t) => !t.remote && !remoteIds.has(t.id)),
      ...remoteThemes,
    ];
    if (!state.themes.some((t) => t.id === state.selectedThemeId)) {
      selectTheme(DEFAULT_THEMES[0]);
    }
    renderThemeSelector();
    renderSavedThemesList();
  } catch (error) {
    console.warn("Tema bersama tidak dapat dimuat:", error);
  }
}

function startRemoteThemePolling() {
  setInterval(() => {
    if (!document.hidden) syncRemoteThemes();
  }, REMOTE_THEMES_POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) syncRemoteThemes();
  });
}

async function runAdminAction(rpcName, buildBody) {
  if (!adminPin) {
    const entered = window.prompt("Masukkan password admin:");
    if (!entered) throw new Error("Password admin diperlukan.");
    adminPin = entered;
  }
  try {
    await supabaseRequest(`/rest/v1/rpc/${rpcName}`, {
      method: "POST",
      body: JSON.stringify(buildBody(adminPin)),
    });
  } catch (error) {
    if (/Password admin salah/.test(error.message)) adminPin = "";
    throw error;
  }
}

function getActiveTheme() {
  return (
    state.themes.find((t) => t.id === state.selectedThemeId) || state.themes[0]
  );
}

// Tema PNG menentukan jumlah foto sesuai jumlah area transparannya.
function applyThemePhotoCount(theme) {
  const count = getThemePhotoCount(theme);
  const note = document.getElementById("templateAutoNote");
  if (!count || count > 8) {
    note.hidden = true;
    return;
  }
  if (count !== state.photoCount) setPhotoCount(count);
  note.textContent = `Jumlah foto otomatis ${count} mengikuti tema "${theme.name}".`;
  note.hidden = false;
}

function selectTheme(theme) {
  state.selectedThemeId = theme.id;
  state.backgroundColor = theme.bgColor;
  backgroundColorInput.value = theme.bgColor;
  state.fontColor = theme.textColor;
  fontColorInput.value = theme.textColor;
  syncDecorationColorSwatches();
  applyThemePhotoCount(theme);
  renderThemeSelector();
  schedulePreviewRender();
}

const themePhotoCountCache = new Map();
let themePhotoCountPending = false;

function getThemePhotoCount(theme) {
  return theme.overlayDataUrl
    ? themePhotoCountCache.get(theme.overlayDataUrl)
    : undefined;
}

// Jumlah foto tema PNG = jumlah area transparan yang terdeteksi.
async function detectThemePhotoCounts() {
  if (themePhotoCountPending) return;
  const missing = [
    ...new Set(
      state.themes
        .map((t) => t.overlayDataUrl)
        .filter((url) => url && !themePhotoCountCache.has(url)),
    ),
  ];
  if (!missing.length) return;
  themePhotoCountPending = true;
  for (const url of missing) {
    try {
      const image = await loadImage(url);
      themePhotoCountCache.set(url, getOverlayPhotoAreas(image, url).length);
    } catch (error) {
      themePhotoCountCache.set(url, 0);
    }
  }
  themePhotoCountPending = false;
  const active = getActiveTheme();
  if (active?.overlayDataUrl && missing.includes(active.overlayDataUrl)) {
    applyThemePhotoCount(active);
    schedulePreviewRender();
  }
  renderThemeSelector();
}

function getThemeGroup(theme) {
  if (!theme.overlayDataUrl) return { order: 0, label: "Tema Bawaan" };
  const count = getThemePhotoCount(theme);
  if (count === undefined) return { order: 1, label: "Tema PNG (mendeteksi…)" };
  if (!count) return { order: 1000, label: "Tema Lainnya" };
  return { order: count, label: `${count} Foto` };
}

function renderThemeSelector() {
  renderThemeCards(document.getElementById("themeSelectorGrid"));
  renderThemeCards(document.getElementById("themePickerGrid"), true);
  detectThemePhotoCounts();
}

function renderThemeCards(grid, closeOnSelect = false) {
  if (!grid) return;
  grid.innerHTML = "";

  const grouped = !closeOnSelect;
  const list = grouped
    ? state.themes
        .map((theme, index) => ({ theme, index, group: getThemeGroup(theme) }))
        .sort((a, b) => a.group.order - b.group.order || a.index - b.index)
    : state.themes.map((theme, index) => ({ theme, index }));
  let lastGroupLabel = null;

  list.forEach(({ theme, group }) => {
    if (grouped && group.label !== lastGroupLabel) {
      lastGroupLabel = group.label;
      const heading = document.createElement("div");
      heading.className = "theme-group-title";
      heading.textContent = group.label;
      grid.appendChild(heading);
    }
    const borderStyle = ["clean", "double", "film", "polaroid"].includes(
      theme.borderStyle,
    )
      ? theme.borderStyle
      : "clean";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-card";
    const isActive = theme.id === state.selectedThemeId;
    btn.setAttribute("aria-pressed", String(isActive));
    if (isActive) btn.classList.add("active");

    const preview = document.createElement("div");
    preview.className = "theme-preview";
    preview.setAttribute("aria-hidden", "true");

    const print = document.createElement("div");
    print.className = `theme-preview-print ${borderStyle}`;
    print.style.setProperty("--preview-bg", theme.bgColor);
    print.style.setProperty("--preview-text", theme.textColor);
    print.style.setProperty("--preview-accent", theme.accentColor);

    const brand = document.createElement("div");
    brand.className = "theme-preview-brand";
    if (theme.logoDataUrl) {
      const logo = document.createElement("img");
      logo.src = theme.logoDataUrl;
      logo.alt = "";
      brand.appendChild(logo);
    } else {
      brand.textContent = "RAYSTUDIO";
    }

    const photos = document.createElement("div");
    photos.className = "theme-preview-photos";
    for (let i = 0; i < 3; i++) {
      const photo = document.createElement("span");
      photo.className = "theme-preview-photo";
      photos.appendChild(photo);
    }

    const footer = document.createElement("span");
    footer.className = "theme-preview-footer";
    footer.textContent = "YOUR MOMENT • 2026";

    print.append(brand, photos, footer);
    if (theme.overlayDataUrl) {
      print.classList.add("has-overlay");
      const overlay = document.createElement("img");
      overlay.className = "theme-preview-overlay";
      overlay.src = theme.overlayDataUrl;
      overlay.alt = "";
      if (closeOnSelect) {
        overlay.addEventListener("load", () => {
          if (!overlay.naturalWidth) return;
          const height = (52 * overlay.naturalHeight) / overlay.naturalWidth;
          print.style.height = `${height}px`;
          print.style.setProperty(
            "--preview-zoom",
            Math.min(5.8, 470 / height),
          );
        });
      }
      print.appendChild(overlay);
    }
    preview.appendChild(print);

    const info = document.createElement("div");
    info.className = "theme-card-info";
    const name = document.createElement("strong");
    name.textContent = theme.name;
    const style = document.createElement("span");
    style.textContent = borderStyle.toUpperCase();
    info.append(name, style);

    btn.appendChild(preview);
    btn.appendChild(info);

    btn.addEventListener("click", () => {
      selectTheme(theme);
      if (closeOnSelect) closeThemePicker();
    });

    grid.appendChild(btn);
  });
}

function getPickerIndex() {
  const grid = document.getElementById("themePickerGrid");
  return Math.max(
    0,
    Math.min(
      state.themes.length - 1,
      Math.round(grid.scrollLeft / grid.clientWidth),
    ),
  );
}

function updatePickerCounter() {
  const i = getPickerIndex();
  document.getElementById("pickerCounter").textContent =
    `${i + 1} / ${state.themes.length}`;
}

function movePicker(step, smooth = true) {
  const grid = document.getElementById("themePickerGrid");
  const i = Math.max(
    0,
    Math.min(state.themes.length - 1, getPickerIndex() + step),
  );
  grid.scrollTo({
    left: i * grid.clientWidth,
    behavior: smooth ? "smooth" : "auto",
  });
}

function closeThemePicker() {
  document.getElementById("themePickerModal").classList.add("hidden");
}

function renderSavedThemesList() {
  const list = document.getElementById("savedThemesList");
  list.innerHTML = "";

  state.themes.forEach((theme) => {
    const row = document.createElement("div");
    row.className = "saved-theme-row";

    const meta = document.createElement("div");
    meta.className = "saved-theme-meta";
    meta.innerHTML = `
      <span class="theme-swatch" style="background:${theme.bgColor}; border-color:${theme.accentColor}"></span>
      <div>
        <strong>${escapeHtml(theme.name)}</strong>
        <div style="font-size:0.72rem;color:#94a3b8">${theme.builtin ? "Bawaan Studio" : theme.remote ? "Tema Bersama (semua perangkat)" : "Tema di perangkat ini"}</div>
      </div>
    `;

    row.appendChild(meta);

    if (!theme.builtin) {
      const actions = document.createElement("div");
      actions.className = "saved-theme-actions";

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "btn btn-secondary";
      renameBtn.style.padding = "5px 9px";
      renameBtn.textContent = "Ubah Nama";
      renameBtn.addEventListener("click", async () => {
        const entered = window.prompt("Nama tema baru:", theme.name);
        const newName = entered?.trim();
        if (!newName || newName === theme.name) return;

        if (theme.remote) {
          const { remote, builtin, ...data } = theme;
          try {
            await runAdminAction("admin_save_theme", (p_pin) => ({
              p_pin,
              p_theme: { ...data, name: newName },
            }));
          } catch (error) {
            window.alert(`Gagal mengubah nama tema: ${error.message}`);
            return;
          }
        }

        theme.name = newName;
        saveCustomThemes();
        renderThemeSelector();
        renderSavedThemesList();
      });
      actions.appendChild(renameBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger";
      delBtn.style.padding = "5px 9px";
      delBtn.textContent = "Hapus";
      delBtn.addEventListener("click", async () => {
        if (
          !window.confirm(
            `Hapus tema "${theme.name}"? Tindakan ini tidak dapat dibatalkan.`,
          )
        ) {
          return;
        }

        if (theme.remote) {
          try {
            await runAdminAction("admin_delete_theme", (p_pin) => ({
              p_pin,
              p_id: theme.id,
            }));
          } catch (error) {
            window.alert(`Gagal menghapus tema: ${error.message}`);
            return;
          }
        }

        state.themes = state.themes.filter((t) => t.id !== theme.id);
        if (state.selectedThemeId === theme.id) {
          selectTheme(DEFAULT_THEMES[0]);
        } else {
          renderThemeSelector();
        }
        saveCustomThemes();
        renderSavedThemesList();
      });
      actions.appendChild(delBtn);
      row.appendChild(actions);
    }

    list.appendChild(row);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getSupabaseSettings() {
  const { url: projectUrl, key, bucket } = SUPABASE_CONFIG;
  let url;
  try {
    url = new URL(projectUrl);
  } catch {
    throw new Error("URL proyek Supabase tidak valid.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Gunakan URL proyek HTTPS tanpa path atau kredensial.");
  }
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(bucket)) {
    throw new Error("Nama bucket tidak valid.");
  }
  if (!key.startsWith("sb_publishable_")) {
    let payload;
    try {
      const parts = key.split(".");
      if (parts.length !== 3) throw new Error("Format key tidak valid.");
      payload = JSON.parse(
        atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
      );
    } catch {
      throw new Error("Gunakan publishable key atau anon key Supabase.");
    }
    if (payload.role !== "anon") {
      throw new Error("Gunakan anon key, bukan service_role atau secret key.");
    }
  }
  return { url: url.origin, key, bucket };
}

async function uploadThemePng(file, settings) {
  if (!file || file.type !== "image/png") {
    throw new Error("Pilih file bingkai berformat PNG untuk diunggah.");
  }
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (
    signature.length !== 8 ||
    !signature.every((byte, i) => byte === [137, 80, 78, 71, 13, 10, 26, 10][i])
  ) {
    throw new Error("File yang dipilih bukan PNG yang valid.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    await loadImage(objectUrl);
  } catch {
    throw new Error("File PNG tidak dapat dibuka.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const path = `frames/${crypto.randomUUID()}.png`;
  const endpoint = `${settings.url}/storage/v1/object/${encodeURIComponent(settings.bucket)}/${path}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: settings.key,
      Authorization: `Bearer ${settings.key}`,
      "Content-Type": "image/png",
      "x-upsert": "false",
    },
    body: file,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Unggah Supabase gagal (${response.status}): ${detail}`);
  }
  const publicUrl = `${settings.url}/storage/v1/object/public/${encodeURIComponent(settings.bucket)}/${path}`;
  try {
    await loadImage(publicUrl);
  } catch {
    throw new Error(
      `PNG terunggah, tetapi tidak dapat dibaca secara publik. Periksa bucket dan CORS. Hapus file ${path} di Supabase jika tidak diperlukan.`,
    );
  }
  return { publicUrl, path };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    if (/^https?:\/\//i.test(src)) img.crossOrigin = "anonymous";
    img.src = src;
  });
}

function syncDecorationColorSwatches() {
  const palettes = [
    {
      input: backgroundColorInput,
      selector: ".background-color-swatch",
      dataKey: "backgroundColor",
      valueId: "backgroundColorValue",
    },
    {
      input: fontColorInput,
      selector: ".font-color-swatch",
      dataKey: "fontColor",
      valueId: "fontColorValue",
    },
  ];

  palettes.forEach(({ input, selector, dataKey, valueId }) => {
    const color = input.value.toLowerCase();
    document.getElementById(valueId).textContent = color.toUpperCase();
    document.querySelectorAll(selector).forEach((swatch) => {
      swatch.setAttribute(
        "aria-pressed",
        String(swatch.dataset[dataKey] === color),
      );
    });
  });
}

function drawBackgroundPattern(ctx, pattern, accentColor, width, height) {
  if (pattern === "none") return;

  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.strokeStyle = accentColor;
  ctx.fillStyle = accentColor;
  ctx.lineWidth = 2;

  if (pattern === "dots") {
    for (let y = 28; y < height; y += 56) {
      for (let x = 28; x < width; x += 56) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === "stripes") {
    for (let x = -height; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height, height);
      ctx.stroke();
    }
  } else if (pattern === "grid") {
    for (let x = 0; x <= width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (pattern === "confetti") {
    let row = 0;
    for (let y = 28; y < height; y += 88, row++) {
      let column = 0;
      for (let x = 28 + (row % 2) * 32; x < width; x += 80, column++) {
        ctx.save();
        ctx.translate(x, y);
        if ((row + column) % 2 === 0) {
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-3, -7, 6, 14);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  } else if (pattern === "hearts") {
    for (let y = 30; y < height; y += 84) {
      for (let x = 30; x < width; x += 84) {
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.bezierCurveTo(x - 25, y - 8, x - 25, y + 21, x, y + 36);
        ctx.bezierCurveTo(x + 25, y + 21, x + 25, y - 8, x, y + 8);
        ctx.fill();
      }
    }
  } else if (pattern === "stars") {
    for (let row = 0, y = 34; y < height; row++, y += 88) {
      for (let x = 34 + (row % 2) * 40; x < width; x += 80) {
        ctx.beginPath();
        for (let point = 0; point < 10; point++) {
          const radius = point % 2 === 0 ? 14 : 6;
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          const starX = x + Math.cos(angle) * radius;
          const starY = y + Math.sin(angle) * radius;
          if (point === 0) ctx.moveTo(starX, starY);
          else ctx.lineTo(starX, starY);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (pattern === "waves") {
    for (let y = 24; y < height; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x < width; x += 48) {
        ctx.quadraticCurveTo(x + 12, y - 12, x + 24, y);
        ctx.quadraticCurveTo(x + 36, y + 12, x + 48, y);
      }
      ctx.stroke();
    }
  } else if (pattern === "checker") {
    for (let row = 0, y = 0; y < height; row++, y += 48) {
      for (let column = 0, x = 0; x < width; column++, x += 48) {
        if ((row + column) % 2 === 0) ctx.fillRect(x, y, 24, 24);
      }
    }
  } else if (pattern === "bubbles") {
    for (let row = 0, y = 28; y < height; row++, y += 76) {
      for (let x = 28 + (row % 2) * 36; x < width; x += 72) {
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 4, y - 4, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === "diamonds") {
    for (let row = 0, y = 24; y < height; row++, y += 64) {
      for (let x = 24 + (row % 2) * 32; x < width; x += 64) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

function drawFrameStickers(
  ctx,
  stickers,
  width,
  height,
  outerPad,
  headerH,
  slotH,
  gap,
  rows,
) {
  if (stickers.length === 0) return;

  const sideX = outerPad / 2;
  const positions = [
    [sideX, outerPad / 2],
    [width - sideX, outerPad / 2],
    [sideX, height - outerPad / 2],
    [width - sideX, height - outerPad / 2],
  ];

  for (let row = 0; row < rows; row++) {
    const y = outerPad + headerH + row * (slotH + gap) + slotH / 2;
    positions.push([sideX, y], [width - sideX, y]);
  }

  ctx.save();
  ctx.font = '30px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  ctx.shadowBlur = 4;

  positions.forEach(([x, y], index) => {
    ctx.fillText(stickers[index % stickers.length], x, y);
  });

  ctx.restore();
}

// =========================================================
// RENDERING CETAKAN AKHIR (HTML5 CANVAS RESOLUSI TINGGI)
// =========================================================
let overlayLayoutCache = null;

function getOverlayPhotoAreas(image, src) {
  if (overlayLayoutCache?.src === src) return overlayLayoutCache.areas;

  const scale = Math.min(
    1,
    1024 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const width = canvas.width;
  const height = canvas.height;
  let artworkLeft = width;
  let artworkTop = height;
  let artworkRight = -1;
  let artworkBottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 4) {
        artworkLeft = Math.min(artworkLeft, x);
        artworkTop = Math.min(artworkTop, y);
        artworkRight = Math.max(artworkRight, x);
        artworkBottom = Math.max(artworkBottom, y);
      }
    }
  }
  // Keep a small margin for antialiased artwork at the crop boundary.
  const left = Math.max(0, artworkLeft - 2);
  const top = Math.max(0, artworkTop - 2);
  const right = Math.min(width, artworkRight + 3);
  const bottom = Math.min(height, artworkBottom + 3);
  const bounds =
    artworkRight < 0
      ? { x: 0, y: 0, width: 1, height: 1 }
      : {
          x: left / width,
          y: top / height,
          width: (right - left) / width,
          height: (bottom - top) / height,
        };
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  const neighbors = new Int32Array(4);
  const areas = [];

  for (let start = 0; start < visited.length; start++) {
    if (visited[start] || pixels[start * 4 + 3] > 32) continue;
    let head = 0;
    let tail = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let touchesEdge = false;
    queue[tail++] = start;
    visited[start] = 1;

    while (head < tail) {
      const position = queue[head++];
      const x = position % width;
      const y = Math.floor(position / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesEdge = true;
      }

      neighbors[0] = x > 0 ? position - 1 : -1;
      neighbors[1] = x < width - 1 ? position + 1 : -1;
      neighbors[2] = y > 0 ? position - width : -1;
      neighbors[3] = y < height - 1 ? position + width : -1;
      for (const neighbor of neighbors) {
        if (
          neighbor >= 0 &&
          !visited[neighbor] &&
          pixels[neighbor * 4 + 3] <= 32
        ) {
          visited[neighbor] = 1;
          queue[tail++] = neighbor;
        }
      }
    }

    // Exclude the transparent exterior, thin decorative gaps, and outlines.
    const areaWidth = maxX - minX + 1;
    const areaHeight = maxY - minY + 1;
    if (
      !touchesEdge &&
      tail >= width * height * 0.005 &&
      areaWidth >= width * 0.06 &&
      areaHeight >= height * 0.06 &&
      tail >= areaWidth * areaHeight * 0.45
    ) {
      areas.push({
        x: minX / width,
        y: minY / height,
        width: areaWidth / width,
        height: areaHeight / height,
      });
    }
  }

  areas.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const area of areas) {
    const row = rows.find((items) =>
      items.some(
        (item) =>
          Math.min(item.y + item.height, area.y + area.height) -
            Math.max(item.y, area.y) >
          Math.min(item.height, area.height) / 2,
      ),
    );
    if (row) row.push(area);
    else rows.push([area]);
  }
  const sortedAreas = rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
  overlayLayoutCache = { src, areas: sortedAreas, bounds };
  return sortedAreas;
}

function drawPhotoCover(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

async function renderOverlayPhotobooth(theme, overlay, areas) {
  if (areas.length > 8) {
    throw new Error(
      "Bingkai memiliki lebih dari 8 area foto, melebihi batas aplikasi.",
    );
  }
  if (areas.length !== state.photoCount) {
    throw new Error(
      `Bingkai memiliki ${areas.length} area foto. Pilih ${areas.length} foto agar sesuai dengan bingkai.`,
    );
  }

  const scale = Math.min(
    1,
    4096 / Math.max(overlay.naturalWidth, overlay.naturalHeight),
  );
  getOverlayPhotoAreas(overlay, theme.overlayDataUrl);
  const bounds = overlayLayoutCache.bounds;
  const originalWidth = overlay.naturalWidth * scale;
  const originalHeight = overlay.naturalHeight * scale;
  const offsetX = bounds.x * originalWidth;
  const offsetY = bounds.y * originalHeight;
  const width = Math.max(1, Math.round(bounds.width * originalWidth));
  const height = Math.max(1, Math.round(bounds.height * originalHeight));
  finalOutputCanvas.width = width;
  finalOutputCanvas.height = height;
  const ctx = finalOutputCanvas.getContext("2d");
  ctx.fillStyle = state.backgroundColor || theme.bgColor;
  ctx.fillRect(0, 0, width, height);
  drawBackgroundPattern(
    ctx,
    state.backgroundPattern,
    theme.accentColor,
    width,
    height,
  );

  for (let i = 0; i < areas.length; i++) {
    const area = areas[i];
    const x = area.x * originalWidth - offsetX;
    const y = area.y * originalHeight - offsetY;
    const slotWidth = area.width * originalWidth;
    const slotHeight = area.height * originalHeight;
    if (state.photos[i]) {
      const photo = await loadImage(state.photos[i]);
      drawPhotoCover(ctx, photo, x, y, slotWidth, slotHeight);
    } else {
      ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
      ctx.fillRect(x, y, slotWidth, slotHeight);
      ctx.fillStyle = state.fontColor || theme.textColor;
      ctx.font = `bold ${Math.max(14, Math.round(width * 0.025))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(
        `SLOT #${i + 1} KOSONG`,
        x + slotWidth / 2,
        y + slotHeight / 2,
      );
    }
  }
  ctx.drawImage(overlay, -offsetX, -offsetY, originalWidth, originalHeight);
  updatePrintSizeInfo(width, height);
  drawFrameStickers(
    ctx,
    state.stickers,
    width,
    height,
    width * 0.1,
    0,
    height / areas.length,
    0,
    areas.length,
  );
}

async function renderFinalPhotobooth() {
  const theme = getActiveTheme();
  const count = state.photoCount;
  const overlayImg = await loadImage(theme.overlayDataUrl);
  if (overlayImg) {
    const areas = getOverlayPhotoAreas(overlayImg, theme.overlayDataUrl);
    if (areas.length) {
      await renderOverlayPhotobooth(theme, overlayImg, areas);
      return;
    }
  }
  const isGrid = state.layout === "grid" && count > 1;
  const caption = inputCaption.value.trim() || "RAYSTUDIO • 2026";
  const fontColor = state.fontColor || theme.textColor;

  // Dimensi setiap slot foto 3:2
  const slotW = isGrid ? 720 : 900;
  const slotH = Math.round(slotW * (2 / 3)); // Tepat 3:2

  const outerPad = 56;
  const gap = 32;
  const headerH = 95;
  const footerH = 110;

  const cols = isGrid ? 2 : 1;
  const rows = Math.ceil(count / cols);

  const canvasW = outerPad * 2 + cols * slotW + (cols - 1) * gap;
  const canvasH =
    outerPad * 2 + headerH + rows * slotH + (rows - 1) * gap + footerH;

  finalOutputCanvas.width = canvasW;
  finalOutputCanvas.height = canvasH;
  const ctx = finalOutputCanvas.getContext("2d");

  // 1. Background & Pattern
  ctx.fillStyle = state.backgroundColor || theme.bgColor;
  ctx.fillRect(0, 0, canvasW, canvasH);
  drawBackgroundPattern(
    ctx,
    state.backgroundPattern,
    theme.accentColor,
    canvasW,
    canvasH,
  );

  // 2. Ornamen Bingkai Luar
  if (theme.borderStyle === "double") {
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(22, 22, canvasW - 44, canvasH - 44);
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, canvasW - 64, canvasH - 64);
  } else if (theme.borderStyle === "film") {
    // Perforasi lubang film di sisi kiri dan kanan
    ctx.fillStyle = "#09090b";
    for (let y = 30; y < canvasH - 30; y += 44) {
      ctx.fillRect(14, y, 22, 26);
      ctx.fillRect(canvasW - 36, y, 22, 26);
    }
  }

  // 3. Header Studio / Logo
  const logoImg = await loadImage(theme.logoDataUrl);
  if (logoImg) {
    const maxLogoH = 64;
    const ratio = logoImg.width / logoImg.height;
    const drawW = maxLogoH * ratio;
    ctx.drawImage(logoImg, (canvasW - drawW) / 2, outerPad, drawW, maxLogoH);
  } else {
    ctx.fillStyle = fontColor;
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RAYSTUDIO", canvasW / 2, outerPad + 44);

    ctx.fillStyle = theme.accentColor;
    ctx.fillRect(canvasW / 2 - 45, outerPad + 60, 90, 4);
  }

  // 4. Gambar Setiap Slot Foto 3:2
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);

    const x = outerPad + col * (slotW + gap);
    const y = outerPad + headerH + row * (slotH + gap);

    if (theme.borderStyle === "polaroid") {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.22)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 10, y - 10, slotW + 20, slotH + 20);
      ctx.restore();
    }

    const photoData = state.photos[i];
    if (photoData) {
      const img = await loadImage(photoData);
      ctx.drawImage(img, x, y, slotW, slotH);
    } else {
      ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
      ctx.fillRect(x, y, slotW, slotH);
      ctx.fillStyle = fontColor;
      ctx.font = "bold 26px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`SLOT #${i + 1} KOSONG`, x + slotW / 2, y + slotH / 2);
    }

    // Border tipis foto
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = theme.borderStyle === "clean" ? 2 : 4;
    ctx.strokeRect(x, y, slotW, slotH);
  }

  // 5. Footer Caption & Tanggal
  const footerY = canvasH - outerPad - 35;
  ctx.fillStyle = fontColor;
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(caption, canvasW / 2, footerY);

  const dateStr = new Date().toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  ctx.font = "18px sans-serif";
  ctx.globalAlpha = 0.75;
  ctx.fillText(dateStr, canvasW / 2, footerY + 30);
  ctx.globalAlpha = 1;

  // 6. Overlay PNG Transparan Kustom (jika ada)
  if (overlayImg) {
    ctx.drawImage(overlayImg, 0, 0, canvasW, canvasH);
  }

  updatePrintSizeInfo(canvasW, canvasH);
  drawFrameStickers(
    ctx,
    state.stickers,
    canvasW,
    canvasH,
    outerPad,
    headerH,
    slotH,
    gap,
    rows,
  );
}

const PRINT_LONG_SIDE_MM = 152.4;
const PRINT_PAPER_STORAGE_KEY = "raystudio_print_paper";
const PAPER_SIZES = [
  { name: "2×6 in (strip photobooth)", w: 50.8, h: 152.4 },
  { name: "3R / 3,5×5 in", w: 88.9, h: 127 },
  { name: "4R / 4×6 in", w: 101.6, h: 152.4 },
  { name: "5R / 5×7 in", w: 127, h: 177.8 },
  { name: "6R / 6×8 in", w: 152.4, h: 203.2 },
  { name: "8R / 8×10 in", w: 203.2, h: 254 },
  { name: "A6", w: 105, h: 148 },
  { name: "A5", w: 148, h: 210 },
  { name: "A4", w: 210, h: 297 },
  { name: "Kartu Pokémon (63,5 × 88,5 mm)", w: 63.5, h: 88.5, cmDecimals: 2 },
  { name: "Plastik hologram (58 × 87 mm)", w: 58, h: 87 },
];
let printCanvasSize = null;
let currentPrintImage = "";
const selectedPrintResults = [];

function formatSize(wMm, hMm, cmDecimals = 1) {
  return `${(wMm / 10).toFixed(cmDecimals)} × ${(hMm / 10).toFixed(cmDecimals)} cm (${(wMm / 25.4).toFixed(2)} × ${(hMm / 25.4).toFixed(2)} in)`;
}

function getSelectedPaper() {
  const value = document.getElementById("printPaperSelect")?.value;
  return PAPER_SIZES[Number(value)] || null;
}

function getPrintLayout(
  width,
  height,
  copies = Number(document.getElementById("printCopiesSelect").value),
) {
  const paper = getSelectedPaper();
  let pageW;
  let pageH;
  if (!paper) {
    const mmPerPx = PRINT_LONG_SIDE_MM / Math.max(width, height);
    pageW = width * mmPerPx;
    pageH = height * mmPerPx;
  } else {
    const portrait = height >= width;
    pageW = portrait ? Math.min(paper.w, paper.h) : Math.max(paper.w, paper.h);
    pageH = portrait ? Math.max(paper.w, paper.h) : Math.min(paper.w, paper.h);
  }

  let best = null;
  const orientations =
    copies === 1
      ? [[pageW, pageH]]
      : [
          [pageW, pageH],
          [pageH, pageW],
        ];
  for (const [w, h] of orientations) {
    for (let columns = 1; columns <= copies; columns++) {
      const rows = Math.ceil(copies / columns);
      const mmPerPx = Math.min(w / columns / width, h / rows / height);
      if (!best || mmPerPx > best.mmPerPx) {
        best = {
          paper,
          copies,
          pageW: w,
          pageH: h,
          columns,
          rows,
          imageW: width * mmPerPx,
          imageH: height * mmPerPx,
          mmPerPx,
        };
      }
    }
  }
  const cellW = best.pageW / best.columns;
  const cellH = best.pageH / best.rows;
  best.fits = true;
  best.placements = Array.from({ length: copies }, (_, index) => ({
    x: (index % best.columns) * cellW + (cellW - best.imageW) / 2,
    y: Math.floor(index / best.columns) * cellH + (cellH - best.imageH) / 2,
    width: best.imageW,
    height: best.imageH,
  }));
  return best;
}

function initPrintPaperSelect() {
  const select = document.getElementById("printPaperSelect");
  select.add(new Option("Otomatis (ikuti hasil, sisi panjang 6 in)", "auto"));
  PAPER_SIZES.forEach((paper, index) =>
    select.add(new Option(paper.name, String(index))),
  );
  const saved = localStorage.getItem(PRINT_PAPER_STORAGE_KEY);
  if (saved && [...select.options].some((o) => o.value === saved)) {
    select.value = saved;
  }
  select.addEventListener("change", () => {
    localStorage.setItem(PRINT_PAPER_STORAGE_KEY, select.value);
    renderPrintSizeInfo();
  });
  document
    .getElementById("printCopiesSelect")
    .addEventListener("change", renderPrintSizeInfo);
  document
    .getElementById("printContentSelect")
    .addEventListener("change", renderPrintSizeInfo);
  document
    .getElementById("btnAddPrintResult")
    .addEventListener("click", addPrintResult);
  renderPrintSelection();
}

function updatePrintSizeInfo(width, height) {
  printCanvasSize = { width, height };
}

function refreshCurrentPrintImage() {
  currentPrintImage = finalOutputCanvas.toDataURL("image/png");
  renderPrintSizeInfo();
}

function getPrintResults() {
  if (document.getElementById("printContentSelect").value === "selected") {
    return selectedPrintResults;
  }
  if (!printCanvasSize || !currentPrintImage) return [];
  return Array.from(
    { length: Number(document.getElementById("printCopiesSelect").value) },
    () => ({ ...printCanvasSize, src: currentPrintImage }),
  );
}

async function addPrintResult() {
  const button = document.getElementById("btnAddPrintResult");
  if (selectedPrintResults.length >= 8) return;
  button.disabled = true;
  try {
    window.clearTimeout(previewRenderTimer);
    previewRenderTimer = null;
    await previewRenderPromise;
    await renderFinalPhotobooth();
    refreshCurrentPrintImage();
    const nextCount = selectedPrintResults.length + 1;
    const initialLayout = getPrintLayout(
      printCanvasSize.width,
      printCanvasSize.height,
      nextCount,
    );
    selectedPrintResults.push({
      ...printCanvasSize,
      printWidthMm: Math.round(initialLayout.imageW),
      printHeightMm: Math.round(initialLayout.imageH),
      src: currentPrintImage,
    });
    document.getElementById("printContentSelect").value = "selected";
    renderPrintSelection();
    renderPrintSizeInfo();
  } catch (error) {
    console.error("Gagal menambahkan hasil cetak:", error);
    alert(
      error instanceof Error ? error.message : "Gagal menambahkan hasil cetak.",
    );
  } finally {
    button.disabled = selectedPrintResults.length >= 8;
  }
}

function renderPrintSelection() {
  const select = document.getElementById("printContentSelect");
  select.querySelector('option[value="selected"]').disabled =
    selectedPrintResults.length === 0;
  if (!selectedPrintResults.length) select.value = "current";
  document.getElementById("btnAddPrintResult").disabled =
    selectedPrintResults.length >= 8;
  document.getElementById("printSelectionStatus").textContent =
    `${selectedPrintResults.length}/8 hasil pilihan. Tambahkan hasil lain setelah memotret lagi; pilihan tersimpan selama halaman terbuka.`;
  const list = document.getElementById("printSelectionList");
  list.replaceChildren();
  selectedPrintResults.forEach((result, index) => {
    const item = document.createElement("div");
    item.className = "print-selection-item";
    const image = document.createElement("img");
    image.src = result.src;
    image.alt = `Hasil pilihan ${index + 1}`;
    const sizes = document.createElement("div");
    sizes.className = "print-selection-sizes";
    for (const [key, label] of [
      ["printWidthMm", "Lebar (cm)"],
      ["printHeightMm", "Tinggi (cm)"],
    ]) {
      const field = document.createElement("label");
      field.textContent = label;
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0.5";
      input.max = "30";
      input.step = "0.1";
      input.value = (result[key] / 10).toFixed(1);
      input.setAttribute("aria-label", `${label} hasil ${index + 1}`);
      input.addEventListener("input", () => {
        result[key] = input.valueAsNumber * 10;
        renderPrintSizeInfo();
      });
      sizes.append(field, input);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-secondary";
    remove.textContent = `Hapus ${index + 1}`;
    remove.setAttribute("aria-label", `Hapus hasil pilihan ${index + 1}`);
    remove.addEventListener("click", () => {
      selectedPrintResults.splice(index, 1);
      renderPrintSelection();
      renderPrintSizeInfo();
    });
    item.append(image, sizes, remove);
    list.appendChild(item);
  });
}

function renderPrintSheetPreview(layout, results) {
  const sheet = document.getElementById("printSheetPreview");
  sheet.replaceChildren();
  sheet.style.aspectRatio = `${layout.pageW} / ${layout.pageH}`;
  sheet.style.maxWidth = `${(320 * layout.pageW) / layout.pageH}px`;
  for (const [index, result] of results.entries()) {
    const placement = layout.placements[index];
    const image = document.createElement("img");
    image.src = result.src;
    image.alt = `Foto ${index + 1}, ${formatSize(placement.width, placement.height)}`;
    image.style.left = `${(100 * placement.x) / layout.pageW}%`;
    image.style.top = `${(100 * placement.y) / layout.pageH}%`;
    image.style.width = `${(100 * placement.width) / layout.pageW}%`;
    image.style.height = `${(100 * placement.height) / layout.pageH}%`;
    sheet.appendChild(image);
  }
}

function getManualPrintLayout(results) {
  const first = results[0];
  const base = getPrintLayout(first.width, first.height, 1);
  const portraitW = Math.min(base.pageW, base.pageH);
  const portraitH = Math.max(base.pageW, base.pageH);
  const orientations = [
    [portraitW, portraitH],
    [portraitH, portraitW],
  ];

  const pack = (pageW, pageH) => {
    const placements = [];
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let fits = true;
    let overflow = 0;
    for (const result of results) {
      const width = result.printWidthMm;
      const height = result.printHeightMm;
      if (width > pageW || height > pageH) {
        fits = false;
        overflow +=
          Math.max(0, width - pageW) * height +
          Math.max(0, height - pageH) * width;
      }
      if (x + width > pageW) {
        x = 0;
        y += rowHeight;
        rowHeight = 0;
      }
      if (y + height > pageH) {
        fits = false;
        overflow += (y + height - pageH) * width;
      }
      placements.push({ x, y, width, height });
      x += width;
      rowHeight = Math.max(rowHeight, height);
    }
    return {
      placements,
      fits,
      overflow,
      usedArea: placements.reduce(
        (sum, item) => sum + item.width * item.height,
        0,
      ),
    };
  };

  const candidates = orientations.map(([pageW, pageH]) => ({
    pageW,
    pageH,
    ...pack(pageW, pageH),
  }));
  const fitting = candidates.filter((candidate) => candidate.fits);
  const chosen = (fitting.length ? fitting : candidates).sort((a, b) => {
    if (a.fits !== b.fits) return a.fits ? -1 : 1;
    if (!a.fits) return a.overflow - b.overflow;
    return b.usedArea / (b.pageW * b.pageH) - a.usedArea / (a.pageW * a.pageH);
  })[0];
  return {
    paper: base.paper,
    copies: results.length,
    pageW: chosen.pageW,
    pageH: chosen.pageH,
    placements: chosen.placements,
    fits: chosen.fits,
    columns: 0,
    rows: chosen.placements.length,
  };
}

function renderPrintSizeInfo() {
  const list = document.getElementById("printSizeList");
  const isSelected =
    document.getElementById("printContentSelect").value === "selected";
  document.getElementById("printCopiesSettings").hidden = isSelected;
  document.getElementById("printCopiesSelect").disabled = isSelected;
  const results = getPrintResults();
  if (!list || !results.length) return;
  const { width, height } = results[0];
  const invalidSize =
    isSelected &&
    results.some(
      (result) =>
        !Number.isFinite(result.printWidthMm) ||
        !Number.isFinite(result.printHeightMm) ||
        result.printWidthMm < 5 ||
        result.printHeightMm < 5 ||
        result.printWidthMm > 300 ||
        result.printHeightMm > 300,
    );
  const layout = invalidSize
    ? { ...getPrintLayout(width, height, 1), copies: results.length }
    : isSelected
      ? getManualPrintLayout(results)
      : getPrintLayout(width, height, results.length);
  if (!invalidSize) renderPrintSheetPreview(layout, results);
  const dpi = layout.mmPerPx ? Math.round(25.4 / layout.mmPerPx) : 0;
  const sizeLabel = isSelected ? "Ukuran tiap hasil" : "Ukuran tiap hasil";
  const rows = layout.paper
    ? [
        [
          "Ukuran kertas",
          formatSize(layout.pageW, layout.pageH, layout.paper.cmDecimals),
        ],
      ]
    : [["Ukuran kertas", formatSize(layout.pageW, layout.pageH)]];
  if (isSelected) {
    results.forEach((result, index) => {
      rows.push([
        `Foto ${index + 1}`,
        invalidSize
          ? "Ukuran harus antara 0,5–30 cm"
          : formatSize(result.printWidthMm, result.printHeightMm),
      ]);
    });
  } else {
    rows.push([sizeLabel, formatSize(layout.imageW, layout.imageH)]);
    rows.push(["Resolusi file", `${width} × ${height} px (±${dpi} DPI)`]);
  }
  rows.splice(1, 0, ["Jumlah per lembar", `${layout.copies} hasil`]);
  list.replaceChildren();
  for (const [label, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    list.append(dt, dd);
  }

  const paperEl = document.getElementById("printSizePaper");
  const warning = document.getElementById("printLayoutWarning");
  warning.textContent = invalidSize
    ? "Ukuran tiap foto harus antara 0,5 cm dan 30 cm."
    : layout.fits === false
      ? "Ukuran foto pilihan tidak muat pada kertas. Kecilkan ukuran foto atau pilih kertas lebih besar."
      : "";
  document.getElementById("btnPrintResult").disabled =
    invalidSize || layout.fits === false;
  if (invalidSize || layout.fits === false) {
    paperEl.textContent = "";
    return;
  }
  if (isSelected) {
    const minDpi = Math.min(
      ...results.map((result, index) => {
        const placement = layout.placements[index];
        const scale = Math.min(
          placement.width / result.width,
          placement.height / result.height,
        );
        return 25.4 / scale;
      }),
    );
    const orientation = layout.pageW > layout.pageH ? "landscape" : "portrait";
    paperEl.textContent = `Semua foto muat. Tata letak mengikuti urutan pilihan; orientasi ${orientation}. Foto dipaskan tanpa dipotong. Pilih kertas dan skala 100% di dialog printer.`;
    if (minDpi < 150)
      paperEl.textContent +=
        " Resolusi cetak rendah pada setidaknya satu foto.";
    return;
  }
  if (layout.copies > 1) {
    const orientation = layout.pageW > layout.pageH ? "landscape" : "portrait";
    paperEl.textContent = `Tata letak ${layout.columns} kolom × ${layout.rows} baris. Pilih kertas yang sesuai, orientasi ${orientation}, dan skala 100% di dialog printer.`;
    if (
      results.some((result) => {
        const scale = Math.min(
          layout.imageW / result.width,
          layout.imageH / result.height,
        );
        return 25.4 / scale < 150;
      })
    )
      paperEl.textContent += " Resolusi rendah, hasil cetak bisa kurang tajam.";
    return;
  }
  if (layout.paper) {
    const spareW = layout.pageW - layout.imageW;
    const spareH = layout.pageH - layout.imageH;
    const notes = [];
    if (Math.max(spareW, spareH) > 1) {
      notes.push(
        "Rasio berbeda dengan kertas, sisa area akan putih (foto tidak terpotong).",
      );
    }
    if (dpi < 150)
      notes.push("Resolusi rendah, hasil cetak bisa kurang tajam.");
    paperEl.textContent = notes.join(" ") || "Foto pas memenuhi kertas.";
    return;
  }

  const ratio =
    Math.min(layout.pageW, layout.pageH) / Math.max(layout.pageW, layout.pageH);
  const match = PAPER_SIZES.find((paper) => {
    const paperRatio = Math.min(paper.w, paper.h) / Math.max(paper.w, paper.h);
    return Math.abs(paperRatio - ratio) / paperRatio < 0.04;
  });
  const fitting = PAPER_SIZES.find(
    (paper) =>
      Math.min(paper.w, paper.h) >=
        Math.min(layout.pageW, layout.pageH) - 0.5 &&
      Math.max(paper.w, paper.h) >= Math.max(layout.pageW, layout.pageH) - 0.5,
  );
  if (match) {
    paperEl.textContent = `Kertas yang disarankan: ${match.name}.`;
    if (match.w === 50.8) {
      paperEl.textContent +=
        " Bisa juga 2 strip sekaligus di kertas 4R / 4×6 in lalu digunting.";
    }
  } else if (fitting) {
    paperEl.textContent = `Rasio tidak standar. Gunakan kertas ${fitting.name} atau lebih besar, lalu gunting sesuai ukuran di atas.`;
  } else {
    paperEl.textContent =
      "Rasio tidak standar. Gunakan kertas kustom sesuai ukuran di atas.";
  }
}

function schedulePreviewRender() {
  const previewModal = document.getElementById("previewModal");
  if (previewModal.classList.contains("hidden")) return;

  window.clearTimeout(previewRenderTimer);
  previewRenderTimer = window.setTimeout(() => {
    previewRenderTimer = null;
    previewRenderPromise = previewRenderPromise
      .then(() => renderFinalPhotobooth())
      .then(() => refreshCurrentPrintImage())
      .catch((error) => {
        console.error("Gagal memperbarui pratinjau otomatis:", error);
        alert(
          error instanceof Error
            ? error.message
            : "Gagal memperbarui pratinjau.",
        );
      });
  }, 80);
}

async function openPreviewModal() {
  window.clearTimeout(previewRenderTimer);
  previewRenderTimer = null;
  try {
    await previewRenderPromise;
    await renderFinalPhotobooth();
    refreshCurrentPrintImage();
    document.getElementById("previewModal").classList.remove("hidden");
    return true;
  } catch (error) {
    console.error("Gagal memuat pratinjau:", error);
    alert(
      error instanceof Error
        ? error.message
        : "Gagal memuat pratinjau. Periksa koneksi dan akses gambar tema.",
    );
    return false;
  }
}

function isSupportedDriveOrigin() {
  return (
    window.location.protocol === "https:" ||
    (window.location.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname))
  );
}

function setDriveSyncStatus(message, stateName = "info") {
  driveSyncStatus.textContent = message;
  driveSyncStatus.dataset.state = stateName;
}

function loadGoogleIdentityServices() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (googleIdentityServicesPromise) return googleIdentityServicesPromise;

  googleIdentityServicesPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) resolve();
      else reject(new Error("Layanan login Google tidak tersedia."));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Tidak dapat memuat layanan login Google."));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    googleIdentityServicesPromise = null;
    throw error;
  });

  return googleIdentityServicesPromise;
}

function clearDriveConnection() {
  driveAccessToken = null;
  driveAccessTokenExpiresAt = 0;
  driveConnectedClientId = "";
  btnSaveToDrive.disabled = true;
  btnConnectDrive.textContent = "Hubungkan Drive";
}

async function connectGoogleDrive() {
  if (!isSupportedDriveOrigin()) {
    setDriveSyncStatus(
      "Drive perlu localhost/HTTPS. Jalankan python3 -m http.server 8000 di folder aplikasi, lalu buka http://localhost:8000.",
      "error",
    );
    return;
  }

  const clientId = driveClientIdInput.value.trim();
  if (!clientId) {
    setDriveSyncStatus(
      "Masukkan Google OAuth Client ID terlebih dahulu.",
      "error",
    );
    driveClientIdInput.focus();
    return;
  }

  if (!window.google?.accounts?.oauth2) {
    btnConnectDrive.disabled = true;
    setDriveSyncStatus("Memuat layanan login Google...");
    try {
      await loadGoogleIdentityServices();
      setDriveSyncStatus(
        "Layanan Google siap. Klik Hubungkan Drive sekali lagi.",
      );
    } catch (error) {
      console.error("Gagal memuat layanan login Google:", error);
      setDriveSyncStatus(error.message, "error");
    } finally {
      btnConnectDrive.disabled = false;
    }
    return;
  }

  btnConnectDrive.disabled = true;
  setDriveSyncStatus("Menunggu persetujuan akun Google...");
  try {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (tokenResponse) => {
        btnConnectDrive.disabled = false;
        if (tokenResponse.error || !tokenResponse.access_token) {
          clearDriveConnection();
          const reason =
            tokenResponse.error_description ||
            tokenResponse.error ||
            "Google tidak memberikan token akses.";
          setDriveSyncStatus(`Koneksi Drive gagal: ${reason}`, "error");
          return;
        }

        driveAccessToken = tokenResponse.access_token;
        driveAccessTokenExpiresAt =
          Date.now() + (Number(tokenResponse.expires_in) || 3600) * 1000;
        driveConnectedClientId = clientId;
        btnConnectDrive.textContent = "Perbarui Koneksi";
        btnSaveToDrive.disabled = false;
        setDriveSyncStatus("Drive terhubung. Hasil PNG siap disimpan.");
      },
      error_callback: (error) => {
        btnConnectDrive.disabled = false;
        console.error("Login Google Drive gagal:", error);
        setDriveSyncStatus(
          error.message || "Login Google dibatalkan atau gagal.",
          "error",
        );
      },
    });

    const hasValidToken =
      driveAccessToken && Date.now() < driveAccessTokenExpiresAt;
    tokenClient.requestAccessToken({
      prompt: hasValidToken ? "" : "consent",
    });
  } catch (error) {
    btnConnectDrive.disabled = false;
    console.error("Tidak dapat menghubungkan Google Drive:", error);
    setDriveSyncStatus(error.message, "error");
  }
}

async function savePreviewToDrive() {
  if (!driveAccessToken || Date.now() >= driveAccessTokenExpiresAt) {
    clearDriveConnection();
    setDriveSyncStatus(
      "Sesi Drive berakhir. Hubungkan kembali akun Google.",
      "error",
    );
    return;
  }

  btnSaveToDrive.disabled = true;
  setDriveSyncStatus("Mengunggah hasil foto ke Google Drive...");

  try {
    const imageBlob = await new Promise((resolve, reject) => {
      finalOutputCanvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Tidak dapat menyiapkan file PNG."));
      }, "image/png");
    });
    const boundary = `raystudio-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}`;
    const fileName = `Raystudio-${new Date()
      .toISOString()
      .replace(/[:.]/g, "-")}.png`;
    const metadata = JSON.stringify({ name: fileName, mimeType: "image/png" });
    const body = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: image/png\r\n\r\n`,
        imageBlob,
        `\r\n--${boundary}--`,
      ],
      { type: `multipart/related; boundary=${boundary}` },
    );
    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${driveAccessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      },
    );

    if (response.status === 401) {
      clearDriveConnection();
      throw new Error("Sesi Drive berakhir. Hubungkan kembali akun Google.");
    }
    if (!response.ok) {
      const details = (await response.text()).slice(0, 240);
      throw new Error(`Unggahan gagal (${response.status}): ${details}`);
    }

    const file = await response.json();
    driveSyncStatus.replaceChildren(
      document.createTextNode(`Tersimpan di Drive: ${file.name || fileName}`),
    );
    if (file.webViewLink) {
      const link = document.createElement("a");
      link.href = file.webViewLink;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = " Buka file";
      driveSyncStatus.append(link);
    }
    driveSyncStatus.dataset.state = "success";
  } catch (error) {
    console.error("Gagal menyimpan hasil ke Google Drive:", error);
    setDriveSyncStatus(error.message, "error");
  } finally {
    btnSaveToDrive.disabled = !driveAccessToken;
  }
}

// =========================================================
// EVENT LISTENERS
// =========================================================
function bindEvents() {
  // Kamera
  cameraSelect.addEventListener("change", (e) => {
    if (e.target.value) startCamera(e.target.value);
  });

  document
    .getElementById("btnRefreshCam")
    .addEventListener("click", initCameraSystem);
  btnCloseCamera.addEventListener("click", stopCamera);
  const btnOpenCamera = document.getElementById("btnOpenCamera");
  const btnOpenCameraPlaceholder = document.getElementById(
    "btnOpenCameraPlaceholder",
  );
  const openCamera = async () => {
    btnOpenCamera.disabled = true;
    btnOpenCameraPlaceholder.disabled = true;
    cameraStatusText.textContent = "Menghubungkan ke kamera...";
    await initCameraSystem();
  };
  btnOpenCamera.addEventListener("click", openCamera);
  btnOpenCameraPlaceholder.addEventListener("click", openCamera);
  new MutationObserver(() => {
    const closed = !cameraPlaceholder.classList.contains("hidden");
    btnOpenCamera.disabled = !closed;
    btnOpenCameraPlaceholder.disabled = !closed;
  }).observe(cameraPlaceholder, {
    attributes: true,
    attributeFilter: ["class"],
  });

  btnFullscreenCamera.addEventListener("click", async () => {
    cameraFullscreenStatus.textContent = "";
    cameraFullscreenStatus.classList.add("hidden");

    try {
      if (document.fullscreenElement === cameraColumn) {
        await document.exitFullscreen();
      } else {
        await cameraColumn.requestFullscreen();
      }
    } catch (error) {
      console.error("Gagal mengaktifkan layar penuh kamera:", error);
      cameraFullscreenStatus.textContent =
        "Layar penuh tidak dapat diaktifkan. Coba lagi atau gunakan browser lain.";
      cameraFullscreenStatus.classList.remove("hidden");
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const isFullscreen = document.fullscreenElement === cameraColumn;
    cameraColumn.classList.toggle("fullscreen-active", isFullscreen);
    if (isFullscreen) {
      photoResultsPanel.append(captureButtons);
      cameraColumn.append(previewModal);
    } else {
      captureControls.append(captureButtons);
      previewModalParent.insertBefore(previewModal, previewModalNextSibling);
      closePhotoViewer();
    }
    photoResultsHeading.textContent = isFullscreen
      ? "Hasil Foto (Klik untuk Melihat)"
      : "Hasil Foto (Klik untuk Ambil Ulang)";
    renderSlots();
    btnFullscreenCamera.setAttribute("aria-pressed", String(isFullscreen));
    btnFullscreenCamera.textContent = isFullscreen ? "⤢" : "⛶ Layar Penuh";
    btnFullscreenCamera.setAttribute(
      "aria-label",
      isFullscreen ? "Keluar layar penuh" : "Masuk layar penuh",
    );
    btnFullscreenCamera.title = isFullscreen
      ? "Keluar layar penuh"
      : "Masuk layar penuh";
    if (!isFullscreen) {
      cameraFullscreenStatus.textContent = "";
      cameraFullscreenStatus.classList.add("hidden");
    }
  });

  document.getElementById("btnClosePhotoViewer").addEventListener("click", closePhotoViewer);
  btnPreviousPhoto.addEventListener("click", () => movePhotoViewer(-1));
  btnNextPhoto.addEventListener("click", () => movePhotoViewer(1));
  document.getElementById("btnRetakePhoto").addEventListener("click", () => {
    state.targetSlotIndex = viewedPhotoIndex;
    closePhotoViewer();
    renderSlots();
    updateProgressUI();
    slotsContainer.children[state.targetSlotIndex]?.focus();
  });
  btnFullscreenPreview.addEventListener("click", openPreviewModal);
  document.addEventListener("keydown", (event) => {
    if (photoViewer.classList.contains("hidden")) return;
    if (event.key === "Escape") closePhotoViewer();
    if (event.key === "ArrowLeft") movePhotoViewer(-1);
    if (event.key === "ArrowRight") movePhotoViewer(1);
  });

  chkMirror.addEventListener("change", (e) => {
    videoFeed.classList.toggle("mirrored", e.target.checked);
  });
  videoFeed.classList.add("mirrored");

  chkGrid.addEventListener("change", (e) => {
    gridOverlay.classList.toggle("hidden", !e.target.checked);
  });

  chkSimMode.addEventListener("change", (e) => {
    if (e.target.checked) {
      startSimulation();
    } else if (cameraSelect.value) {
      startCamera(cameraSelect.value);
    } else {
      stopCamera();
    }
  });

  document
    .getElementById("btnEnableSimFallback")
    .addEventListener("click", startSimulation);

  // Tombol Capture & Sesi
  document
    .getElementById("btnCaptureSingle")
    .addEventListener("click", captureSingleSlot);
  document
    .getElementById("btnStartAuto")
    .addEventListener("click", startAutoSession);
  document.getElementById("btnResetSession").addEventListener("click", () => {
    if (state.isCapturingSequence) return;
    state.photos = new Array(state.photoCount).fill(null);
    state.targetSlotIndex = 0;
    renderSlots();
    updateProgressUI();
  });

  // Preset & Pengaturan Jumlah Foto Manual
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setPhotoCount(btn.dataset.count, btn.dataset.layout);
    });
  });

  inputPhotoCount.addEventListener("change", (e) => {
    setPhotoCount(e.target.value);
  });

  selectLayout.addEventListener("change", (e) => {
    state.layout = e.target.value;
    setPhotoCount(state.photoCount, state.layout);
  });

  const themeBgColorInput = document.getElementById("themeBgColor");
  const themeBgColorValue = document.getElementById("themeBgColorValue");
  const frameColorSwatches = document.querySelectorAll(".frame-color-swatch");
  const syncFrameColorPicker = () => {
    const color = themeBgColorInput.value.toLowerCase();
    themeBgColorValue.textContent = color.toUpperCase();
    frameColorSwatches.forEach((swatch) => {
      swatch.setAttribute(
        "aria-pressed",
        String(swatch.dataset.frameColor === color),
      );
    });
  };

  themeBgColorInput.addEventListener("input", syncFrameColorPicker);
  frameColorSwatches.forEach((swatch) => {
    swatch.addEventListener("click", () => {
      themeBgColorInput.value = swatch.dataset.frameColor;
      syncFrameColorPicker();
    });
  });
  syncFrameColorPicker();

  const bindDecorationColorPicker = (input, selector, dataKey, stateKey) => {
    input.addEventListener("input", () => {
      state[stateKey] = input.value;
      syncDecorationColorSwatches();
      schedulePreviewRender();
    });

    document.querySelectorAll(selector).forEach((swatch) => {
      swatch.addEventListener("click", () => {
        input.value = swatch.dataset[dataKey];
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
  };

  bindDecorationColorPicker(
    backgroundColorInput,
    ".background-color-swatch",
    "backgroundColor",
    "backgroundColor",
  );
  bindDecorationColorPicker(
    fontColorInput,
    ".font-color-swatch",
    "fontColor",
    "fontColor",
  );
  syncDecorationColorSwatches();

  backgroundPatternSelect.addEventListener("change", (e) => {
    state.backgroundPattern = e.target.value;
    schedulePreviewRender();
  });

  document.querySelectorAll('input[name="frameSticker"]').forEach((input) => {
    input.addEventListener("change", () => {
      state.stickers = Array.from(
        document.querySelectorAll('input[name="frameSticker"]:checked'),
      ).map((sticker) => sticker.value);
      schedulePreviewRender();
    });
  });

  // Modal Tema
  const themeModal = document.getElementById("themeModal");
  const openThemeModal = (focusSavedThemes = false) => {
    themeModal.classList.remove("hidden");
    if (focusSavedThemes) {
      document.getElementById("savedThemesList").focus();
    }
  };

  document
    .getElementById("btnToggleThemeModal")
    .addEventListener("click", () => openThemeModal());
  const themePickerModal = document.getElementById("themePickerModal");
  document
    .getElementById("btnOpenThemePicker")
    .addEventListener("click", () => {
      themePickerModal.classList.remove("hidden");
      const grid = document.getElementById("themePickerGrid");
      const index = state.themes.findIndex(
        (t) => t.id === state.selectedThemeId,
      );
      grid.style.scrollBehavior = "auto";
      grid.scrollLeft = Math.max(0, index) * grid.clientWidth;
      grid.style.scrollBehavior = "";
      updatePickerCounter();
    });
  document
    .getElementById("themePickerGrid")
    .addEventListener("scroll", updatePickerCounter);
  document
    .getElementById("btnPickerPrev")
    .addEventListener("click", () => movePicker(-1));
  document
    .getElementById("btnPickerNext")
    .addEventListener("click", () => movePicker(1));
  document
    .getElementById("btnConfirmThemePicker")
    .addEventListener("click", () => {
      selectTheme(state.themes[getPickerIndex()]);
      closeThemePicker();
    });
  document
    .getElementById("btnCloseThemePicker")
    .addEventListener("click", closeThemePicker);
  themePickerModal.addEventListener("click", (e) => {
    if (e.target === themePickerModal) closeThemePicker();
  });
  document.addEventListener("keydown", (e) => {
    if (themePickerModal.classList.contains("hidden")) return;
    if (e.key === "Escape") closeThemePicker();
    if (e.key === "ArrowLeft") movePicker(-1);
    if (e.key === "ArrowRight") movePicker(1);
  });
  document
    .getElementById("btnQuickAddTheme")
    .addEventListener("click", () => openThemeModal());
  document
    .getElementById("btnQuickDeleteTheme")
    .addEventListener("click", () => openThemeModal(true));
  document
    .getElementById("btnCloseThemeModal")
    .addEventListener("click", () => {
      themeModal.classList.add("hidden");
    });

  const themeStorage = document.getElementById("themeStorage");
  const themeUploadStatus = document.getElementById("themeUploadStatus");

  // Android bisa membatalkan akses file yang dipilih; salin ke memori saat dipilih.
  const fileCopies = { themeOverlayUpload: null, themeLogoUpload: null };
  function cacheSelectedFile(inputId) {
    const file = document.getElementById(inputId).files[0];
    fileCopies[inputId] = file
      ? file
          .arrayBuffer()
          .then((buf) => new File([buf], file.name, { type: file.type }))
      : null;
    if (fileCopies[inputId]) {
      fileCopies[inputId].catch((error) => {
        themeUploadStatus.dataset.state = "error";
        themeUploadStatus.textContent = `File tidak dapat dibaca: ${error.message}. Pilih ulang file dari galeri atau penyimpanan.`;
      });
    }
  }
  document
    .getElementById("themeLogoUpload")
    .addEventListener("change", () => cacheSelectedFile("themeLogoUpload"));

  let overlayPreviewUrl = null;
  function updateOverlayUploadPreview() {
    cacheSelectedFile("themeOverlayUpload");
    const file = document.getElementById("themeOverlayUpload").files[0];
    const box = document.getElementById("overlayUploadPreview");
    if (overlayPreviewUrl) URL.revokeObjectURL(overlayPreviewUrl);
    overlayPreviewUrl = null;
    if (!file) {
      box.hidden = true;
      return;
    }
    overlayPreviewUrl = URL.createObjectURL(file);
    const img = document.getElementById("overlayUploadPreviewImg");
    img.onload = () => {
      document.getElementById("overlayUploadMeta").textContent =
        `${img.naturalWidth} × ${img.naturalHeight} px • ${(file.size / 1024).toFixed(0)} KB`;
    };
    img.src = overlayPreviewUrl;
    document.getElementById("overlayUploadName").textContent = file.name;
    document.getElementById("overlayUploadMeta").textContent = "";
    box.hidden = false;
  }
  document
    .getElementById("themeOverlayUpload")
    .addEventListener("change", updateOverlayUploadPreview);

  // Simpan Tema Baru
  document
    .getElementById("formAddTheme")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("themeName").value.trim();
      if (!name) return;

      const submitButton = e.target.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      themeUploadStatus.dataset.state = "info";
      themeUploadStatus.textContent = "Menyimpan tema...";
      let uploaded;
      let settings;
      try {
        const logoFile = await fileCopies.themeLogoUpload;
        const overlayFile = await fileCopies.themeOverlayUpload;
        const logoDataUrl = await fileToDataUrl(logoFile);
        let overlayDataUrl;
        const shared = themeStorage.value === "supabase";
        if (shared) {
          settings = getSupabaseSettings();
          await runAdminAction("admin_check_pin", (p_pin) => ({ p_pin }));
          if (overlayFile) {
            uploaded = await uploadThemePng(overlayFile, settings);
            overlayDataUrl = uploaded.publicUrl;
          }
        } else {
          overlayDataUrl = await fileToDataUrl(overlayFile);
        }
        const newTheme = {
          id: "custom-" + Date.now(),
          name,
          bgColor: document.getElementById("themeBgColor").value,
          textColor: document.getElementById("themeTextColor").value,
          accentColor: document.getElementById("themeAccentColor").value,
          borderStyle: document.getElementById("themeBorderStyle").value,
          logoDataUrl,
          overlayDataUrl,
          builtin: false,
        };
        if (shared) {
          await runAdminAction("admin_save_theme", (p_pin) => ({
            p_pin,
            p_theme: newTheme,
          }));
          newTheme.remote = true;
          state.themes.push(newTheme);
        } else {
          state.themes.push(newTheme);
          saveCustomThemes();
        }
        selectTheme(newTheme);
        renderSavedThemesList();
        e.target.reset();
        updateOverlayUploadPreview();
        cacheSelectedFile("themeLogoUpload");
        themeUploadStatus.textContent = `Tema "${name}" berhasil ditambahkan.`;
      } catch (error) {
        console.error("Gagal menyimpan tema:", error);
        themeUploadStatus.dataset.state = "error";
        themeUploadStatus.textContent = `Gagal menyimpan tema: ${error.message}${uploaded ? ` File ${uploaded.path} sudah terunggah; hapus secara manual di Supabase jika tidak diperlukan.` : ""}`;
      } finally {
        submitButton.disabled = false;
      }
    });

  // Export & Import JSON Tema
  document.getElementById("btnExportThemes").addEventListener("click", () => {
    const customOnly = state.themes.filter((t) => !t.builtin);
    const blob = new Blob([JSON.stringify(customOnly, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "raystudio-themes.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  document
    .getElementById("inputImportThemes")
    .addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = JSON.parse(text);
        if (Array.isArray(imported)) {
          imported.forEach((item) => {
            if (item.name && item.bgColor) {
              state.themes.push({
                ...item,
                id:
                  "custom-" +
                  Date.now() +
                  "-" +
                  Math.random().toString(36).slice(2, 6),
                builtin: false,
              });
            }
          });
          saveCustomThemes();
          renderThemeSelector();
          renderSavedThemesList();
          alert("Tema berhasil diimpor!");
        }
      } catch {
        alert("File JSON tema tidak valid.");
      }
      e.target.value = "";
    });

  // Modal Preview & Download
  btnOpenPreview.addEventListener("click", openPreviewModal);
  document
    .getElementById("btnClosePreviewModal")
    .addEventListener("click", () => {
      previewModal.classList.add("hidden");
      window.clearTimeout(previewRenderTimer);
      previewRenderTimer = null;
    });

  driveClientIdInput.addEventListener("change", () => {
    const clientId = driveClientIdInput.value.trim();
    if (clientId) {
      localStorage.setItem(DRIVE_CLIENT_ID_STORAGE_KEY, clientId);
    } else {
      localStorage.removeItem(DRIVE_CLIENT_ID_STORAGE_KEY);
    }

    if (driveConnectedClientId && clientId !== driveConnectedClientId) {
      clearDriveConnection();
      setDriveSyncStatus("Client ID berubah. Hubungkan Drive kembali.");
    }
  });
  driveClientIdInput.addEventListener("focus", () => {
    if (!isSupportedDriveOrigin()) return;
    loadGoogleIdentityServices().catch((error) => {
      console.error("Gagal memuat layanan login Google:", error);
      setDriveSyncStatus(error.message, "error");
    });
  });
  btnConnectDrive.addEventListener("click", connectGoogleDrive);
  btnSaveToDrive.addEventListener("click", savePreviewToDrive);

  document.getElementById("btnDownloadPNG").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = finalOutputCanvas.toDataURL("image/png");
    a.download = `Raystudio-${Date.now()}.png`;
    a.click();
  });

  document.getElementById("btnDownloadJPG").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = finalOutputCanvas.toDataURL("image/jpeg", 0.95);
    a.download = `Raystudio-${Date.now()}.jpg`;
    a.click();
  });

  document
    .getElementById("btnPrintResult")
    .addEventListener("click", async () => {
      try {
        if (document.getElementById("printContentSelect").value === "current") {
          window.clearTimeout(previewRenderTimer);
          previewRenderTimer = null;
          await previewRenderPromise;
          await renderFinalPhotobooth();
          refreshCurrentPrintImage();
        }
        const results = getPrintResults();
        if (!results.length)
          throw new Error("Hasil foto belum tersedia untuk dicetak.");
        const isSelected =
          document.getElementById("printContentSelect").value === "selected";
        const layout = isSelected
          ? getManualPrintLayout(results)
          : getPrintLayout(results[0].width, results[0].height, results.length);
        if (!layout.fits) {
          throw new Error(
            "Ukuran foto pilihan tidak muat pada kertas. Kecilkan ukuran foto atau pilih kertas lebih besar.",
          );
        }
        const images = await Promise.all(
          results.map((result) => loadImage(result.src)),
        );
        const sheet = document.getElementById("printSheet");
        sheet.replaceChildren();
        sheet.style.display = "block";
        sheet.style.position = "fixed";
        sheet.style.inset = "0";
        sheet.style.width = "100%";
        sheet.style.height = "100%";
        for (const [index, image] of images.entries()) {
          const placement = layout.placements[index];
          image.style.position = "absolute";
          image.style.left = `${placement.x}mm`;
          image.style.top = `${placement.y}mm`;
          image.style.width = `${placement.width}mm`;
          image.style.height = `${placement.height}mm`;
          sheet.appendChild(image);
        }
        const pageStyle = document.createElement("style");
        pageStyle.textContent = `@page { size: ${layout.pageW}mm ${layout.pageH}mm; margin: 0; }`;
        document.head.appendChild(pageStyle);
        window.addEventListener(
          "afterprint",
          () => {
            pageStyle.remove();
            sheet.replaceChildren();
            sheet.removeAttribute("style");
          },
          { once: true },
        );
        window.print();
      } catch (error) {
        console.error("Gagal mencetak hasil:", error);
        alert(
          error instanceof Error ? error.message : "Gagal mencetak hasil foto.",
        );
      }
    });
}

function escapeHtml(str) {
  return str.replace(
    /[&<>"']/g,
    (m) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[m],
  );
}
