(() => {
  const modal = document.getElementById("operatorModal");
  const start = document.getElementById("btnStartOperator");
  const stop = document.getElementById("btnStopOperator");
  const copy = document.getElementById("btnCopyOperatorLink");
  const link = document.getElementById("operatorLink");
  const status = document.getElementById("operatorHostStatus");
  const peers = new Map();
  let signal = null;
  let latestResult = null;
  let statusTimer = null;
  let statusError = "";
  let remoteStarting = false;

  function cameraReady() {
    return state.simulationMode || Boolean(
      state.stream?.getVideoTracks().some((track) => track.readyState === "live") &&
      videoFeed.videoWidth && videoFeed.videoHeight,
    );
  }

  function sendStatus() {
    if (!signal) return;
    const message = JSON.stringify({ type: "status", ready: cameraReady(), busy: state.isCapturingSequence || remoteStarting });
    for (const entry of peers.values()) {
      if (entry.channel.readyState === "open") entry.channel.send(message);
    }
    status.textContent = statusError || `Aktif. ${[...peers.values()].filter((entry) => entry.channel.readyState === "open").length} perangkat operator terhubung.`;
  }

  function sendLatest(entry) {
    if (!latestResult || entry.channel.readyState !== "open") return;
    entry.pending = latestResult;
    if (entry.sending) return;
    entry.sending = true;
    (async () => {
      while (entry.pending && entry.channel.readyState === "open") {
        const result = entry.pending;
        entry.pending = null;
        await operatorSendResult(entry.channel, result.photos, result.final);
      }
    })().catch((error) => {
      console.error("Gagal mengirim hasil ke operator:", error);
      statusError = error.message;
      status.textContent = statusError;
      entry.peer.close();
    }).finally(() => { entry.sending = false; });
  }

  function publishResult() {
    if (!signal || !state.photos.every(Boolean)) return;
    try {
      latestResult = { photos: [...state.photos], final: finalOutputCanvas.toDataURL("image/png") };
      for (const entry of peers.values()) sendLatest(entry);
    } catch (error) {
      console.error("Gagal menyiapkan hasil operator:", error);
      statusError = "Hasil tidak dapat dikirim ke operator. Periksa akses gambar tema.";
      status.textContent = statusError;
      for (const entry of peers.values()) {
        if (entry.channel.readyState === "open") {
          entry.channel.send(JSON.stringify({ type: "error", message: statusError }));
        }
      }
    }
  }

  async function handleCommand(entry, message) {
    if (message.type !== "capture") return;
    if (state.isCapturingSequence || remoteStarting || !cameraReady()) {
      entry.channel.send(JSON.stringify({ type: "error", message: state.isCapturingSequence || remoteStarting ? "Sesi foto sedang berjalan." : "Kamera photobooth belum siap." }));
      return;
    }
    remoteStarting = true;
    sendStatus();
    const activeSignal = signal;
    let startedCapture = false;
    try {
      statusError = "";
      document.getElementById("previewModal").classList.add("hidden");
      window.clearTimeout(previewRenderTimer);
      previewRenderTimer = null;
      modal.classList.add("hidden");
      await previewRenderPromise;
      if (signal !== activeSignal) return;
      if (!cameraReady()) throw new Error("Kamera photobooth belum siap.");
      if (state.isCapturingSequence) {
        if (entry.channel.readyState === "open") {
          entry.channel.send(JSON.stringify({ type: "error", message: "Sesi foto sedang berjalan." }));
        }
        return;
      }
      startedCapture = true;
      if (!await startAutoSession() && entry.channel.readyState === "open") {
        entry.channel.send(JSON.stringify({ type: "error", message: "Hasil tidak dapat dirender di photobooth." }));
      }
    } catch (error) {
      if (startedCapture) {
        state.isCapturingSequence = false;
        countdownOverlay.classList.add("hidden");
      }
      console.error("Gagal memotret dari operator:", error);
      if (entry.channel.readyState === "open") {
        entry.channel.send(JSON.stringify({ type: "error", message: "Pemotretan gagal. Periksa kamera photobooth." }));
      }
    } finally {
      remoteStarting = false;
      sendStatus();
    }
  }

  async function handleSignal(message) {
    if (!signal || !message.id) return;
    if (message.type === "join") {
      if (peers.has(message.id)) return;
      const activeSignal = signal;
      const peer = new RTCPeerConnection({ iceServers: OPERATOR_ICE_SERVERS });
      const channel = peer.createDataChannel("raystudio");
      const entry = { peer, channel, sending: false, pending: null };
      peers.set(message.id, entry);
      channel.onopen = () => { sendStatus(); sendLatest(entry); };
      channel.onmessage = (event) => {
        try { handleCommand(entry, JSON.parse(event.data)); }
        catch (error) { console.error("Perintah operator tidak valid:", error); }
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "closed") {
          peers.delete(message.id);
          sendStatus();
          return;
        }
        if (peer.connectionState === "failed") {
          peer.close();
          peers.delete(message.id);
          statusError = "Koneksi operator gagal. Periksa jaringan atau firewall perangkat.";
          status.textContent = statusError;
        }
      };
      try {
        const offer = await operatorCreateDescription(peer, "offer");
        if (signal !== activeSignal) {
          peer.close();
          return;
        }
        await activeSignal.send({ type: "offer", id: message.id, description: offer });
      } catch (error) {
        peer.close();
        peers.delete(message.id);
        if (signal === activeSignal) {
          statusError = `Gagal menghubungkan operator: ${error.message}`;
          status.textContent = statusError;
        }
      }
    } else if (message.type === "answer" && peers.has(message.id)) {
      const entry = peers.get(message.id);
      if (entry.peer.signalingState === "have-local-offer") {
        await entry.peer.setRemoteDescription(message.description);
      }
    }
  }

  function stopOperator() {
    clearInterval(statusTimer);
    signal?.close();
    signal = null;
    for (const entry of peers.values()) entry.peer.close();
    peers.clear();
    latestResult = null;
    statusError = "";
    link.value = "";
    start.disabled = false;
    stop.disabled = true;
    copy.disabled = true;
    status.textContent = "Koneksi operator ditutup.";
  }

  document.getElementById("btnOperatorMenu").addEventListener("click", () => modal.classList.remove("hidden"));
  document.getElementById("btnCloseOperatorMenu").addEventListener("click", () => modal.classList.add("hidden"));
  stop.addEventListener("click", stopOperator);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      status.textContent = "Tautan tersalin. Bagikan hanya kepada operator.";
    } catch (error) {
      console.error("Gagal menyalin tautan operator:", error);
      status.textContent = "Tidak dapat menyalin otomatis. Salin tautan secara manual.";
      link.select();
    }
  });
  start.addEventListener("click", async () => {
    start.disabled = true;
    status.textContent = "Menghubungkan layanan sinyal...";
    try {
      if (!window.isSecureContext || !crypto.subtle || !window.RTCPeerConnection) {
        throw new Error("Gunakan HTTPS dan browser yang mendukung WebRTC.");
      }
      const room = crypto.randomUUID();
      const rawKey = crypto.getRandomValues(new Uint8Array(32));
      const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
      signal = new OperatorSignal(room, key, handleSignal, (message) => {
        stopOperator();
        status.textContent = message;
      });
      await signal.open();
      const url = new URL("operator.html", location.href);
      url.hash = `${room}.${operatorBase64(rawKey)}`;
      link.value = url.href;
      stop.disabled = false;
      copy.disabled = false;
      sendStatus();
      statusTimer = setInterval(sendStatus, 2000);
      if (state.photos.length && state.photos.every(Boolean)) publishResult();
    } catch (error) {
      signal?.close();
      signal = null;
      start.disabled = false;
      status.textContent = error.message;
      console.error("Gagal mengaktifkan operator:", error);
    }
  });
  window.addEventListener("raystudio-result-ready", publishResult);
})();
