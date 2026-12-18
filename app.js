/**
 * app.js
 * ShadowFlow — Gemini API (会話生成 + ターン別TTS) & Web Speech API による英語シャドウイング練習アプリ
 */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    apiKey: 'shadowflow_gemini_api_key',
    textModel: 'shadowflow_text_model',
    ttsModel: 'shadowflow_tts_model',
    engine: 'shadowflow_audio_engine',
    voiceA: 'shadowflow_voice_a',
    voiceB: 'shadowflow_voice_b',
    history: 'shadowflow_dialogue_history',
  };

  const DEFAULT_TEXT_MODELS = [
    'gemini-2.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3-flash-preview',
  ];

  const DEFAULT_TTS_MODELS = [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-lite-tts',
    'gemini-3.1-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
  ];

  const GEMINI_VOICES = [
    { name: 'Kore', label: 'Kore（女性・クリア）' },
    { name: 'Zephyr', label: 'Zephyr（女性・明るい）' },
    { name: 'Aoede', label: 'Aoede（女性・軽やか）' },
    { name: 'Leda', label: 'Leda（女性・若々しい）' },
    { name: 'Sulafat', label: 'Sulafat（女性・温かみ）' },
    { name: 'Puck', label: 'Puck（男性・快活）' },
    { name: 'Charon', label: 'Charon（男性・落ち着き）' },
    { name: 'Orus', label: 'Orus（男性・しっかり）' },
    { name: 'Fenrir', label: 'Fenrir（男性・表情豊か）' },
    { name: 'Iapetus', label: 'Iapetus（男性・明瞭）' },
  ];

  const PRACTICE_STEPS = {
    1: {
      step: 1,
      title: 'まずは文章を見ながら一緒に読んでみよう',
      rate: 0.75,
      visibility: 'show',
      sub: 'STEP 1 / 3 ・ 速度 0.75x ・ 英文表示',
    },
    2: {
      step: 2,
      title: '次はゆっくり目に、文章を見ないで読んでみよう',
      rate: 0.5,
      visibility: 'blur',
      sub: 'STEP 2 / 3 ・ 速度 0.5x ・ 英文ぼかし（下のボタンで解除可）',
    },
    3: {
      step: 3,
      title: '最後は普通の速さにチャレンジ！',
      rate: 0.75,
      visibility: 'blur',
      sub: 'STEP 3 / 3 ・ 速度 0.75x ・ 英文ぼかし（下のボタンで解除可）',
    },
  };

  const state = {
    apiKey: localStorage.getItem(STORAGE_KEYS.apiKey) || '',
    textModel: localStorage.getItem(STORAGE_KEYS.textModel) || 'gemini-2.5-flash',
    ttsModel: localStorage.getItem(STORAGE_KEYS.ttsModel) || 'gemini-3.8-flash-tts',
    engine: localStorage.getItem(STORAGE_KEYS.engine) || 'gemini',
    voiceA: localStorage.getItem(STORAGE_KEYS.voiceA) || 'Kore',
    voiceB: localStorage.getItem(STORAGE_KEYS.voiceB) || 'Puck',

    sampleIndex: 0,
    dialogue: null,
    turnTimings: [],
    turnElements: [],
    turnProgressFills: [],
    turnAudioStatusEls: [],
    turnAudioCache: [], // ターンごとのデコード済み音声を保持（途中再開用）
    turnAudioVoiceSig: '',

    // Audio playback state
    audioMode: 'none', // 'gemini' | 'browser' | 'none'
    audioBlobUrl: null,
    audioDuration: 0,
    isPlaying: false,
    isLooping: false,
    loopTurnIndex: null,
    playbackRate: 0.75,
    autoScroll: true,
    showJa: false,
    visibilityMode: 'show', // 'show' | 'blur' | 'hide'

    practiceStep: 1, // 1 | 2 | 3
    practiceCompleted: false,

    lastActiveTurnIndex: -1,
    rafId: null,

    // Browser TTS state
    browserSessionId: 0,
    browserCurrentTurn: 0,
    browserCurrentTime: 0,
    browserProgressTimer: null,
  };

  // DOM References
  const el = {
    engineGeminiBtn: document.getElementById('engineGeminiBtn'),
    engineBrowserBtn: document.getElementById('engineBrowserBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    apiStatusDot: document.getElementById('apiStatusDot'),
    apiStatusLabel: document.getElementById('apiStatusLabel'),

    wordCountRange: document.getElementById('wordCountRange'),
    wordCountInput: document.getElementById('wordCountInput'),
    wordCountDisplay: document.getElementById('wordCountDisplay'),
    levelSelect: document.getElementById('levelSelect'),
    topicInput: document.getElementById('topicInput'),
    voiceASelect: document.getElementById('voiceASelect'),
    voiceBSelect: document.getElementById('voiceBSelect'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    generateBtn: document.getElementById('generateBtn'),
    generateBtnText: document.getElementById('generateBtnText'),

    statusBanner: document.getElementById('statusBanner'),
    statusSpinner: document.getElementById('statusSpinner'),
    statusTitle: document.getElementById('statusTitle'),
    statusDetail: document.getElementById('statusDetail'),

    dialogueLevelBadge: document.getElementById('dialogueLevelBadge'),
    dialogueWordBadge: document.getElementById('dialogueWordBadge'),
    audioSourceBadge: document.getElementById('audioSourceBadge'),
    dialogueTitle: document.getElementById('dialogueTitle'),
    dialogueSituation: document.getElementById('dialogueSituation'),
    dialogueList: document.getElementById('dialogueList'),

    regenAudioBtn: document.getElementById('regenAudioBtn'),
    toggleJaBtn: document.getElementById('toggleJaBtn'),
    toggleAutoScrollBtn: document.getElementById('toggleAutoScrollBtn'),
    historyBtn: document.getElementById('historyBtn'),

    audioElement: document.getElementById('audioElement'),
    currentTimeLabel: document.getElementById('currentTimeLabel'),
    durationLabel: document.getElementById('durationLabel'),
    seekBar: document.getElementById('seekBar'),
    restartBtn: document.getElementById('restartBtn'),
    back5Btn: document.getElementById('back5Btn'),
    playPauseBtn: document.getElementById('playPauseBtn'),
    playIcon: document.getElementById('playIcon'),
    pauseIcon: document.getElementById('pauseIcon'),
    practiceGuideTitle: document.getElementById('practiceGuideTitle'),
    practiceGuideSub: document.getElementById('practiceGuideSub'),
    fwd5Btn: document.getElementById('fwd5Btn'),
    loopBtn: document.getElementById('loopBtn'),
    speedSelect: document.getElementById('speedSelect'),
    toggleBlurBtn: document.getElementById('toggleBlurBtn'),
    toggleBlurBtnLabel: document.getElementById('toggleBlurBtnLabel'),
    downloadWavBtn: document.getElementById('downloadWavBtn'),

    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    cancelSettingsBtn: document.getElementById('cancelSettingsBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    clearApiKeyBtn: document.getElementById('clearApiKeyBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    toggleKeyVisBtn: document.getElementById('toggleKeyVisBtn'),
    textModelInput: document.getElementById('textModelInput'),
    ttsModelInput: document.getElementById('ttsModelInput'),
    textModelList: document.getElementById('textModelList'),
    ttsModelList: document.getElementById('ttsModelList'),
    fetchModelsBtn: document.getElementById('fetchModelsBtn'),
    modelsFetchStatus: document.getElementById('modelsFetchStatus'),

    historyModal: document.getElementById('historyModal'),
    closeHistoryBtn: document.getElementById('closeHistoryBtn'),
    historyList: document.getElementById('historyList'),
  };

  /* --------------------------------------------------------------------------
   * Initialization
   * -------------------------------------------------------------------------- */
  function init() {
    populateVoiceSelects();
    syncEngineUI();
    updateApiStatusUI();
    bindEvents();

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    const history = loadHistory();
    if (history.length > 0) {
      loadDialogue(history[0], { autoPrepareBrowser: true });
    } else if (window.SAMPLE_DIALOGUES && window.SAMPLE_DIALOGUES.length > 0) {
      loadDialogue(window.SAMPLE_DIALOGUES[0], { autoPrepareBrowser: true });
    }
  }

  function populateVoiceSelects() {
    const buildOptions = (selectedName) =>
      GEMINI_VOICES.map(
        (v) =>
          `<option value="${v.name}" ${v.name === selectedName ? 'selected' : ''}>${v.label}</option>`
      ).join('');

    el.voiceASelect.innerHTML = buildOptions(state.voiceA);
    el.voiceBSelect.innerHTML = buildOptions(state.voiceB);
  }

  function syncEngineUI() {
    el.engineGeminiBtn.classList.toggle('active', state.engine === 'gemini');
    el.engineBrowserBtn.classList.toggle('active', state.engine === 'browser');
  }

  function updateApiStatusUI() {
    const hasKey = Boolean(state.apiKey.trim());
    el.apiStatusDot.classList.toggle('connected', hasKey);
    el.apiStatusLabel.textContent = hasKey ? 'API設定済み' : 'APIキー設定';
  }

  /* --------------------------------------------------------------------------
   * Event Binding
   * -------------------------------------------------------------------------- */
  function bindEvents() {
    // 語数スライダーと数値入力の双方向同期
    el.wordCountRange.addEventListener('input', () => {
      const val = el.wordCountRange.value;
      el.wordCountInput.value = val;
      el.wordCountDisplay.textContent = val;
    });

    el.wordCountInput.addEventListener('input', () => {
      const num = Math.max(60, Math.min(800, parseInt(el.wordCountInput.value || '150', 10)));
      el.wordCountDisplay.textContent = num;
      if (num >= 100 && num <= 600) {
        el.wordCountRange.value = num;
      }
    });

    // トピックチップ
    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        el.topicInput.value = chip.dataset.topic || '';
        el.topicInput.focus();
      });
    });

    // 話者の声変更
    el.voiceASelect.addEventListener('change', () => {
      state.voiceA = el.voiceASelect.value;
      localStorage.setItem(STORAGE_KEYS.voiceA, state.voiceA);
    });
    el.voiceBSelect.addEventListener('change', () => {
      state.voiceB = el.voiceBSelect.value;
      localStorage.setItem(STORAGE_KEYS.voiceB, state.voiceB);
    });

    // 音声エンジン切替
    [el.engineGeminiBtn, el.engineBrowserBtn].forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextEngine = btn.dataset.engine;
        if (nextEngine === state.engine) return;
        stopPlayback();
        state.engine = nextEngine;
        localStorage.setItem(STORAGE_KEYS.engine, state.engine);
        syncEngineUI();

        if (state.engine === 'browser' && state.dialogue) {
          prepareBrowserSpeechMode();
        } else if (state.engine === 'gemini' && state.audioBlobUrl) {
          state.audioMode = 'gemini';
          updateAudioSourceBadge();
        }
      });
    });

    // サンプル切替
    el.loadSampleBtn.addEventListener('click', () => {
      if (!window.SAMPLE_DIALOGUES || window.SAMPLE_DIALOGUES.length === 0) return;
      state.sampleIndex = (state.sampleIndex + 1) % window.SAMPLE_DIALOGUES.length;
      loadDialogue(window.SAMPLE_DIALOGUES[state.sampleIndex], { autoPrepareBrowser: true });
      showStatus(
        'success',
        'サンプル会話を読み込みました',
        '再生ボタンでブラウザ音声を試すか、「音声生成」でGemini AI音声を作れます。',
        4500
      );
    });

    // メインボタン：会話生成 → ターン別音声生成
    el.generateBtn.addEventListener('click', handleGenerateAll);

    // 現在の会話テキストから音声だけ生成/再生成
    el.regenAudioBtn.addEventListener('click', async () => {
      if (!state.dialogue) return;
      if (state.engine === 'browser') {
        prepareBrowserSpeechMode();
        showStatus('success', 'ブラウザ音声を準備しました', '再生ボタンを押してシャドウイングを始められます。', 3000);
        return;
      }
      if (!ensureApiKey()) return;
      await generateGeminiAudioForCurrentDialogue();
    });

    // 英文表示モード切替
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setVisibilityMode(btn.dataset.visibility);
      });
    });

    // 文面ぼかし解除 / ぼかすボタン
    el.toggleBlurBtn.addEventListener('click', () => {
      if (state.visibilityMode === 'show') {
        setVisibilityMode('blur');
      } else {
        setVisibilityMode('show');
      }
    });

    // 練習ステップピルの手動切替
    document.querySelectorAll('.step-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const targetStep = parseInt(pill.dataset.step || '1', 10);
        stopPlayback();
        setPracticeStep(targetStep, { resetPosition: true });
      });
    });

    // 日本語訳トグル
    el.toggleJaBtn.addEventListener('click', () => {
      state.showJa = !state.showJa;
      el.toggleJaBtn.textContent = `日本語訳: ${state.showJa ? 'ON' : 'OFF'}`;
      el.toggleJaBtn.classList.toggle('active-toggle', state.showJa);
      document.querySelectorAll('.turn-ja').forEach((node) => {
        node.classList.toggle('hidden', !state.showJa);
      });
    });

    // 自動追従スクロールトグル
    el.toggleAutoScrollBtn.addEventListener('click', () => {
      state.autoScroll = !state.autoScroll;
      el.toggleAutoScrollBtn.textContent = `自動追従: ${state.autoScroll ? 'ON' : 'OFF'}`;
      el.toggleAutoScrollBtn.classList.toggle('active-toggle', state.autoScroll);
    });

    // 再生コントロール
    el.playPauseBtn.addEventListener('click', togglePlayPause);
    el.restartBtn.addEventListener('click', () => seekAndMaybePlay(0, true));
    el.back5Btn.addEventListener('click', () => skipSeconds(-5));
    el.fwd5Btn.addEventListener('click', () => skipSeconds(5));

    el.loopBtn.addEventListener('click', () => {
      state.isLooping = !state.isLooping;
      el.loopBtn.classList.toggle('active', state.isLooping);
    });

    el.speedSelect.addEventListener('change', () => {
      setPlaybackRate(parseFloat(el.speedSelect.value));
      renderPracticeGuideUI();
      if (state.audioMode === 'browser' && state.isPlaying) {
        startBrowserPlaybackFromTurn(Math.max(0, state.browserCurrentTurn));
      }
    });

    el.seekBar.addEventListener('input', () => {
      const target = parseFloat(el.seekBar.value);
      el.currentTimeLabel.textContent = formatTime(target);
      if (state.audioMode === 'gemini') {
        el.audioElement.currentTime = target;
        updateTurnHighlightForTime(target);
      } else if (state.audioMode === 'browser') {
        const tIdx = findTurnIndexAtTime(target);
        applyActiveTurn(tIdx, 0);
        if (state.isPlaying) {
          startBrowserPlaybackFromTurn(Math.max(0, tIdx));
        } else {
          state.browserCurrentTurn = Math.max(0, tIdx);
          state.browserCurrentTime = target;
        }
      }
    });

    el.downloadWavBtn.addEventListener('click', () => {
      if (!state.audioBlobUrl) return;
      const a = document.createElement('a');
      a.href = state.audioBlobUrl;
      const safeTitle = (state.dialogue?.title || 'shadowing')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      a.download = `${safeTitle || 'shadowing'}.wav`;
      a.click();
    });

    // HTML5 Audio イベント
    el.audioElement.addEventListener('play', () => {
      state.isPlaying = true;
      updatePlayPauseIcon();
      startHighlightLoop();
    });

    el.audioElement.addEventListener('pause', () => {
      state.isPlaying = false;
      updatePlayPauseIcon();
      stopHighlightLoop();
    });

    el.audioElement.addEventListener('ended', () => {
      if (state.loopTurnIndex !== null && state.turnTimings[state.loopTurnIndex]) {
        el.audioElement.currentTime = state.turnTimings[state.loopTurnIndex].start;
        el.audioElement.play().catch(() => {});
        return;
      }
      if (state.isLooping) {
        el.audioElement.currentTime = 0;
        el.audioElement.play().catch(() => {});
      } else {
        state.isPlaying = false;
        updatePlayPauseIcon();
        stopHighlightLoop();
        handlePracticePlaybackEnded();
      }
    });

    // 設定モーダル
    el.openSettingsBtn.addEventListener('click', openSettingsModal);
    el.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    el.cancelSettingsBtn.addEventListener('click', closeSettingsModal);
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettingsModal();
    });

    el.toggleKeyVisBtn.addEventListener('click', () => {
      const isPwd = el.apiKeyInput.type === 'password';
      el.apiKeyInput.type = isPwd ? 'text' : 'password';
      el.toggleKeyVisBtn.textContent = isPwd ? '隠す' : '表示';
    });

    el.saveSettingsBtn.addEventListener('click', saveSettings);
    el.clearApiKeyBtn.addEventListener('click', () => {
      el.apiKeyInput.value = '';
      state.apiKey = '';
      localStorage.removeItem(STORAGE_KEYS.apiKey);
      updateApiStatusUI();
      showStatus('success', 'APIキーを削除しました', '', 2500);
    });

    el.fetchModelsBtn.addEventListener('click', fetchAvailableModels);

    // 履歴モーダル
    el.historyBtn.addEventListener('click', openHistoryModal);
    el.closeHistoryBtn.addEventListener('click', () => el.historyModal.classList.add('hidden'));
    el.historyModal.addEventListener('click', (e) => {
      if (e.target === el.historyModal) el.historyModal.classList.add('hidden');
    });

    // キーボードショートカット
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!el.settingsModal.classList.contains('hidden')) return;
      if (!el.historyModal.classList.contains('hidden')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        skipSeconds(-5);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        skipSeconds(5);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        jumpRelativeTurn(-1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        jumpRelativeTurn(1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        seekAndMaybePlay(0, true);
      }
    });
  }

  /* --------------------------------------------------------------------------
   * Status Banner Helpers
   * -------------------------------------------------------------------------- */
  let statusHideTimer = null;

  function showStatus(type, title, detail = '', autoHideMs = 0) {
    if (statusHideTimer) {
      clearTimeout(statusHideTimer);
      statusHideTimer = null;
    }

    el.statusBanner.classList.remove('hidden', 'error', 'success');
    if (type === 'error') el.statusBanner.classList.add('error');
    if (type === 'success') el.statusBanner.classList.add('success');

    el.statusSpinner.classList.toggle('hidden', type !== 'loading');
    el.statusTitle.textContent = title;
    el.statusDetail.textContent = detail;

    if (autoHideMs > 0) {
      statusHideTimer = setTimeout(() => {
        el.statusBanner.classList.add('hidden');
      }, autoHideMs);
    }
  }

  /* --------------------------------------------------------------------------
   * Settings & Models API
   * -------------------------------------------------------------------------- */
  function openSettingsModal() {
    el.apiKeyInput.value = state.apiKey;
    el.apiKeyInput.type = 'password';
    el.toggleKeyVisBtn.textContent = '表示';
    el.textModelInput.value = state.textModel;
    el.ttsModelInput.value = state.ttsModel;
    el.modelsFetchStatus.classList.add('hidden');
    el.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add('hidden');
  }

  function saveSettings() {
    state.apiKey = el.apiKeyInput.value.trim();
    state.textModel = el.textModelInput.value.trim() || 'gemini-2.5-flash';
    state.ttsModel = el.ttsModelInput.value.trim() || 'gemini-3.8-flash-tts';

    if (state.apiKey) {
      localStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey);
    } else {
      localStorage.removeItem(STORAGE_KEYS.apiKey);
    }
    localStorage.setItem(STORAGE_KEYS.textModel, state.textModel);
    localStorage.setItem(STORAGE_KEYS.ttsModel, state.ttsModel);

    updateApiStatusUI();
    closeSettingsModal();
    showStatus('success', '設定を保存しました', '', 2500);
  }

  function ensureApiKey() {
    const key = state.apiKey.trim();
    if (!key) {
      openSettingsModal();
      showStatus('error', 'Gemini APIキーが未設定です', 'Google AI Studioで取得したキーを入力してください。', 5000);
      return false;
    }
    return true;
  }

  async function fetchAvailableModels() {
    const key = el.apiKeyInput.value.trim() || state.apiKey.trim();
    if (!key) {
      el.modelsFetchStatus.textContent = '先にAPIキーを入力してください。';
      el.modelsFetchStatus.classList.remove('hidden');
      return;
    }

    el.modelsFetchStatus.textContent = '利用可能なモデル一覧を取得中...';
    el.modelsFetchStatus.classList.remove('hidden');

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(key)}`
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const models = (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => (m.name || '').replace(/^models\//, ''));

      const textModels = models.filter((id) => /gemini/i.test(id) && !/tts|image|embedding/i.test(id));
      const ttsModels = models.filter((id) => /tts/i.test(id));

      if (textModels.length > 0) {
        el.textModelList.innerHTML = textModels.map((m) => `<option value="${m}"></option>`).join('');
      }
      if (ttsModels.length > 0) {
        el.ttsModelList.innerHTML = ttsModels.map((m) => `<option value="${m}"></option>`).join('');
        if (!ttsModels.includes(el.ttsModelInput.value.trim())) {
          el.ttsModelInput.value = ttsModels[0];
        }
      }

      el.modelsFetchStatus.textContent = `取得完了: テキスト候補 ${textModels.length}件 / TTS候補 ${ttsModels.length}件（入力欄の候補から選べます）`;
    } catch (err) {
      el.modelsFetchStatus.textContent = `取得に失敗しました: ${err.message}`;
    }
  }

  /* --------------------------------------------------------------------------
   * Gemini API: Dialogue Generation + Per-Turn TTS Generation
   * -------------------------------------------------------------------------- */
  async function handleGenerateAll() {
    if (!ensureApiKey()) return;

    const targetWords = Math.max(60, Math.min(800, parseInt(el.wordCountInput.value || '150', 10)));
    const level = el.levelSelect.value;
    const topic = el.topicInput.value.trim();

    setGeneratingState(true);
    stopPlayback();

    try {
      showStatus(
        'loading',
        `① 会話スクリプトを生成中...（目標 ${targetWords}語）`,
        '2人の自然な英語のやり取りを作成しています。'
      );

      const dialogue = await generateDialogueWithGemini({ targetWords, level, topic });
      saveToHistory(dialogue);
      loadDialogue(dialogue, { autoPrepareBrowser: false });

      if (state.engine === 'gemini') {
        await generateGeminiAudioForCurrentDialogue();
      } else {
        prepareBrowserSpeechMode();
        showStatus(
          'success',
          '会話とブラウザ音声の準備が完了しました！',
          '再生ボタンを押してシャドウイングを始めましょう。',
          4000
        );
      }
    } catch (err) {
      console.error(err);
      showStatus('error', '生成中にエラーが発生しました', err.message || String(err));
    } finally {
      setGeneratingState(false);
    }
  }

  function setGeneratingState(isBusy) {
    el.generateBtn.disabled = isBusy;
    el.regenAudioBtn.disabled = isBusy;
    el.generateBtnText.textContent = isBusy ? '生成中...' : '会話を生成して音声を作る';
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function callGeminiWithFallback(modelCandidates, buildBodyFn, { retryOn429 = false, onWait429 = null } = {}) {
    const tried = [];
    const errors = [];
    const key = state.apiKey.trim();

    for (const model of modelCandidates) {
      if (!model || tried.includes(model)) continue;
      tried.push(model);

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(key)}`;

      const maxAttempts = retryOn429 ? 3 : 1;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildBodyFn(model)),
        });

        if (res.ok) {
          const json = await res.json();
          return { model, json };
        }

        const errPayload = await res.json().catch(() => ({}));
        const msg = errPayload?.error?.message || `HTTP ${res.status}`;

        // レート制限(429)時は待機してリトライ
        if (res.status === 429 && attempt < maxAttempts) {
          const waitMatch = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
          const waitSec = waitMatch ? Math.min(25, Math.ceil(parseFloat(waitMatch[1])) + 1) : attempt * 5;
          if (onWait429) onWait429(waitSec, attempt, maxAttempts - 1);
          await sleep(waitSec * 1000);
          continue;
        }

        errors.push(`[${model}] (${res.status}) ${msg}`);

        if (/api key not valid|api_key_invalid|permission denied/i.test(msg) || res.status === 401 || res.status === 403) {
          throw new Error(`[${model}] (${res.status}) ${msg}`);
        }
        break;
      }
    }

    throw new Error(
      errors.length > 0
        ? errors.join(' / ')
        : '利用可能なモデルが見つかりませんでした。設定画面でモデルを確認してください。'
    );
  }

  async function generateDialogueWithGemini({ targetWords, level, topic }) {
    const minWords = Math.round(targetWords * 0.9);
    const maxWords = Math.round(targetWords * 1.1);
    const idealTurns = Math.max(4, Math.min(10, Math.round(targetWords / 45)));
    const topicLine = topic
      ? `Topic: ${topic}`
      : 'Topic: Choose an engaging, practical everyday or workplace conversation topic.';

    const prompt = [
      'Create a natural, spoken English dialogue between two speakers named Emma and Liam for English shadowing practice.',
      topicLine,
      `CEFR Level: ${level}.`,
      `Target total English word count across all turns: approximately ${targetWords} words (strictly between ${minWords} and ${maxWords} words).`,
      `Aim for around ${idealTurns} to ${idealTurns + 2} alternating turns (so each block is comfortable for shadowing practice).`,
      'Guidelines:',
      '- Alternate between Emma and Liam.',
      '- Use natural contractions, conversational rhythm, and clear spoken English without stage directions or bracketed actions like [laughs] or (sighs).',
      '- Provide a natural Japanese translation ("ja") for each turn.',
      '- Return ONLY valid JSON matching the requested schema.',
    ].join('\n');

    const candidates = [state.textModel, ...DEFAULT_TEXT_MODELS];

    const { model, json } = await callGeminiWithFallback(candidates, () => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.85,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            situation: { type: 'STRING', description: 'Short Japanese summary of the situation' },
            turns: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  speaker: { type: 'STRING', enum: ['Emma', 'Liam'] },
                  text: { type: 'STRING', description: 'Natural English spoken line' },
                  ja: { type: 'STRING', description: 'Natural Japanese translation' },
                },
                required: ['speaker', 'text', 'ja'],
              },
            },
          },
          required: ['title', 'situation', 'turns'],
        },
      },
    }));

    if (model !== state.textModel) {
      state.textModel = model;
      localStorage.setItem(STORAGE_KEYS.textModel, model);
    }

    const rawText = json?.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text;
    if (!rawText) {
      throw new Error('会話テキストの取得に失敗しました（空のレスポンス）。');
    }

    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed.turns) || parsed.turns.length === 0) {
      throw new Error('会話ターンの形式が不正です。');
    }

    return {
      id: `dlg-${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: parsed.title || 'English Shadowing Dialogue',
      situation: parsed.situation || '',
      level,
      topic: topic || 'Auto',
      speakers: [
        { name: 'Emma', role: 'Speaker A' },
        { name: 'Liam', role: 'Speaker B' },
      ],
      turns: parsed.turns.map((t) => ({
        speaker: t.speaker === 'Liam' ? 'Liam' : 'Emma',
        text: String(t.text || '').replace(/\s+/g, ' ').trim(),
        ja: String(t.ja || '').trim(),
      })),
    };
  }

  /**
   * 話者の切り替わり（ターン）ごとに音声を生成し、正確なブロック境界付きで1本に結合する
   */
  async function generateGeminiAudioForCurrentDialogue() {
    if (!state.dialogue) return;
    setGeneratingState(true);

    const turns = state.dialogue.turns;
    const total = turns.length;
    const speakerAName = state.dialogue.speakers?.[0]?.name || turns[0]?.speaker || 'Emma';
    const voiceSig = `${state.dialogue.id}|${state.voiceA}|${state.voiceB}`;

    // 声や会話が変わっていればキャッシュをリセット（全ブロック生成済みの再押下でも作り直す）
    const isComplete =
      state.turnAudioCache.length === total && state.turnAudioCache.every(Boolean);
    if (state.turnAudioVoiceSig !== voiceSig || isComplete) {
      state.turnAudioCache = new Array(total).fill(null);
      state.turnAudioVoiceSig = voiceSig;
    }

    try {
      // 利用可能なTTSモデル候補を準備
      let candidates = [state.ttsModel, ...DEFAULT_TTS_MODELS];
      try {
        const listRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(
            state.apiKey.trim()
          )}`
        );
        if (listRes.ok) {
          const listJson = await listRes.json();
          const discoveredTts = (listJson.models || [])
            .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
            .map((m) => (m.name || '').replace(/^models\//, ''))
            .filter((id) => /tts/i.test(id));
          discoveredTts.forEach((m) => {
            if (!candidates.includes(m)) candidates.push(m);
          });
        }
      } catch {
        // 取得できなくてもデフォルト候補で続行
      }

      let activeModel = null;

      for (let i = 0; i < total; i++) {
        if (state.turnAudioCache[i]) {
          setTurnAudioBadge(i, '✓', false);
          continue;
        }

        const turn = turns[i];
        const isSpeakerA = turn.speaker === speakerAName;
        const voiceName = isSpeakerA ? state.voiceA : state.voiceB;

        setTurnAudioBadge(i, '音声生成中...', true);
        showStatus(
          'loading',
          `② 話者ごとに音声を生成中... (${i + 1} / ${total})`,
          `${turn.speaker}（${voiceName}）のセリフを合成しています。ブロック単位で完全に同期します。`
        );

        const modelList = activeModel ? [activeModel, ...candidates] : candidates;

        const { model, json } = await callGeminiWithFallback(
          modelList,
          () => ({
            contents: [{ role: 'user', parts: [{ text: turn.text }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
          {
            retryOn429: true,
            onWait429: (waitSec, attempt, maxRetry) => {
              showStatus(
                'loading',
                `② 話者ごとに音声を生成中... (${i + 1} / ${total})`,
                `レート制限のため ${waitSec}秒待機して自動リトライします（${attempt}/${maxRetry}）...`
              );
            },
          }
        );

        activeModel = model;
        if (model !== state.ttsModel) {
          state.ttsModel = model;
          localStorage.setItem(STORAGE_KEYS.ttsModel, model);
        }

        const part = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!part) {
          throw new Error(`セリフ ${i + 1} の音声データが返されませんでした。`);
        }

        const decoded = await window.AudioAligner.decodeGeminiAudio(
          part.inlineData.data,
          part.inlineData.mimeType
        );
        state.turnAudioCache[i] = decoded;
        setTurnAudioBadge(i, '✓', false);
      }

      // 全ターンをシームレスに結合（厳密なブロック境界タイムスタンプ付き）
      showStatus('loading', '③ 全ブロックの音声を結合中...', 'まもなく再生可能になります。');
      const merged = window.AudioAligner.concatTurnAudios(state.turnAudioCache, 0.35);

      if (state.audioBlobUrl) {
        URL.revokeObjectURL(state.audioBlobUrl);
      }

      state.audioBlobUrl = URL.createObjectURL(merged.blob);
      state.audioMode = 'gemini';
      state.turnTimings = merged.turnTimings;
      state.audioDuration = merged.duration;

      el.audioElement.src = state.audioBlobUrl;
      el.audioElement.playbackRate = state.playbackRate;
      el.audioElement.load();

      el.seekBar.max = merged.duration.toFixed(2);
      el.seekBar.value = 0;
      el.currentTimeLabel.textContent = formatTime(0);
      el.durationLabel.textContent = formatTime(merged.duration);
      el.downloadWavBtn.classList.remove('hidden');

      resetTurnHighlights();
      updateAudioSourceBadge();
      setPracticeStep(1, { resetPosition: true });

      showStatus(
        'success',
        '全ブロックの音声準備が完了しました！',
        `モデル: ${activeModel || state.ttsModel} / ${total}ブロック / 長さ: ${formatTime(
          merged.duration
        )} — 下の「まずは文章を見ながら一緒に読んでみよう」ボタンを押して始めましょう。`,
        5500
      );
    } catch (err) {
      console.error(err);
      const completedCount = state.turnAudioCache.filter(Boolean).length;
      const resumeHint =
        completedCount > 0
          ? `（${completedCount}/${total} ブロックまでは保存済みなので、「音声生成」をもう一度押すと続きから再開します）`
          : '（上部の「ブラウザ音声」に切り替えるとAPIなしで即再生できます）';
      showStatus('error', 'Gemini音声の生成中にエラーが発生しました', `${err.message} ${resumeHint}`);
    } finally {
      setGeneratingState(false);
    }
  }

  function setTurnAudioBadge(turnIdx, text, isGenerating) {
    const node = state.turnAudioStatusEls[turnIdx];
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('generating', Boolean(isGenerating));
  }

  /* --------------------------------------------------------------------------
   * Dialogue Rendering
   * -------------------------------------------------------------------------- */
  function loadDialogue(dialogue, { autoPrepareBrowser = false } = {}) {
    stopPlayback();

    if (state.audioBlobUrl) {
      URL.revokeObjectURL(state.audioBlobUrl);
      state.audioBlobUrl = null;
    }
    el.audioElement.removeAttribute('src');
    el.audioElement.load();
    el.downloadWavBtn.classList.add('hidden');

    state.dialogue = dialogue;
    state.loopTurnIndex = null;
    state.audioMode = 'none';
    state.turnAudioCache = [];
    state.turnAudioVoiceSig = '';

    const estimated = window.AudioAligner.estimateTurnTimings(dialogue.turns, 150);
    state.turnTimings = estimated.turnTimings;
    state.audioDuration = estimated.duration;

    const totalWords = dialogue.turns.reduce(
      (sum, t) => sum + (t.text || '').trim().split(/\s+/).filter(Boolean).length,
      0
    );

    el.dialogueTitle.textContent = dialogue.title || 'English Dialogue';
    el.dialogueSituation.textContent = dialogue.situation || '';
    el.dialogueLevelBadge.textContent = dialogue.level || 'B1-B2';
    el.dialogueWordBadge.textContent = `${totalWords} words ・ ${dialogue.turns.length} blocks`;

    el.seekBar.max = state.audioDuration.toFixed(2);
    el.seekBar.value = 0;
    el.currentTimeLabel.textContent = '0:00';
    el.durationLabel.textContent = formatTime(state.audioDuration);

    renderDialogueDOM();

    if (autoPrepareBrowser) {
      prepareBrowserSpeechMode();
    } else {
      updateAudioSourceBadge();
    }
    setPracticeStep(1, { resetPosition: true });
  }

  function renderDialogueDOM() {
    el.dialogueList.innerHTML = '';
    state.turnElements = [];
    state.turnProgressFills = [];
    state.turnAudioStatusEls = [];

    const speakerAName =
      state.dialogue.speakers?.[0]?.name || state.dialogue.turns[0]?.speaker || 'Emma';

    state.dialogue.turns.forEach((turn, turnIdx) => {
      const isSpeakerA = turn.speaker === speakerAName;
      const card = document.createElement('article');
      card.className = `turn-card ${isSpeakerA ? 'speaker-a' : 'speaker-b'}`;
      card.dataset.turnIndex = String(turnIdx);

      // ブロック全体クリックでそのセリフの頭から再生
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        playFromTurn(turnIdx);
      });

      const header = document.createElement('div');
      header.className = 'turn-header';

      const badge = document.createElement('div');
      badge.className = 'speaker-badge';
      badge.innerHTML = `
        <span class="speaker-dot ${isSpeakerA ? 'speaker-a-dot' : 'speaker-b-dot'}"></span>
        <span>${escapeHtml(turn.speaker)}</span>
        <span class="turn-playing-pill"><span class="playing-pulse"></span>再生中</span>
      `;

      const audioStatusSpan = document.createElement('span');
      audioStatusSpan.className = 'turn-audio-state';
      badge.appendChild(audioStatusSpan);

      const actions = document.createElement('div');
      actions.className = 'turn-actions';

      const repeatTurnBtn = document.createElement('button');
      repeatTurnBtn.type = 'button';
      repeatTurnBtn.className = 'turn-mini-btn';
      repeatTurnBtn.textContent = '1ブロックリピート';
      repeatTurnBtn.dataset.repeatTurn = String(turnIdx);
      repeatTurnBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleTurnLoop(turnIdx, repeatTurnBtn);
      });

      actions.append(repeatTurnBtn);
      header.append(badge, actions);

      const pText = document.createElement('p');
      pText.className = 'turn-text';
      pText.textContent = turn.text;

      card.append(header, pText);

      if (turn.ja) {
        const pJa = document.createElement('p');
        pJa.className = `turn-ja ${state.showJa ? '' : 'hidden'}`;
        pJa.textContent = turn.ja;
        card.appendChild(pJa);
      }

      // ブロック下部プログレスバー
      const progressTrack = document.createElement('div');
      progressTrack.className = 'turn-progress-track';
      const progressFill = document.createElement('div');
      progressFill.className = 'turn-progress-fill';
      progressTrack.appendChild(progressFill);
      card.appendChild(progressTrack);

      el.dialogueList.appendChild(card);
      state.turnElements[turnIdx] = card;
      state.turnProgressFills[turnIdx] = progressFill;
      state.turnAudioStatusEls[turnIdx] = audioStatusSpan;
    });
  }

  function updateAudioSourceBadge() {
    el.audioSourceBadge.classList.remove('ready', 'browser');
    if (state.audioMode === 'gemini') {
      el.audioSourceBadge.textContent = 'Gemini AI音声 準備OK';
      el.audioSourceBadge.classList.add('ready');
    } else if (state.audioMode === 'browser') {
      el.audioSourceBadge.textContent = 'ブラウザ音声 準備OK';
      el.audioSourceBadge.classList.add('browser');
    } else {
      el.audioSourceBadge.textContent = '音声未生成';
    }
  }

  /* --------------------------------------------------------------------------
   * Guided 3-Step Shadowing Progression
   * -------------------------------------------------------------------------- */
  function setVisibilityMode(mode) {
    state.visibilityMode = mode;
    document.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.visibility === mode);
    });
    el.dialogueList.classList.remove('mode-blur', 'mode-hide');
    if (mode === 'blur') el.dialogueList.classList.add('mode-blur');
    if (mode === 'hide') el.dialogueList.classList.add('mode-hide');

    if (el.toggleBlurBtn && el.toggleBlurBtnLabel) {
      const isHiddenOrBlurred = mode !== 'show';
      el.toggleBlurBtnLabel.textContent = isHiddenOrBlurred ? '文面ぼかしを解除' : '文面をぼかす';
      el.toggleBlurBtn.classList.toggle('btn-reveal-highlight', isHiddenOrBlurred);
    }
  }

  function setPlaybackRate(rate) {
    state.playbackRate = rate;
    el.audioElement.playbackRate = rate;
    const optVal = rate === 1 ? '1' : String(rate);
    if ([...el.speedSelect.options].some((o) => o.value === optVal)) {
      el.speedSelect.value = optVal;
    }
  }

  function setPracticeStep(stepNum, { resetPosition = true } = {}) {
    const cfg = PRACTICE_STEPS[stepNum] || PRACTICE_STEPS[1];
    state.practiceStep = cfg.step;
    state.practiceCompleted = false;

    setPlaybackRate(cfg.rate);
    setVisibilityMode(cfg.visibility);

    if (resetPosition) {
      if (state.audioMode === 'gemini') {
        el.audioElement.currentTime = 0;
      }
      state.browserCurrentTurn = 0;
      state.browserCurrentTime = 0;
      el.seekBar.value = 0;
      el.currentTimeLabel.textContent = '0:00';
      resetTurnHighlights();
    }

    renderPracticeGuideUI();
  }

  function handlePracticePlaybackEnded() {
    if (state.practiceStep === 1) {
      setPracticeStep(2, { resetPosition: true });
      showStatus(
        'success',
        'STEP 1 完了！次はゆっくり（0.5x）で見ずに読んでみましょう',
        '再生速度を 0.5x、英文をぼかし表示に自動で切り替えました。',
        5000
      );
    } else if (state.practiceStep === 2) {
      setPracticeStep(3, { resetPosition: true });
      showStatus(
        'success',
        'STEP 2 完了！最後は 0.75x にチャレンジ！',
        '再生速度を 0.75x に戻しました。そのまま挑戦してみましょう。',
        5000
      );
    } else {
      state.practiceCompleted = true;
      markAllTurnsDone();
      renderPracticeGuideUI();
      showStatus(
        'success',
        '3ステップ完了！お疲れさまでした',
        '文面を確認したいときは「文面ぼかしを解除」ボタンを押してください。',
        6000
      );
    }
  }

  function renderPracticeGuideUI() {
    const cfg = PRACTICE_STEPS[state.practiceStep] || PRACTICE_STEPS[1];

    el.playPauseBtn.classList.remove('step-2', 'step-3', 'completed');
    if (state.practiceCompleted) {
      el.playPauseBtn.classList.add('completed');
      el.practiceGuideTitle.textContent = '3ステップ完了！もう一度最初から挑戦する';
      el.practiceGuideSub.textContent = 'お疲れさまでした ・ 押すと STEP 1 から再スタートします';
    } else {
      if (cfg.step === 2) el.playPauseBtn.classList.add('step-2');
      if (cfg.step === 3) el.playPauseBtn.classList.add('step-3');
      el.practiceGuideTitle.textContent = cfg.title;
      el.practiceGuideSub.textContent = state.isPlaying
        ? `再生中（押すと一時停止） ・ 速度 ${state.playbackRate}x`
        : cfg.sub;
    }

    document.querySelectorAll('.step-pill').forEach((pill) => {
      const pStep = parseInt(pill.dataset.step || '1', 10);
      const numEl = pill.querySelector('.step-num');
      const isDone = state.practiceCompleted || pStep < state.practiceStep;
      const isActive = !state.practiceCompleted && pStep === state.practiceStep;

      pill.classList.toggle('done', isDone);
      pill.classList.toggle('active', isActive);
      if (numEl) {
        numEl.textContent = isDone ? '✓' : String(pStep);
      }
    });
  }

  /* --------------------------------------------------------------------------
   * Playback Control (Gemini Audio + Browser Speech API)
   * -------------------------------------------------------------------------- */
  function togglePlayPause() {
    if (!state.dialogue) return;

    if (state.practiceCompleted) {
      setPracticeStep(1, { resetPosition: true });
    }

    if (state.audioMode === 'none') {
      if (state.engine === 'browser') {
        prepareBrowserSpeechMode();
      } else if (state.apiKey.trim()) {
        generateGeminiAudioForCurrentDialogue().then(() => {
          if (state.audioMode === 'gemini') {
            el.audioElement.play().catch(() => {});
          }
        });
        return;
      } else {
        prepareBrowserSpeechMode();
      }
    }

    if (state.audioMode === 'gemini') {
      if (el.audioElement.paused) {
        if (el.audioElement.ended || el.audioElement.currentTime >= state.audioDuration - 0.05) {
          el.audioElement.currentTime = 0;
        }
        el.audioElement.playbackRate = state.playbackRate;
        el.audioElement.play().catch((e) => {
          showStatus('error', '再生を開始できませんでした', e.message);
        });
      } else {
        el.audioElement.pause();
      }
    } else if (state.audioMode === 'browser') {
      if (state.isPlaying) {
        stopBrowserSpeech(false);
      } else {
        const startTurn =
          state.browserCurrentTurn >= 0 && state.browserCurrentTurn < state.dialogue.turns.length
            ? state.browserCurrentTurn
            : 0;
        startBrowserPlaybackFromTurn(startTurn);
      }
    }
  }

  function stopPlayback() {
    if (!el.audioElement.paused) {
      el.audioElement.pause();
    }
    stopHighlightLoop();
    stopBrowserSpeech(true);
    state.isPlaying = false;
    updatePlayPauseIcon();
  }

  function playFromTurn(turnIdx) {
    if (!state.turnTimings[turnIdx]) return;

    // 1ブロックリピート対象外のターンをクリックした場合はリピートを解除
    if (state.loopTurnIndex !== null && state.loopTurnIndex !== turnIdx) {
      state.loopTurnIndex = null;
      document.querySelectorAll('[data-repeat-turn]').forEach((b) => b.classList.remove('active'));
    }

    if (state.audioMode === 'gemini') {
      const targetTime = state.turnTimings[turnIdx].start;
      el.audioElement.currentTime = targetTime;
      el.audioElement.playbackRate = state.playbackRate;
      updateTurnHighlightForTime(targetTime);
      el.audioElement.play().catch(() => {});
    } else {
      if (state.audioMode !== 'browser') {
        prepareBrowserSpeechMode();
      }
      startBrowserPlaybackFromTurn(turnIdx);
    }
  }

  function jumpRelativeTurn(delta) {
    if (!state.dialogue || state.dialogue.turns.length === 0) return;
    const base = state.lastActiveTurnIndex >= 0 ? state.lastActiveTurnIndex : 0;
    const next = Math.max(0, Math.min(state.dialogue.turns.length - 1, base + delta));
    playFromTurn(next);
  }

  function toggleTurnLoop(turnIdx, btnEl) {
    if (state.loopTurnIndex === turnIdx) {
      state.loopTurnIndex = null;
      btnEl.classList.remove('active');
    } else {
      document.querySelectorAll('[data-repeat-turn]').forEach((b) => b.classList.remove('active'));
      state.loopTurnIndex = turnIdx;
      btnEl.classList.add('active');
      playFromTurn(turnIdx);
    }
  }

  function seekAndMaybePlay(sec, forcePlay = false) {
    const clamped = Math.max(0, Math.min(state.audioDuration, sec));
    if (state.audioMode === 'gemini') {
      el.audioElement.currentTime = clamped;
      el.seekBar.value = clamped;
      el.currentTimeLabel.textContent = formatTime(clamped);
      updateTurnHighlightForTime(clamped);
      if (forcePlay) {
        el.audioElement.play().catch(() => {});
      }
    } else if (state.audioMode === 'browser') {
      const tIdx = clamped <= 0.05 ? 0 : Math.max(0, findTurnIndexAtTime(clamped));
      state.browserCurrentTurn = tIdx;
      state.browserCurrentTime = clamped;
      el.seekBar.value = clamped;
      el.currentTimeLabel.textContent = formatTime(clamped);
      if (forcePlay || state.isPlaying) {
        startBrowserPlaybackFromTurn(tIdx);
      } else {
        applyActiveTurn(tIdx, 0);
      }
    }
  }

  function skipSeconds(delta) {
    const current = state.audioMode === 'gemini' ? el.audioElement.currentTime : state.browserCurrentTime;
    seekAndMaybePlay(current + delta, state.isPlaying);
  }

  function updatePlayPauseIcon() {
    el.playIcon.classList.toggle('hidden', state.isPlaying);
    el.pauseIcon.classList.toggle('hidden', !state.isPlaying);
    el.playPauseBtn.setAttribute('aria-label', state.isPlaying ? '一時停止' : '再生');
    renderPracticeGuideUI();
  }

  /* --------------------------------------------------------------------------
   * Exact Block Highlight Loop (Gemini Audio)
   * -------------------------------------------------------------------------- */
  function startHighlightLoop() {
    stopHighlightLoop();
    const tick = () => {
      if (!state.isPlaying || state.audioMode !== 'gemini') return;
      const now = el.audioElement.currentTime;

      // 1ブロックリピート制御（厳密境界で折り返し）
      if (state.loopTurnIndex !== null && state.turnTimings[state.loopTurnIndex]) {
        const t = state.turnTimings[state.loopTurnIndex];
        if (now >= t.end + 0.05) {
          el.audioElement.currentTime = t.start;
        }
      }

      el.seekBar.value = now;
      el.currentTimeLabel.textContent = formatTime(now);
      updateTurnHighlightForTime(now);
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function stopHighlightLoop() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function findTurnIndexAtTime(timeSec) {
    const timings = state.turnTimings;
    if (timings.length === 0) return -1;
    for (let i = 0; i < timings.length; i++) {
      const nextStart = i < timings.length - 1 ? timings[i + 1].start : Infinity;
      if (timeSec < nextStart) {
        return i;
      }
    }
    return timings.length - 1;
  }

  function updateTurnHighlightForTime(timeSec) {
    const idx = findTurnIndexAtTime(timeSec);
    if (idx < 0 || !state.turnTimings[idx]) {
      applyActiveTurn(-1, 0);
      return;
    }
    const t = state.turnTimings[idx];
    const dur = Math.max(0.05, t.end - t.start);
    const pct = Math.max(0, Math.min(100, ((timeSec - t.start) / dur) * 100));
    applyActiveTurn(idx, pct);
  }

  function applyActiveTurn(activeIdx, progressPct = 0) {
    const changed = activeIdx !== state.lastActiveTurnIndex;

    state.turnElements.forEach((card, tIdx) => {
      const fill = state.turnProgressFills[tIdx];
      if (activeIdx < 0) {
        card.classList.remove('turn-active', 'turn-done');
        if (fill) fill.style.width = '0%';
      } else if (tIdx < activeIdx) {
        card.classList.remove('turn-active');
        card.classList.add('turn-done');
        if (fill) fill.style.width = '100%';
      } else if (tIdx === activeIdx) {
        card.classList.remove('turn-done');
        card.classList.add('turn-active');
        if (fill) fill.style.width = `${progressPct.toFixed(1)}%`;
      } else {
        card.classList.remove('turn-active', 'turn-done');
        if (fill) fill.style.width = '0%';
      }
    });

    if (changed && state.autoScroll && activeIdx >= 0 && state.turnElements[activeIdx]) {
      const rect = state.turnElements[activeIdx].getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.top < 100 || rect.bottom > vh - 150) {
        state.turnElements[activeIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    state.lastActiveTurnIndex = activeIdx;
  }

  function resetTurnHighlights() {
    applyActiveTurn(-1, 0);
  }

  function markAllTurnsDone() {
    state.turnElements.forEach((card, idx) => {
      card.classList.remove('turn-active');
      card.classList.add('turn-done');
      if (state.turnProgressFills[idx]) {
        state.turnProgressFills[idx].style.width = '100%';
      }
    });
    state.lastActiveTurnIndex = state.turnElements.length;
  }

  /* --------------------------------------------------------------------------
   * Browser Speech API Fallback Engine (Free / Instant)
   * -------------------------------------------------------------------------- */
  function prepareBrowserSpeechMode() {
    if (!state.dialogue) return;
    stopPlayback();

    const estimated = window.AudioAligner.estimateTurnTimings(state.dialogue.turns, 150);
    state.turnTimings = estimated.turnTimings;
    state.audioDuration = estimated.duration;
    state.audioMode = 'browser';
    state.browserCurrentTurn = 0;
    state.browserCurrentTime = 0;

    el.seekBar.max = state.audioDuration.toFixed(2);
    el.seekBar.value = 0;
    el.currentTimeLabel.textContent = '0:00';
    el.durationLabel.textContent = formatTime(state.audioDuration);
    el.downloadWavBtn.classList.add('hidden');

    resetTurnHighlights();
    updateAudioSourceBadge();
  }

  function pickTwoEnglishBrowserVoices() {
    const all = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    const enVoices = all.filter((v) => /^en(-|_)/i.test(v.lang));

    const preferred = enVoices.sort((a, b) => {
      const score = (v) =>
        (/natural|google|samantha|daniel|aria|guy|jenny/i.test(v.name) ? 10 : 0) +
        (/en-US/i.test(v.lang) ? 3 : 0);
      return score(b) - score(a);
    });

    const voiceA = preferred[0] || null;
    const voiceB =
      preferred.find((v) => v !== voiceA && /male|guy|daniel|uk english male|david|mark|alex/i.test(v.name)) ||
      preferred[1] ||
      voiceA;

    return [voiceA, voiceB];
  }

  function startBrowserPlaybackFromTurn(startTurnIdx) {
    if (!('speechSynthesis' in window)) {
      showStatus('error', 'このブラウザは音声読み上げに対応していません', 'Gemini音声モードをご利用ください。');
      return;
    }

    stopBrowserSpeech(false);
    const sessionId = ++state.browserSessionId;
    state.isPlaying = true;
    updatePlayPauseIcon();

    const [voiceA, voiceB] = pickTwoEnglishBrowserVoices();
    const speakerAName = state.dialogue.speakers?.[0]?.name || 'Emma';

    const speakTurn = (turnIdx) => {
      if (sessionId !== state.browserSessionId || !state.isPlaying) return;

      if (turnIdx >= state.dialogue.turns.length) {
        if (state.isLooping) {
          speakTurn(0);
        } else {
          state.isPlaying = false;
          updatePlayPauseIcon();
          handlePracticePlaybackEnded();
        }
        return;
      }

      state.browserCurrentTurn = turnIdx;
      const turn = state.dialogue.turns[turnIdx];
      const timing = state.turnTimings[turnIdx] || { start: 0, end: 5 };
      const estDur = Math.max(1, timing.end - timing.start);

      const utter = new SpeechSynthesisUtterance(turn.text);
      utter.lang = 'en-US';
      utter.rate = state.playbackRate;

      const isA = turn.speaker === speakerAName;
      if (isA && voiceA) utter.voice = voiceA;
      if (!isA && voiceB) utter.voice = voiceB;
      if (voiceA && voiceB && voiceA === voiceB) {
        utter.pitch = isA ? 1.08 : 0.88;
      }

      const startPerf = performance.now();
      applyActiveTurn(turnIdx, 0);
      updateBrowserProgressUI(timing.start);

      if (state.browserProgressTimer) clearInterval(state.browserProgressTimer);
      state.browserProgressTimer = setInterval(() => {
        if (sessionId !== state.browserSessionId || !state.isPlaying) return;
        const elapsed = ((performance.now() - startPerf) / 1000) * state.playbackRate;
        const pct = Math.min(98, (elapsed / estDur) * 100);
        applyActiveTurn(turnIdx, pct);
        updateBrowserProgressUI(Math.min(timing.end, timing.start + elapsed));
      }, 80);

      utter.onend = () => {
        if (state.browserProgressTimer) {
          clearInterval(state.browserProgressTimer);
          state.browserProgressTimer = null;
        }
        if (sessionId !== state.browserSessionId || !state.isPlaying) return;

        if (state.loopTurnIndex === turnIdx) {
          setTimeout(() => speakTurn(turnIdx), 300);
        } else {
          setTimeout(() => speakTurn(turnIdx + 1), 260);
        }
      };

      utter.onerror = () => {
        if (state.browserProgressTimer) {
          clearInterval(state.browserProgressTimer);
          state.browserProgressTimer = null;
        }
      };

      window.speechSynthesis.speak(utter);
    };

    speakTurn(startTurnIdx);
  }

  function updateBrowserProgressUI(sec) {
    state.browserCurrentTime = sec;
    el.seekBar.value = Math.min(state.audioDuration, sec);
    el.currentTimeLabel.textContent = formatTime(sec);
  }

  function stopBrowserSpeech(resetPosition = false) {
    state.browserSessionId++;
    if (state.browserProgressTimer) {
      clearInterval(state.browserProgressTimer);
      state.browserProgressTimer = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    state.isPlaying = false;
    updatePlayPauseIcon();
    if (resetPosition) {
      state.browserCurrentTurn = 0;
      state.browserCurrentTime = 0;
    }
  }

  /* --------------------------------------------------------------------------
   * History Storage (localStorage)
   * -------------------------------------------------------------------------- */
  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.history);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveToHistory(dialogue) {
    const list = loadHistory().filter((item) => item.id !== dialogue.id);
    list.unshift(dialogue);
    const trimmed = list.slice(0, 10);
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(trimmed));
    } catch {
      // quota exceeded は無視
    }
  }

  function openHistoryModal() {
    const list = loadHistory();
    el.historyList.innerHTML = '';

    if (list.length === 0) {
      el.historyList.innerHTML = '<p class="modal-note">まだ生成履歴がありません。会話を生成するとここに保存されます。</p>';
    } else {
      list.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'history-item';
        const wordCount = (item.turns || []).reduce(
          (sum, t) => sum + (t.text || '').trim().split(/\s+/).filter(Boolean).length,
          0
        );
        const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString('ja-JP') : '';
        btn.innerHTML = `
          <div class="history-item-title">${escapeHtml(item.title || 'Untitled')}</div>
          <div class="history-item-meta">${escapeHtml(item.level || '')} ・ ${wordCount} words ${dateStr ? '・ ' + dateStr : ''}</div>
        `;
        btn.addEventListener('click', () => {
          loadDialogue(item, { autoPrepareBrowser: state.engine === 'browser' });
          el.historyModal.classList.add('hidden');
          showStatus('success', '履歴から会話を読み込みました', '「音声生成」を押すとGemini AI音声を作れます。', 3500);
        });
        el.historyList.appendChild(btn);
      });
    }

    el.historyModal.classList.remove('hidden');
  }

  /* --------------------------------------------------------------------------
   * Utilities
   * -------------------------------------------------------------------------- */
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  init();
})();
