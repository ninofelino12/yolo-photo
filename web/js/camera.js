const Camera = {
  stream: null,
  facingMode: "environment",
  video: null,
  canvas: null,

  init(videoEl) {
    this.video = videoEl;
    this.canvas = document.createElement("canvas");
  },

  async start() {
    this.stop();
    let constraints = { video: { facingMode: { ideal: this.facingMode } }, audio: false };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      // fallback without facingMode
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (e) {
        throw e;
      }
    }
    this.video.srcObject = this.stream;
    await this.video.play();
  },

  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  },

  async switchCamera() {
    this.facingMode = this.facingMode === "environment" ? "user" : "environment";
    await this.start();
  },

  async capture() {
    if (!this.stream) throw new Error("camera not started");
    const video = this.video;
    const canvas = this.canvas;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, "image/jpeg", 0.92);
    });
  },
};
