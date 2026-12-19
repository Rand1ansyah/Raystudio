const OPERATOR_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
  ...(Array.isArray(SUPABASE_CONFIG?.operatorTurnServers)
    ? SUPABASE_CONFIG.operatorTurnServers
    : [
        {
          urls: [
            "turn:openrelay.metered.ca:80",
            "turn:openrelay.metered.ca:80?transport=tcp",
            "turn:openrelay.metered.ca:443",
            "turns:openrelay.metered.ca:443?transport=tcp",
          ],
          username: "openrelayproject",
          credential: "openrelayproject",
        },
      ]),
];

function operatorBase64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function operatorBytes(value) {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

class OperatorSignal {
  constructor(room, key, onMessage, onError) {
    this.topic = `realtime:raystudio-operator-${room}`;
    this.key = key;
    this.onMessage = onMessage;
    this.onError = onError;
    this.ref = 1;
    this.closed = false;
  }

  async open() {
    const url = new URL(SUPABASE_CONFIG.url);
    url.protocol = "wss:";
    url.pathname = "/realtime/v1/websocket";
    url.searchParams.set("apikey", SUPABASE_CONFIG.key);
    url.searchParams.set("vsn", "1.0.0");
    this.socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Koneksi sinyal tidak merespons.")), 10000);
      this.socket.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("Tidak dapat terhubung ke layanan sinyal."));
      };
      this.socket.onopen = () => this.socket.send(JSON.stringify({
        topic: this.topic,
        event: "phx_join",
        payload: { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } },
        ref: "1",
        join_ref: "1",
      }));
      this.socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.event === "phx_reply" && message.ref === "1") {
          clearTimeout(timeout);
          if (message.payload.status === "ok") resolve();
          else reject(new Error("Layanan sinyal menolak koneksi operator."));
        } else if (message.event === "broadcast" && message.payload.event === "signal") {
          this.receive(message.payload.payload);
        }
      };
    }).catch((error) => {
      this.close();
      throw error;
    });
    this.socket.onerror = () => this.onError("Koneksi sinyal bermasalah.");
    this.socket.onclose = () => {
      clearInterval(this.heartbeat);
      if (!this.closed) this.onError("Koneksi sinyal terputus. Mulai ulang koneksi operator.");
    };
    this.heartbeat = setInterval(() => {
      if (this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++this.ref) }));
      }
    }, 20000);
  }

  async send(message) {
    if (this.socket.readyState !== WebSocket.OPEN) throw new Error("Koneksi sinyal terputus.");
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      this.key,
      new TextEncoder().encode(JSON.stringify(message)),
    );
    this.socket.send(JSON.stringify({
      topic: this.topic,
      event: "broadcast",
      payload: { type: "broadcast", event: "signal", payload: { iv: operatorBase64(iv), data: operatorBase64(new Uint8Array(encrypted)) } },
      ref: String(++this.ref),
      join_ref: "1",
    }));
  }

  async receive(payload) {
    try {
      const decrypted = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: operatorBytes(payload.iv) },
        this.key,
        operatorBytes(payload.data),
      );
      await this.onMessage(JSON.parse(new TextDecoder().decode(decrypted)));
    } catch (error) {
      console.warn("Sinyal operator tidak dapat diproses:", error);
    }
  }

  close() {
    this.closed = true;
    clearInterval(this.heartbeat);
    this.socket?.close();
  }
}

async function operatorCreateDescription(peer, type) {
  const description = type === "offer" ? await peer.createOffer() : await peer.createAnswer();
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== "complete") {
    await new Promise((resolve) => {
      const timeout = setTimeout(done, 8000);
      function done() {
        clearTimeout(timeout);
        peer.removeEventListener("icegatheringstatechange", changed);
        resolve();
      }
      function changed() {
        if (peer.iceGatheringState === "complete") done();
      }
      peer.addEventListener("icegatheringstatechange", changed);
    });
  }
  return peer.localDescription.toJSON();
}

async function operatorSendResult(channel, photos, finalImage) {
  const files = [...photos, finalImage];
  const transfer = crypto.randomUUID();
  channel.bufferedAmountLowThreshold = 256 * 1024;
  channel.send(JSON.stringify({ type: "result-start", transfer, lengths: files.map((file) => file.length) }));
  for (let index = 0; index < files.length; index++) {
    for (let offset = 0; offset < files[index].length; offset += 12000) {
      if (channel.readyState !== "open") throw new Error("Koneksi operator terputus saat mengirim foto.");
      while (channel.bufferedAmount > 1024 * 1024) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            channel.removeEventListener("bufferedamountlow", ready);
            reject(new Error("Pengiriman foto ke operator terlalu lama."));
          }, 15000);
          function ready() {
            clearTimeout(timeout);
            resolve();
          }
          channel.addEventListener("bufferedamountlow", ready, { once: true });
        });
      }
      channel.send(JSON.stringify({ type: "result-part", transfer, index, data: files[index].slice(offset, offset + 12000) }));
    }
  }
  channel.send(JSON.stringify({ type: "result-end", transfer }));
}
