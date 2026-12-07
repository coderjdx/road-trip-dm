package com.roadtripdm.app.voice

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.content.ContextCompat
import com.roadtripdm.app.model.CampaignSummary
import com.roadtripdm.app.model.DriveUiState
import com.roadtripdm.app.model.TranscriptEntry
import com.roadtripdm.app.model.VoiceState
import com.roadtripdm.app.network.RoadTripApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

class HandsFreeVoiceController(private val appContext: Context) : TextToSpeech.OnInitListener {
    private val prefs = appContext.getSharedPreferences("road_trip_dm_prefs", Context.MODE_PRIVATE)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val initialUrl = prefs.getString("server_url", "https://road-trip-dm.onrender.com") ?: "https://road-trip-dm.onrender.com"
    private val api = RoadTripApiClient(initialUrl)

    private val _uiState = MutableStateFlow(DriveUiState(serverUrl = initialUrl))
    val uiState: StateFlow<DriveUiState> = _uiState.asStateFlow()

    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var audioFocusRequest: AudioFocusRequest? = null
    private var tts: TextToSpeech? = TextToSpeech(appContext, this)
    private var ttsReady = false
    private var speechRecognizer: SpeechRecognizer? = null

    private var handsFreeLoopActive = false
    private var pausedByVoice = false

    init {
        refreshAll()
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.US
            ttsReady = true
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    mainHandler.post {
                        _uiState.update { it.copy(voiceState = VoiceState.SPEAKING) }
                    }
                }

                override fun onDone(utteranceId: String?) {
                    mainHandler.post {
                        abandonAudioFocus()
                        if (handsFreeLoopActive && !pausedByVoice) {
                            mainHandler.postDelayed({ startListeningInternal() }, 250L)
                        } else if (pausedByVoice) {
                            _uiState.update { it.copy(voiceState = VoiceState.PAUSED) }
                            mainHandler.postDelayed({ startListeningInternal() }, 250L)
                        } else {
                            _uiState.update { it.copy(voiceState = VoiceState.IDLE) }
                        }
                    }
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    mainHandler.post {
                        abandonAudioFocus()
                        if (handsFreeLoopActive) {
                            startListeningInternal()
                        } else {
                            _uiState.update { it.copy(voiceState = VoiceState.IDLE) }
                        }
                    }
                }
            })
        }
    }

    fun updateServerUrl(newUrl: String) {
        val cleaned = newUrl.trim().trimEnd('/')
        prefs.edit().putString("server_url", cleaned).apply()
        api.setBaseUrl(cleaned)
        _uiState.update { it.copy(serverUrl = cleaned, errorMessage = null) }
        refreshAll()
    }

    fun refreshAll() {
        scope.launch {
            try {
                val healthy = api.checkHealth()
                val chars = api.listCharacters()
                val advs = api.listAdventures()
                val camps = api.listCampaigns()
                val settings = api.getSettings()
                _uiState.update {
                    it.copy(
                        connected = healthy,
                        characters = chars,
                        adventures = advs,
                        campaigns = camps,
                        settings = settings,
                        voiceMode = settings.voiceMode,
                        wakeWord = settings.wakeWord,
                        manualRollOverride = settings.manualRollOverride,
                        errorMessage = null
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        connected = false,
                        errorMessage = "Server unreachable (${it.serverUrl}): ${e.message}"
                    )
                }
            }
        }
    }

    fun launchAdventure(adventureId: String, partyIds: List<String>, onLaunched: (() -> Unit)? = null) {
        scope.launch {
            _uiState.update { it.copy(busy = true, errorMessage = null) }
            try {
                val camp = api.createCampaign(adventureId, null, null, partyIds)
                val (startedCamp, msgs) = api.startCampaign(camp.id)
                val lastDm = msgs.lastOrNull { it.role == "dm" }?.content ?: startedCamp.premise
                _uiState.update {
                    it.copy(
                        activeCampaign = startedCamp,
                        transcript = msgs,
                        lastDmText = lastDm,
                        busy = false
                    )
                }
                refreshAll()
                startHandsFree(lastDm)
                onLaunched?.invoke()
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, errorMessage = e.message) }
            }
        }
    }

    fun createCustomCampaign(title: String, premise: String, partyIds: List<String>, onLaunched: (() -> Unit)? = null) {
        scope.launch {
            _uiState.update { it.copy(busy = true, errorMessage = null) }
            try {
                val camp = api.createCampaign(null, title, premise, partyIds)
                val (startedCamp, msgs) = api.startCampaign(camp.id)
                val lastDm = msgs.lastOrNull { it.role == "dm" }?.content ?: startedCamp.premise
                _uiState.update {
                    it.copy(
                        activeCampaign = startedCamp,
                        transcript = msgs,
                        lastDmText = lastDm,
                        busy = false
                    )
                }
                refreshAll()
                startHandsFree(lastDm)
                onLaunched?.invoke()
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, errorMessage = e.message) }
            }
        }
    }

    fun resumeCampaign(campaignId: String, onResumed: (() -> Unit)? = null) {
        scope.launch {
            _uiState.update { it.copy(busy = true, errorMessage = null) }
            try {
                val (camp, recapMsg, msgs) = api.resumeCampaign(campaignId)
                _uiState.update {
                    it.copy(
                        activeCampaign = camp,
                        transcript = msgs,
                        lastDmText = recapMsg.content,
                        busy = false
                    )
                }
                startHandsFree(recapMsg.content)
                onResumed?.invoke()
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, errorMessage = e.message) }
            }
        }
    }

    fun importDndBeyond(urlOrId: String, playerName: String, onDone: (String) -> Unit) {
        scope.launch {
            try {
                val imported = api.importDndBeyond(urlOrId, playerName)
                refreshAll()
                onDone("Imported ${imported.name} (Lv ${imported.level} ${imported.classLabel})")
            } catch (e: Exception) {
                onDone("Import error: ${e.message}")
            }
        }
    }

    fun createCharacter(
        name: String,
        playerName: String,
        className: String,
        level: Int,
        hp: Int,
        ac: Int,
        onDone: (String) -> Unit
    ) {
        scope.launch {
            try {
                val created = api.createCustomCharacter(name, playerName, className, level, hp, ac)
                refreshAll()
                onDone("Created ${created.name}")
            } catch (e: Exception) {
                onDone("Create error: ${e.message}")
            }
        }
    }

    fun saveSettings(
        provider: String,
        geminiKey: String,
        openaiKey: String,
        voiceMode: String,
        wakeWord: String,
        manualRollOverride: Boolean
    ) {
        scope.launch {
            try {
                val patch = JSONObject().apply {
                    put("provider", provider)
                    put("voiceMode", voiceMode)
                    put("wakeWord", wakeWord.ifBlank { "hey dm" })
                    put("manualRollOverride", manualRollOverride)
                    if (geminiKey.isNotBlank()) put("geminiApiKey", geminiKey.trim())
                    if (openaiKey.isNotBlank()) put("openaiApiKey", openaiKey.trim())
                }
                val updated = api.updateSettings(patch)
                _uiState.update {
                    it.copy(
                        settings = updated,
                        voiceMode = updated.voiceMode,
                        wakeWord = updated.wakeWord,
                        manualRollOverride = updated.manualRollOverride,
                        errorMessage = null
                    )
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(errorMessage = e.message) }
            }
        }
    }

    fun toggleVoiceMode() {
        val current = _uiState.value.voiceMode
        val next = if (current == "conversational") "wake_word" else "conversational"
        scope.launch {
            try {
                val patch = JSONObject().put("voiceMode", next)
                val updated = api.updateSettings(patch)
                _uiState.update { it.copy(settings = updated, voiceMode = updated.voiceMode) }
            } catch (e: Exception) {
                _uiState.update { it.copy(errorMessage = e.message) }
            }
        }
    }

    fun startHandsFree(initialTextToSpeak: String? = null) {
        if (!hasAudioPermission()) {
            _uiState.update {
                it.copy(
                    voiceState = VoiceState.ERROR,
                    errorMessage = "Microphone permission required for hands-free voice."
                )
            }
            return
        }
        handsFreeLoopActive = true
        pausedByVoice = false
        val text = initialTextToSpeak ?: _uiState.value.lastDmText
        if (text.isNotBlank()) {
            speakText(text)
        } else {
            startListeningInternal()
        }
    }

    fun stopHandsFree() {
        handsFreeLoopActive = false
        pausedByVoice = false
        mainHandler.post {
            tts?.stop()
            stopListeningInternal()
            abandonAudioFocus()
            _uiState.update { it.copy(voiceState = VoiceState.IDLE, interimSpeech = "") }
        }
    }

    fun togglePauseHandsFree() {
        if (!handsFreeLoopActive) {
            startHandsFree()
            return
        }
        pausedByVoice = !pausedByVoice
        if (pausedByVoice) {
            tts?.stop()
            _uiState.update { it.copy(voiceState = VoiceState.PAUSED) }
            startListeningInternal()
        } else {
            _uiState.update { it.copy(voiceState = VoiceState.LISTENING) }
            startListeningInternal()
        }
    }

    fun sendPlayerUtterance(text: String, speakerName: String? = null, manualRoll: Int? = null) {
        val camp = _uiState.value.activeCampaign ?: return
        if (text.isBlank()) return
        scope.launch {
            _uiState.update { it.copy(busy = true, voiceState = VoiceState.THINKING, interimSpeech = "") }
            try {
                val res = api.sendTurn(camp.id, text, speakerName, manualRoll)
                val merged = _uiState.value.transcript + res.extraMessages + res.message
                _uiState.update {
                    it.copy(
                        activeCampaign = res.campaign,
                        transcript = merged,
                        lastDmText = res.message.content,
                        lastRollSummary = res.rollSummary ?: it.lastRollSummary,
                        unusedEconomyHint = res.unusedEconomyHint,
                        busy = false,
                        errorMessage = null
                    )
                }
                speakText(res.message.content)
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        busy = false,
                        voiceState = if (handsFreeLoopActive) VoiceState.LISTENING else VoiceState.IDLE,
                        errorMessage = e.message
                    )
                }
                if (handsFreeLoopActive) startListeningInternal()
            }
        }
    }

    fun endCurrentTurn() {
        val camp = _uiState.value.activeCampaign ?: return
        scope.launch {
            _uiState.update { it.copy(busy = true, voiceState = VoiceState.THINKING) }
            try {
                val res = api.endTurn(camp.id)
                val dmLine = res.messages.filter { it.role == "dm" }.joinToString(" ") { it.content }
                _uiState.update {
                    it.copy(
                        activeCampaign = res.campaign,
                        transcript = it.transcript + res.messages,
                        lastDmText = dmLine.ifBlank { it.lastDmText },
                        lastRollSummary = res.rollSummary ?: it.lastRollSummary,
                        unusedEconomyHint = null,
                        busy = false
                    )
                }
                if (dmLine.isNotBlank()) speakText(dmLine) else if (handsFreeLoopActive) startListeningInternal()
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, errorMessage = e.message) }
            }
        }
    }

    fun resolveReaction(useReaction: Boolean, choice: String? = null) {
        val camp = _uiState.value.activeCampaign ?: return
        scope.launch {
            _uiState.update { it.copy(busy = true, voiceState = VoiceState.THINKING) }
            try {
                val res = api.resolveReaction(camp.id, useReaction, choice)
                val dmLine = res.messages.filter { it.role == "dm" }.joinToString(" ") { it.content }
                _uiState.update {
                    it.copy(
                        activeCampaign = res.campaign,
                        transcript = it.transcript + res.messages,
                        lastDmText = dmLine.ifBlank { it.lastDmText },
                        lastRollSummary = res.rollSummary ?: it.lastRollSummary,
                        busy = false
                    )
                }
                if (dmLine.isNotBlank()) speakText(dmLine)
            } catch (e: Exception) {
                _uiState.update { it.copy(busy = false, errorMessage = e.message) }
            }
        }
    }

    fun requestRecap() {
        val camp = _uiState.value.activeCampaign ?: return
        resumeCampaign(camp.id)
    }

    fun repeatLastDm() {
        val text = _uiState.value.lastDmText
        if (text.isNotBlank()) speakText(text)
    }

    private fun speakText(text: String) {
        mainHandler.post {
            stopListeningInternal()
            if (!ttsReady) {
                if (handsFreeLoopActive) startListeningInternal()
                return@post
            }
            requestAudioFocusForSpeech()
            tts?.setSpeechRate(_uiState.value.settings.ttsRate.coerceIn(0.75f, 1.4f))
            val params = Bundle().apply {
                putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC)
            }
            tts?.speak(text, TextToSpeech.QUEUE_FLUSH, params, UUID.randomUUID().toString())
        }
    }

    private fun startListeningInternal() {
        mainHandler.post {
            if (!handsFreeLoopActive || !hasAudioPermission()) return@post
            if (!SpeechRecognizer.isRecognitionAvailable(appContext)) {
                _uiState.update {
                    it.copy(
                        voiceState = VoiceState.ERROR,
                        errorMessage = "Android SpeechRecognizer service unavailable on this device."
                    )
                }
                return@post
            }
            stopListeningInternal()

            val needsWake = pausedByVoice || _uiState.value.voiceMode == "wake_word"
            _uiState.update {
                it.copy(
                    voiceState = when {
                        pausedByVoice -> VoiceState.PAUSED
                        needsWake -> VoiceState.WAKE_WAIT
                        else -> VoiceState.LISTENING
                    }
                )
            }

            val recognizer = SpeechRecognizer.createSpeechRecognizer(appContext)
            speechRecognizer = recognizer
            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val partial = matches?.firstOrNull().orEmpty()
                    if (partial.isNotBlank()) {
                        _uiState.update { it.copy(interimSpeech = partial) }
                    }
                }

                override fun onResults(results: Bundle?) {
                    val spoken = results
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        ?.trim()
                        .orEmpty()
                    handleRecognizedSpeech(spoken)
                }

                override fun onError(error: Int) {
                    if (!handsFreeLoopActive) return
                    mainHandler.postDelayed({
                        if (handsFreeLoopActive && _uiState.value.voiceState != VoiceState.SPEAKING) {
                            startListeningInternal()
                        }
                    }, 450L)
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            try {
                recognizer.startListening(intent)
            } catch (_: Exception) {
                mainHandler.postDelayed({ startListeningInternal() }, 600L)
            }
        }
    }

    private fun handleRecognizedSpeech(spoken: String) {
        if (spoken.isBlank()) {
            if (handsFreeLoopActive) startListeningInternal()
            return
        }
        val lower = spoken.lowercase(Locale.US)
        val wake = _uiState.value.wakeWord.lowercase(Locale.US).ifBlank { "hey dm" }

        if (Regex("\\b(pause dm|hold on|table talk|mute dm)\\b").containsMatchIn(lower)) {
            pausedByVoice = true
            _uiState.update { it.copy(voiceState = VoiceState.PAUSED, interimSpeech = "") }
            startListeningInternal()
            return
        }

        val wakeNeeded = pausedByVoice || _uiState.value.voiceMode == "wake_word"
        if (wakeNeeded) {
            val hasWake = lower.contains(wake) || Regex("\\b(resume dm|unpause dm)\\b").containsMatchIn(lower)
            if (!hasWake) {
                _uiState.update { it.copy(interimSpeech = "") }
                startListeningInternal()
                return
            }
            pausedByVoice = false
            val stripped = spoken
                .replace(Regex(Regex.escape(wake), RegexOption.IGNORE_CASE), "")
                .replace(Regex("\\b(resume dm|unpause dm)\\b", RegexOption.IGNORE_CASE), "")
                .trim()
            if (stripped.isBlank()) {
                speakText("I am listening.")
                return
            }
            dispatchSpokenCommand(stripped)
            return
        }

        dispatchSpokenCommand(spoken)
    }

    private fun dispatchSpokenCommand(text: String) {
        val lower = text.lowercase(Locale.US).trim()
        when {
            Regex("^(repeat|say that again)\\b").containsMatchIn(lower) -> repeatLastDm()
            Regex("^(recap|previously on)\\b").containsMatchIn(lower) -> requestRecap()
            Regex("\\b(end turn|end my turn|that'?s my turn|i'?m done|skip bonus action|pass my turn)\\b")
                .containsMatchIn(lower) -> endCurrentTurn()
            else -> sendPlayerUtterance(text)
        }
    }

    private fun stopListeningInternal() {
        try {
            speechRecognizer?.cancel()
            speechRecognizer?.destroy()
        } catch (_: Exception) {
        }
        speechRecognizer = null
    }

    private fun requestAudioFocusForSpeech() {
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANT)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(attrs)
            .setAcceptsDelayedFocusGain(false)
            .build()
        audioFocusRequest = req
        audioManager.requestAudioFocus(req)
    }

    private fun abandonAudioFocus() {
        audioFocusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
        audioFocusRequest = null
    }

    fun hasAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }
}
