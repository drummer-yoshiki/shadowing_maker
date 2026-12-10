/**
 * audio-aligner.js
 * Gemini TTS の PCM 音声デコード、前後無音トリミング、複数ターンの結合WAV生成＆厳密タイムスタンプ算出
 */

(function (global) {
  'use strict';

  /**
   * Base64文字列をUint8Arrayに変換
   */
  function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  /**
   * mimeTypeからサンプリングレートを抽出 (例: "audio/pcm;rate=24000" -> 24000)
   */
  function parseSampleRate(mimeType) {
    if (!mimeType) return 24000;
    const match = mimeType.match(/rate=(\d+)/i);
    return match ? parseInt(match[1], 10) : 24000;
  }

  /**
   * Float32Array (-1..1) を 16-bit signed little-endian PCM の Uint8Array に変換
   */
  function float32ToInt16Bytes(float32) {
    const buffer = new ArrayBuffer(float32.length * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < float32.length; i++) {
      const clamped = Math.max(-1, Math.min(1, float32[i]));
      view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }
    return new Uint8Array(buffer);
  }

  /**
   * Raw PCM (16-bit signed little-endian, mono) に44バイトのWAVヘッダを付与
   */
  function pcmToWavBlob(pcmBytes, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = pcmBytes.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    function writeStr(offset, str) {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    new Uint8Array(buffer, 44).set(pcmBytes);
    return new Blob([buffer], { type: 'audio/wav' });
  }

  /**
   * 音声前後の余分な無音を軽くトリミング（発話頭・末尾に少し余白を残す）
   */
  function trimSilence(samples, sampleRate, threshold = 0.008, padSec = 0.06) {
    const len = samples.length;
    if (len === 0) return samples;

    let start = 0;
    while (start < len && Math.abs(samples[start]) < threshold) {
      start++;
    }
    let end = len - 1;
    while (end > start && Math.abs(samples[end]) < threshold) {
      end--;
    }

    if (start >= end) {
      return samples;
    }

    const padSamples = Math.floor(sampleRate * padSec);
    const trimmedStart = Math.max(0, start - padSamples);
    const trimmedEnd = Math.min(len, end + padSamples);
    return samples.subarray(trimmedStart, trimmedEnd);
  }

  /**
   * Gemini TTS の inlineData から { float32Samples, sampleRate, duration } を取得
   */
  async function decodeGeminiAudio(base64Data, mimeType) {
    const rawBytes = base64ToUint8Array(base64Data);
    const lowerMime = (mimeType || '').toLowerCase();

    let float32Samples;
    let sampleRate;

    if (lowerMime.includes('pcm') || lowerMime.includes('l16') || !lowerMime) {
      sampleRate = parseSampleRate(mimeType);
      const sampleCount = Math.floor(rawBytes.byteLength / 2);
      float32Samples = new Float32Array(sampleCount);
      const dataView = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
      for (let i = 0; i < sampleCount; i++) {
        float32Samples[i] = dataView.getInt16(i * 2, true) / 32768;
      }
    } else {
      const tempBlob = new Blob([rawBytes], { type: mimeType });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      try {
        const arrayBuf = await tempBlob.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf);
        sampleRate = audioBuf.sampleRate;
        float32Samples = audioBuf.getChannelData(0);
      } finally {
        ctx.close().catch(() => {});
      }
    }

    const trimmed = trimSilence(float32Samples, sampleRate);
    return {
      float32Samples: trimmed,
      sampleRate,
      duration: trimmed.length / sampleRate,
    };
  }

  /**
   * 必要なら線形補間でリサンプリング
   */
  function resampleIfNeeded(samples, srcRate, dstRate) {
    if (srcRate === dstRate) return samples;
    const ratio = srcRate / dstRate;
    const outLen = Math.max(1, Math.round(samples.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[Math.min(idx, samples.length - 1)];
      const s1 = samples[Math.min(idx + 1, samples.length - 1)];
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  /**
   * 各ターンのデコード済み音声を自然な無音ギャップ付きで1本のWAVに結合し、
   * 1ミリ秒のズレもない厳密な turnTimings を返す
   * @param {Array<{ float32Samples: Float32Array, sampleRate: number }>} turnAudios
   * @param {number} gapSec ターン間の無音間隔（秒）
   * @returns {{ blob: Blob, turnTimings: Array<{turnIndex: number, start: number, end: number}>, duration: number }}
   */
  function concatTurnAudios(turnAudios, gapSec = 0.35) {
    const targetRate = turnAudios[0]?.sampleRate || 24000;
    const gapSamples = Math.floor(targetRate * gapSec);

    const normalized = turnAudios.map((item) =>
      resampleIfNeeded(item.float32Samples, item.sampleRate, targetRate)
    );

    let totalSamples = 0;
    normalized.forEach((arr, idx) => {
      totalSamples += arr.length;
      if (idx < normalized.length - 1) {
        totalSamples += gapSamples;
      }
    });

    const merged = new Float32Array(totalSamples);
    const turnTimings = [];
    let offset = 0;

    normalized.forEach((arr, idx) => {
      const startSec = offset / targetRate;
      merged.set(arr, offset);
      offset += arr.length;
      const endSec = offset / targetRate;

      turnTimings.push({
        turnIndex: idx,
        start: startSec,
        end: endSec,
      });

      if (idx < normalized.length - 1) {
        offset += gapSamples; // Float32Array は 0 初期化済みなのでそのまま無音になる
      }
    });

    const pcmBytes = float32ToInt16Bytes(merged);
    const blob = pcmToWavBlob(pcmBytes, targetRate, 1, 16);
    const duration = totalSamples / targetRate;

    return { blob, turnTimings, duration };
  }

  /**
   * ブラウザ音声（Web Speech API）や音声未生成時用の仮想ターンタイムラインを推定
   */
  function estimateTurnTimings(turns, wordsPerMinute = 150) {
    const turnTimings = [];
    let cursor = 0;

    turns.forEach((turn, idx) => {
      const wordCount = (turn.text || '').trim().split(/\s+/).filter(Boolean).length || 1;
      const dur = Math.max(1.2, (wordCount / wordsPerMinute) * 60);
      turnTimings.push({
        turnIndex: idx,
        start: cursor,
        end: cursor + dur,
      });
      cursor += dur + 0.35;
    });

    return {
      turnTimings,
      duration: Math.max(0.1, cursor - 0.35),
    };
  }

  global.AudioAligner = {
    base64ToUint8Array,
    pcmToWavBlob,
    decodeGeminiAudio,
    concatTurnAudios,
    estimateTurnTimings,
  };
})(window);
