const DB_NAME = "random-photo-player";
const DB_VERSION = 1;
const IMAGE_STORE = "images";
const META_STORE = "meta";

const state = {
  db: null,
  images: [],
  urls: new Map(),
  currentId: null,
  previousId: null,
  timer: null,
  intervalSeconds: 5,
  avoidRepeat: true,
  loopBgm: true,
  media: null,
  bgmUrl: null,
  isPlaying: false,
};

const els = {
  currentImage: document.querySelector("#currentImage"),
  emptyState: document.querySelector("#emptyState"),
  counterText: document.querySelector("#counterText"),
  bgmText: document.querySelector("#bgmText"),
  thumbGrid: document.querySelector("#thumbGrid"),
  imageInput: document.querySelector("#imageInput"),
  bgmInput: document.querySelector("#bgmInput"),
  playButton: document.querySelector("#playButton"),
  playIcon: document.querySelector("#playIcon"),
  nextButton: document.querySelector("#nextButton"),
  previousButton: document.querySelector("#previousButton"),
  shuffleButton: document.querySelector("#shuffleButton"),
  muteButton: document.querySelector("#muteButton"),
  muteIcon: document.querySelector("#muteIcon"),
  settingsButton: document.querySelector("#settingsButton"),
  settingsDrawer: document.querySelector("#settingsDrawer"),
  drawerBackdrop: document.querySelector("#drawerBackdrop"),
  closeSettingsButton: document.querySelector("#closeSettingsButton"),
  settingsForm: document.querySelector("#settingsForm"),
  intervalInput: document.querySelector("#intervalInput"),
  intervalLabel: document.querySelector("#intervalLabel"),
  avoidRepeatInput: document.querySelector("#avoidRepeatInput"),
  loopBgmInput: document.querySelector("#loopBgmInput"),
  removeBgmButton: document.querySelector("#removeBgmButton"),
  audioPlayer: document.querySelector("#audioPlayer"),
  videoPlayer: document.querySelector("#videoPlayer"),
};

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE)) {
        db.createObjectStore(IMAGE_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function tx(storeName, mode = "readonly") {
  return state.db.transaction(storeName, mode).objectStore(storeName);
}

function getAll(storeName) {
  return new Promise((resolve, reject) => {
    const request = tx(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

function getMeta(key) {
  return new Promise((resolve, reject) => {
    const request = tx(META_STORE).get(key);
    request.onsuccess = () => resolve(request.result?.value);
    request.onerror = () => reject(request.error);
  });
}

function setMeta(key, value) {
  return new Promise((resolve, reject) => {
    const request = tx(META_STORE, "readwrite").put({ key, value });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function deleteMeta(key) {
  return new Promise((resolve, reject) => {
    const request = tx(META_STORE, "readwrite").delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function putImage(record) {
  return new Promise((resolve, reject) => {
    const request = tx(IMAGE_STORE, "readwrite").put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function deleteImage(id) {
  return new Promise((resolve, reject) => {
    const request = tx(IMAGE_STORE, "readwrite").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function uniqueId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function imageUrl(record) {
  if (!state.urls.has(record.id)) {
    state.urls.set(record.id, URL.createObjectURL(record.blob));
  }
  return state.urls.get(record.id);
}

function revokeImageUrl(id) {
  const url = state.urls.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    state.urls.delete(id);
  }
}

function currentImage() {
  return state.images.find((image) => image.id === state.currentId) || null;
}

function chooseRandomImage() {
  if (state.images.length === 0) return null;
  if (state.images.length === 1) return state.images[0];

  const pool =
    state.avoidRepeat && state.currentId
      ? state.images.filter((image) => image.id !== state.currentId)
      : state.images;
  return pool[Math.floor(Math.random() * pool.length)];
}

function showImage(record) {
  if (!record) {
    state.currentId = null;
    els.currentImage.removeAttribute("src");
    els.currentImage.classList.remove("is-visible");
    render();
    return;
  }

  state.previousId = state.currentId;
  state.currentId = record.id;
  els.currentImage.classList.remove("is-visible");
  window.setTimeout(() => {
    els.currentImage.src = imageUrl(record);
    els.currentImage.alt = record.name || "随机播放中的图片";
    els.currentImage.classList.add("is-visible");
    render();
  }, 80);
}

function showRandomImage() {
  showImage(chooseRandomImage());
}

function showPreviousImage() {
  if (!state.previousId) return;
  const record = state.images.find((image) => image.id === state.previousId);
  if (record) showImage(record);
}

function startSlideshow() {
  if (state.images.length === 0) return;
  window.clearInterval(state.timer);
  state.isPlaying = true;
  state.timer = window.setInterval(showRandomImage, state.intervalSeconds * 1000);
  renderPlayback();
}

function pauseSlideshow() {
  state.isPlaying = false;
  window.clearInterval(state.timer);
  state.timer = null;
  renderPlayback();
}

async function togglePlayback() {
  if (state.isPlaying) {
    pauseSlideshow();
    state.media?.pause();
    return;
  }

  if (!currentImage()) showRandomImage();
  startSlideshow();

  if (state.media) {
    try {
      await state.media.play();
    } catch {
      state.media.pause();
    }
  }
}

function renderPlayback() {
  els.playIcon.textContent = state.isPlaying ? "Ⅱ" : "▶";
  els.playButton.setAttribute("aria-label", state.isPlaying ? "暂停播放" : "开始播放");
}

function render() {
  const count = state.images.length;
  els.counterText.textContent = `${count} 张图片`;
  els.emptyState.classList.toggle("is-hidden", count > 0);
  els.shuffleButton.disabled = count === 0;
  els.previousButton.disabled = !state.previousId;
  els.nextButton.disabled = count === 0;
  els.playButton.disabled = count === 0;

  renderThumbnails();
  renderPlayback();
}

function renderThumbnails() {
  const fragment = document.createDocumentFragment();

  state.images.forEach((record) => {
    const card = document.createElement("article");
    card.className = `thumb-card${record.id === state.currentId ? " is-current" : ""}`;

    const selectButton = document.createElement("button");
    selectButton.className = "thumb-select";
    selectButton.type = "button";
    selectButton.setAttribute("aria-label", `播放 ${record.name || "图片"}`);
    selectButton.addEventListener("click", () => showImage(record));

    const img = document.createElement("img");
    img.src = imageUrl(record);
    img.alt = record.name || "图片缩略图";

    const deleteButton = document.createElement("button");
    deleteButton.className = "thumb-delete";
    deleteButton.type = "button";
    deleteButton.textContent = "×";
    deleteButton.setAttribute("aria-label", "删除图片");
    deleteButton.addEventListener("click", async (event) => {
      event.stopPropagation();
      await removeImage(record.id);
    });

    selectButton.append(img);
    card.append(selectButton, deleteButton);
    fragment.append(card);
  });

  els.thumbGrid.replaceChildren(fragment);
}

async function addImages(files) {
  const imageFiles = [...files].filter((file) => file.type.startsWith("image/"));
  if (imageFiles.length === 0) return;

  const createdAt = Date.now();
  await Promise.all(
    imageFiles.map((file, index) =>
      putImage({
        id: uniqueId(),
        name: file.name,
        type: file.type,
        blob: file,
        createdAt: createdAt + index,
      }),
    ),
  );

  await loadImages();
  if (!currentImage()) showRandomImage();
  render();
}

async function removeImage(id) {
  await deleteImage(id);
  revokeImageUrl(id);
  state.images = state.images.filter((image) => image.id !== id);
  if (state.currentId === id) showRandomImage();
  if (state.previousId === id) state.previousId = null;
  if (state.images.length === 0) pauseSlideshow();
  render();
}

async function loadImages() {
  state.images = (await getAll(IMAGE_STORE)).sort((a, b) => a.createdAt - b.createdAt);
}

function setActiveMedia(record) {
  if (state.bgmUrl) URL.revokeObjectURL(state.bgmUrl);
  state.bgmUrl = null;

  els.audioPlayer.pause();
  els.videoPlayer.pause();
  els.audioPlayer.removeAttribute("src");
  els.videoPlayer.removeAttribute("src");
  state.media = null;

  if (!record) {
    els.bgmText.textContent = "未选择 BGM";
    return;
  }

  const isVideo = record.type.startsWith("video/");
  state.media = isVideo ? els.videoPlayer : els.audioPlayer;
  state.bgmUrl = URL.createObjectURL(record.blob);
  state.media.src = state.bgmUrl;
  state.media.loop = state.loopBgm;
  state.media.muted = false;
  els.muteIcon.textContent = "♪";
  els.bgmText.textContent = record.name || "已选择 BGM";
}

async function setBgm(file) {
  if (!file) return;
  if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) return;

  const record = {
    name: file.name,
    type: file.type,
    blob: file,
    updatedAt: Date.now(),
  };

  await setMeta("bgm", record);
  setActiveMedia(record);
}

async function removeBgm() {
  await deleteMeta("bgm");
  setActiveMedia(null);
}

async function loadSettings() {
  const settings = (await getMeta("settings")) || {};
  state.intervalSeconds = Number(settings.intervalSeconds || 5);
  state.avoidRepeat = settings.avoidRepeat !== false;
  state.loopBgm = settings.loopBgm !== false;

  els.intervalInput.value = String(state.intervalSeconds);
  els.intervalLabel.textContent = String(state.intervalSeconds);
  els.avoidRepeatInput.checked = state.avoidRepeat;
  els.loopBgmInput.checked = state.loopBgm;
}

async function saveSettings() {
  state.intervalSeconds = Number(els.intervalInput.value);
  state.avoidRepeat = els.avoidRepeatInput.checked;
  state.loopBgm = els.loopBgmInput.checked;
  if (state.media) state.media.loop = state.loopBgm;

  await setMeta("settings", {
    intervalSeconds: state.intervalSeconds,
    avoidRepeat: state.avoidRepeat,
    loopBgm: state.loopBgm,
  });

  if (state.isPlaying) startSlideshow();
}

function openSettings() {
  els.settingsDrawer.classList.add("is-open");
  els.settingsDrawer.setAttribute("aria-hidden", "false");
}

function closeSettings() {
  els.settingsDrawer.classList.remove("is-open");
  els.settingsDrawer.setAttribute("aria-hidden", "true");
}

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return;
  try {
    await navigator.storage.persist();
  } catch {
    // Some browsers simply decline persistence. The app can still work.
  }
}

function bindEvents() {
  els.imageInput.addEventListener("change", async () => {
    await addImages(els.imageInput.files);
    els.imageInput.value = "";
  });

  els.bgmInput.addEventListener("change", async () => {
    await setBgm(els.bgmInput.files[0]);
    els.bgmInput.value = "";
  });

  els.playButton.addEventListener("click", togglePlayback);
  els.nextButton.addEventListener("click", showRandomImage);
  els.shuffleButton.addEventListener("click", showRandomImage);
  els.previousButton.addEventListener("click", showPreviousImage);

  els.muteButton.addEventListener("click", () => {
    if (!state.media) return;
    state.media.muted = !state.media.muted;
    els.muteButton.classList.toggle("is-active", state.media.muted);
    els.muteIcon.textContent = state.media.muted ? "×" : "♪";
  });

  els.settingsButton.addEventListener("click", openSettings);
  els.closeSettingsButton.addEventListener("click", closeSettings);
  els.drawerBackdrop.addEventListener("click", closeSettings);

  els.intervalInput.addEventListener("input", () => {
    els.intervalLabel.textContent = els.intervalInput.value;
  });

  els.settingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveSettings();
    closeSettings();
  });

  els.removeBgmButton.addEventListener("click", async () => {
    await removeBgm();
    closeSettings();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) state.media?.pause();
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./service-worker.js");
  } catch {
    // Service workers only work on http(s), localhost, or installed PWAs.
  }
}

async function init() {
  state.db = await openDb();
  await requestPersistentStorage();
  await loadSettings();
  await loadImages();
  setActiveMedia(await getMeta("bgm"));
  bindEvents();
  showImage(state.images[0] || null);
  render();
  registerServiceWorker();
}

init().catch((error) => {
  console.error(error);
  els.emptyState.innerHTML = "<strong>启动失败</strong><span>浏览器存储不可用</span>";
});
