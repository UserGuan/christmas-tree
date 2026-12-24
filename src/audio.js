// Web Audio 八音盒合成器 —— 无需外部音频文件，纯代码生成圣诞旋律

const MELODIES = {
  jingle: {
    name: 'Jingle Bells',
    bpm: 138,
    notes: [
      [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
      [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
      [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
      [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
      [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
      [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
      [79, 1], [79, 1], [77, 1], [74, 1], [72, 4],
    ],
  },
  silent: {
    name: 'Silent Night',
    bpm: 92,
    notes: [
      [67, 1], [69, 0.5], [67, 0.5], [64, 2],
      [67, 1], [69, 0.5], [67, 0.5], [64, 2],
      [74, 1.5], [74, 0.5], [71, 2], [72, 2],
      [72, 1.5], [72, 0.5], [67, 2], [67, 1], [69, 0.5], [67, 0.5], [64, 2],
      [67, 1], [69, 0.5], [67, 0.5], [64, 2],
      [74, 1.5], [74, 0.5], [71, 2], [72, 2],
      [72, 1.5], [72, 0.5], [67, 2], [62, 2], [67, 2], [64, 4],
    ],
  },
};

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.song = 'jingle';
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
    this.volume = 0.42;
    // 已预排但尚未响起的音符，用于切曲目 / 暂停时精确静音
    this.pending = [];
    // 启动过程可能由「自动播放 / 手势解锁 / 前后台恢复」并发触发，用同一 Promise 收敛
    this._starting = null;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;

    // 柔和的回声空间感
    const delay = this.ctx.createDelay(1.0);
    delay.delayTime.value = 0.29;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.28;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.3;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;

    this.master.connect(this.ctx.destination);
    this.master.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(wet);
    wet.connect(this.ctx.destination);
  }

  _strike(freq, time, dur, gainScale = 1) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(0.26 * gainScale, time + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.45, dur * 1.6));
    out.connect(this.master);

    // 八音盒金属泛音：基频 + 轻微失谐 + 2/3 倍泛音
    const partials = [[1, 1.0], [2.01, 0.28], [3.98, 0.08]];
    for (const [mult, amp] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      g.gain.value = amp;
      osc.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + Math.max(0.5, dur * 1.7));
    }
    return out;
  }

  // 已 start(time) 的振荡器无法撤销，但可取消其增益自动化，让未响的音符彻底静音
  _cancelPending() {
    if (!this.ctx) { this.pending.length = 0; return; }
    for (const { out, time } of this.pending) {
      if (time <= this.ctx.currentTime) continue;
      try {
        out.gain.cancelScheduledValues(time);
        out.gain.setValueAtTime(0.0001, time);
      } catch { /* 节点可能已被回收 */ }
    }
    this.pending.length = 0;
  }

  _schedule() {
    if (!this.playing || !this.ctx) return;
    const song = MELODIES[this.song];
    const beat = 60 / song.bpm;
    const now = this.ctx.currentTime;
    // 定期清理已响过的记录，避免数组无限增长
    if (this.pending.length > 64) {
      this.pending = this.pending.filter(p => p.time > now);
    }
    // 后台标签页的 setInterval 会被节流，累积的调度时间可能落后数秒；
    // 直接跳过错过的音符，避免回到前台瞬间一次性爆发一整段旋律
    if (this.nextTime < now) {
      while (this.nextTime < now) {
        const [, beats] = song.notes[this.step % song.notes.length];
        this.nextTime += beats * beat;
        this.step++;
      }
    }
    while (this.nextTime < now + 0.35) {
      const [midi, beats] = song.notes[this.step % song.notes.length];
      const t = this.nextTime;
      this.pending.push({ out: this._strike(midiToFreq(midi), t, beats * beat, 1), time: t });
      // 每 4 拍补一个轻柔的和弦低音
      if (this.step % 8 === 0) {
        this.pending.push({ out: this._strike(midiToFreq(midi - 24), t, beat * 3, 0.32), time: t });
        this.pending.push({ out: this._strike(midiToFreq(midi - 17), t, beat * 3, 0.2), time: t });
      }
      this.nextTime += beats * beat;
      this.step++;
    }
  }

  async start() {
    this._init();
    if (!this.ctx) return false;
    // 已在播放时重复调用（如解锁与前后台切换竞态）不再重置调度时间，避免音符堆叠
    if (this.playing) return true;
    if (this._starting) return this._starting;
    this._starting = this._doStart().finally(() => { this._starting = null; });
    return this._starting;
  }

  async _doStart() {
    if (this.ctx.state === 'suspended') {
      // 无手势时部分浏览器的 resume() 会一直 pending，加超时避免挂起
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, 900)),
        ]);
      } catch { return false; }
    }
    // 浏览器自动播放策略未放行时，不启动调度器，避免音符堆积
    if (this.ctx.state !== 'running') return false;
    this.playing = true;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.25);
    clearInterval(this.timer);
    this.timer = setInterval(() => this._schedule(), 90);
    this._schedule();
    return true;
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this._cancelPending();
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
  }

  setSong(name) {
    if (!MELODIES[name]) return;
    this.song = name;
    this.step = 0;
    // 静音旧曲目已预排的音符，新曲目立即从下一拍接续，无重叠拖尾
    this._cancelPending();
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.1;
  }

  chime() {
    if (!this.ctx || !this.playing) return;
    const t = this.ctx.currentTime + 0.02;
    [84, 88, 91].forEach((m, i) => this._strike(midiToFreq(m), t + i * 0.09, 1.4, 0.75));
  }
}
