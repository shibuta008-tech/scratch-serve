// ターンテーブル再生プロセッサ（AudioWorklet）。
// 内容は turntable-player.html 内の WORKLET_CODE と同一に保つこと（blobフォールバック用）。
// 再生ヘッドを浮動小数で進め、線形補間でサンプルを読む。負の速度=逆再生、0=停止。
class TurntableProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.channels = null; // Float32Array[]
    this.length = 0;
    this.head = 0;        // 再生ヘッド位置（サンプル、浮動小数）
    this.speed = 0;       // 現在速度（クリック防止のため目標へ緩やかに追従）
    this.target = 0;      // 目標速度
    this.blocks = 0;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'buffer') {
        this.channels = d.channels; this.length = d.length;
        this.head = 0; this.speed = 0; this.target = 0;
      } else if (d.type === 'rate') {
        this.target = d.value;
      } else if (d.type === 'seek') {
        this.head = Math.max(0, Math.min(0.999999, d.value)) * this.length;
      }
    };
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!this.channels || this.length < 2) return true;
    const n = out[0].length;
    const len = this.length;
    const nch = this.channels.length;
    for (let i = 0; i < n; i++) {
      this.speed += (this.target - this.speed) * 0.002; // 約10msの時定数
      const i0 = Math.floor(this.head);
      const frac = this.head - i0;
      const i1 = (i0 + 1) % len;
      for (let c = 0; c < out.length; c++) {
        const src = this.channels[c < nch ? c : nch - 1];
        out[c][i] = src[i0] + (src[i1] - src[i0]) * frac;
      }
      this.head += this.speed;
      if (this.head >= len) this.head -= len;
      else if (this.head < 0) this.head += len;
    }
    if (++this.blocks % 8 === 0) {
      this.port.postMessage({ type: 'pos', value: this.head / len });
    }
    return true;
  }
}
registerProcessor('turntable', TurntableProcessor);
