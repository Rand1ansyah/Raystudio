(() => {
  const link = document.getElementById("operatorJoinLink");
  const join = document.getElementById("btnJoinOperator");
  const disconnectButton = document.getElementById("btnDisconnectOperator");
  const capture = document.getElementById("btnOperatorCapture");
  const status = document.getElementById("operatorStatus");
  const photos = document.getElementById("operatorPhotos");
  const finalImage = document.getElementById("operatorFinal");
  const print = document.getElementById("btnOperatorPrint");
  const download = document.getElementById("btnOperatorDownload");
  let signal = null;
  let peer = null;
  let channel = null;
  let connectionTimer = null;
  let transfer = null;
  let previousState = "";
  let disconnectedTimer = null;

  function disconnect(message) {
    clearTimeout(connectionTimer);
    clearTimeout(disconnectedTimer);
    signal?.close();
    signal = null;
    peer?.close();
    peer = null;
    channel = null;
    transfer = null;
    previousState = "";
    join.disabled = false;
    disconnectButton.disabled = true;
    capture.disabled = true;
    status.textContent = message;
  }

  function receiveResult(message) {
    if (message.type === "result-start") {
      if (!Array.isArray(message.lengths) || message.lengths.length < 2 ||
          message.lengths.length > 9 || message.lengths.some((length) => !Number.isInteger(length) || length < 1) ||
          message.lengths.reduce((sum, length) => sum + length, 0) > 80 * 1024 * 1024) {
        throw new Error("Ukuran hasil foto tidak valid.");
      }
      transfer = { id: message.transfer, lengths: message.lengths, sizes: message.lengths.map(() => 0), parts: message.lengths.map(() => []) };
      status.textContent = "Menerima hasil foto...";
    } else if (message.type === "result-part" && transfer && transfer.id === message.transfer) {
      const index = message.index;
      if (!Number.isInteger(index) || index < 0 || index >= transfer.parts.length || typeof message.data !== "string" ||
          transfer.sizes[index] + message.data.length > transfer.lengths[index]) {
        throw new Error("Data hasil foto tidak valid.");
      }
      transfer.parts[index].push(message.data);
      transfer.sizes[index] += message.data.length;
    } else if (message.type === "result-end" && transfer && transfer.id === message.transfer) {
      if (!transfer.sizes.every((size, index) => size === transfer.lengths[index])) {
        throw new Error("Hasil foto tidak diterima lengkap.");
      }
      const files = transfer.parts.map((parts) => parts.join(""));
      transfer = null;
      if (files.some((file) => !/^data:image\/(?:jpeg|png);base64,/.test(file))) {
        throw new Error("Format hasil foto tidak valid.");
      }
      photos.replaceChildren(...files.slice(0, -1).map((src, index) => {
        const item = document.createElement("div");
        item.className = "operator-photo";
        const img = document.createElement("img");
        img.src = src;
        img.alt = `Foto ${index + 1}`;
        const printPhoto = document.createElement("button");
        printPhoto.type = "button";
        printPhoto.className = "btn btn-secondary";
        printPhoto.textContent = `Cetak Foto ${index + 1}`;
        printPhoto.addEventListener("click", () => {
          document.getElementById("operatorPrintImage").src = src;
          window.print();
        });
        const downloadPhoto = document.createElement("a");
        downloadPhoto.className = "btn btn-secondary operator-download";
        downloadPhoto.href = src;
        downloadPhoto.download = `Raystudio-Foto-${index + 1}.jpg`;
        downloadPhoto.textContent = "Unduh Foto";
        item.append(img, printPhoto, downloadPhoto);
        return item;
      }));
      const src = files[files.length - 1];
      finalImage.src = src;
      finalImage.hidden = false;
      document.getElementById("operatorPrintImage").src = src;
      document.getElementById("operatorEmpty").hidden = true;
      download.href = src;
      download.setAttribute("aria-disabled", "false");
      print.disabled = false;
      status.textContent = "Hasil diterima. Siap dicetak atau diunduh.";
    }
  }

  function onChannelMessage(event) {
    try {
      const message = JSON.parse(event.data);
      if (message.type === "status") {
        capture.disabled = !message.ready || message.busy;
        const nextState = `${message.ready}:${message.busy}`;
        if (!transfer && nextState !== previousState) status.textContent = message.busy ? "Sesi foto sedang berjalan..." : message.ready ? "Terhubung. Kamera siap." : "Terhubung, tetapi kamera photobooth belum siap.";
        previousState = nextState;
      } else if (message.type === "error") {
        status.textContent = message.message;
      } else {
        receiveResult(message);
      }
    } catch (error) {
      console.error("Gagal menerima data operator:", error);
      transfer = null;
      status.textContent = error.message;
    }
  }

  async function connect() {
    join.disabled = true;
    status.textContent = "Menghubungkan ke photobooth...";
    try {
      if (!window.isSecureContext || !crypto.subtle || !window.RTCPeerConnection) {
        throw new Error("Gunakan HTTPS dan browser yang mendukung WebRTC.");
      }
      const url = new URL(link.value.trim(), location.href);
      const [room, secret] = url.hash.slice(1).split(".");
      if (!/^[0-9a-f-]{36}$/i.test(room || "") || !/^[A-Za-z0-9_-]{43}$/.test(secret || "")) {
        throw new Error("Tautan operator tidak valid.");
      }
      const key = await crypto.subtle.importKey("raw", operatorBytes(secret), "AES-GCM", false, ["encrypt", "decrypt"]);
      const id = crypto.randomUUID();
      peer = new RTCPeerConnection({ iceServers: OPERATOR_ICE_SERVERS });
      peer.ondatachannel = (event) => {
        channel = event.channel;
        const currentChannel = channel;
        channel.onopen = () => {
          clearTimeout(connectionTimer);
          status.textContent = "Terhubung. Menunggu status kamera...";
        };
        channel.onmessage = onChannelMessage;
        channel.onclose = () => {
          if (channel === currentChannel) disconnect("Koneksi photobooth terputus.");
        };
      };
      peer.onconnectionstatechange = () => {
        if (!peer) return;
        if (peer.connectionState === "failed") {
          disconnect("Koneksi langsung gagal. Periksa jaringan, firewall, atau relay TURN.");
        } else if (peer.connectionState === "disconnected") {
          clearTimeout(disconnectedTimer);
          disconnectedTimer = setTimeout(() => {
            if (peer?.connectionState === "disconnected") {
              disconnect("Koneksi operator terputus. Coba jaringan lain.");
            }
          }, 10000);
        } else if (peer.connectionState === "connected") {
          clearTimeout(disconnectedTimer);
        }
      };
      signal = new OperatorSignal(room, key, async (message) => {
        if (message.id !== id || message.type !== "offer" || peer.signalingState !== "stable") return;
        await peer.setRemoteDescription(message.description);
        const answer = await operatorCreateDescription(peer, "answer");
        await signal.send({ type: "answer", id, description: answer });
      }, (message) => disconnect(message));
      await signal.open();
      disconnectButton.disabled = false;
      await signal.send({ type: "join", id });
      connectionTimer = setTimeout(() => disconnect("Tidak dapat terhubung langsung. Pastikan photobooth aktif atau coba jaringan lain."), 30000);
    } catch (error) {
      console.error("Gagal menghubungkan operator:", error);
      disconnect(error.message);
    }
  }

  join.addEventListener("click", connect);
  disconnectButton.addEventListener("click", () => disconnect("Koneksi operator ditutup."));
  capture.addEventListener("click", () => {
    if (channel?.readyState !== "open") return;
    channel.send(JSON.stringify({ type: "capture" }));
    capture.disabled = true;
    status.textContent = "Permintaan pemotretan dikirim...";
  });
  print.addEventListener("click", () => {
    document.getElementById("operatorPrintImage").src = finalImage.src;
    window.print();
  });
  download.addEventListener("click", (event) => {
    if (download.getAttribute("aria-disabled") === "true") event.preventDefault();
  });
  if (location.hash) {
    link.value = location.href;
    history.replaceState(null, "", location.pathname + location.search);
    connect();
  }
})();
