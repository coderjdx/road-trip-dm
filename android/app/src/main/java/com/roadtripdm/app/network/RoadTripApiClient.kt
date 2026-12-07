package com.roadtripdm.app.network

import com.roadtripdm.app.model.AdventureSummary
import com.roadtripdm.app.model.CampaignSummary
import com.roadtripdm.app.model.CharacterSummary
import com.roadtripdm.app.model.CombatSummary
import com.roadtripdm.app.model.CombatantSummary
import com.roadtripdm.app.model.PendingReactionSummary
import com.roadtripdm.app.model.ServerSettings
import com.roadtripdm.app.model.TranscriptEntry
import com.roadtripdm.app.model.TurnEconomySummary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class TurnResponse(
    val campaign: CampaignSummary,
    val message: TranscriptEntry,
    val extraMessages: List<TranscriptEntry>,
    val rollSummary: String?,
    val unusedEconomyHint: String?
)

data class CombatActionResponse(
    val campaign: CampaignSummary,
    val messages: List<TranscriptEntry>,
    val rollSummary: String?
)

class RoadTripApiClient(private var baseUrl: String) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    fun setBaseUrl(url: String) {
        baseUrl = url.trim().trimEnd('/')
    }

    suspend fun checkHealth(): Boolean = withContext(Dispatchers.IO) {
        val req = Request.Builder().url("$baseUrl/api/health").get().build()
        client.newCall(req).execute().use { it.isSuccessful }
    }

    suspend fun listCharacters(): List<CharacterSummary> = withContext(Dispatchers.IO) {
        val obj = getJson("/api/characters")
        val arr = obj.optJSONArray("characters") ?: JSONArray()
        (0 until arr.length()).map { parseCharacter(arr.getJSONObject(it)) }
    }

    suspend fun listAdventures(): List<AdventureSummary> = withContext(Dispatchers.IO) {
        val obj = getJson("/api/adventures")
        val arr = obj.optJSONArray("adventures") ?: JSONArray()
        (0 until arr.length()).map { i ->
            val a = arr.getJSONObject(i)
            AdventureSummary(
                id = a.getString("id"),
                title = a.getString("title"),
                subtitle = a.optString("subtitle"),
                recommendedLevels = a.optString("recommendedLevels"),
                estimatedDriveMinutes = a.optInt("estimatedDriveMinutes", 25)
            )
        }
    }

    suspend fun listCampaigns(): List<CampaignSummary> = withContext(Dispatchers.IO) {
        val obj = getJson("/api/campaigns")
        val arr = obj.optJSONArray("campaigns") ?: JSONArray()
        (0 until arr.length()).map { parseCampaign(arr.getJSONObject(it)) }
    }

    suspend fun getSettings(): ServerSettings = withContext(Dispatchers.IO) {
        val obj = getJson("/api/settings").getJSONObject("settings")
        parseSettings(obj)
    }

    suspend fun updateSettings(patch: JSONObject): ServerSettings = withContext(Dispatchers.IO) {
        val obj = sendJson("/api/settings", "PUT", patch).getJSONObject("settings")
        parseSettings(obj)
    }

    suspend fun importDndBeyond(urlOrId: String, playerName: String): CharacterSummary =
        withContext(Dispatchers.IO) {
            val body = JSONObject().apply {
                put("urlOrId", urlOrId)
                if (playerName.isNotBlank()) put("playerName", playerName)
            }
            val obj = sendJson("/api/characters/import-dndbeyond", "POST", body)
            parseCharacter(obj.getJSONObject("character"))
        }

    suspend fun createCustomCharacter(
        name: String,
        playerName: String,
        className: String,
        level: Int,
        hp: Int,
        ac: Int
    ): CharacterSummary = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("name", name)
            put("playerName", playerName)
            put("className", className)
            put("level", level)
            put("maxHp", hp)
            put("ac", ac)
        }
        val obj = sendJson("/api/characters", "POST", body)
        parseCharacter(obj.getJSONObject("character"))
    }

    suspend fun createCampaign(
        adventureId: String?,
        title: String?,
        premise: String?,
        partyIds: List<String>
    ): CampaignSummary = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            if (!adventureId.isNullOrBlank()) put("adventureId", adventureId)
            if (!title.isNullOrBlank()) put("title", title)
            if (!premise.isNullOrBlank()) put("premise", premise)
            put("partyCharacterIds", JSONArray(partyIds))
        }
        val obj = sendJson("/api/campaigns", "POST", body)
        parseCampaign(obj.getJSONObject("campaign"))
    }

    suspend fun startCampaign(campaignId: String): Pair<CampaignSummary, List<TranscriptEntry>> =
        withContext(Dispatchers.IO) {
            val obj = sendJson("/api/campaigns/$campaignId/start", "POST", JSONObject())
            val camp = parseCampaign(obj.getJSONObject("campaign"))
            val msgs = parseMessages(obj.optJSONArray("messages") ?: JSONArray())
            camp to msgs
        }

    suspend fun resumeCampaign(campaignId: String): Triple<CampaignSummary, TranscriptEntry, List<TranscriptEntry>> =
        withContext(Dispatchers.IO) {
            val obj = sendJson("/api/campaigns/$campaignId/resume", "POST", JSONObject())
            val camp = parseCampaign(obj.getJSONObject("campaign"))
            val recap = parseMessage(obj.getJSONObject("recapMessage"))
            val msgs = parseMessages(obj.optJSONArray("messages") ?: JSONArray())
            Triple(camp, recap, msgs)
        }

    suspend fun sendTurn(
        campaignId: String,
        transcript: String,
        speakerName: String? = null,
        manualRollValue: Int? = null
    ): TurnResponse = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("transcript", transcript)
            if (!speakerName.isNullOrBlank()) put("speakerName", speakerName)
            if (manualRollValue != null) put("manualRollValue", manualRollValue)
        }
        val obj = sendJson("/api/campaigns/$campaignId/turn", "POST", body)
        val camp = parseCampaign(obj.getJSONObject("campaign"))
        val msg = parseMessage(obj.getJSONObject("message"))
        val extras = parseMessages(obj.optJSONArray("extraMessages") ?: JSONArray())
        val rollsArr = obj.optJSONArray("rolls")
        val rollSummary = summarizeRolls(rollsArr)
        val unused = obj.optJSONObject("unusedEconomy")?.optString("followUpPrompt")?.takeIf { it.isNotBlank() }
        TurnResponse(camp, msg, extras, rollSummary, unused)
    }

    suspend fun endTurn(campaignId: String): CombatActionResponse = withContext(Dispatchers.IO) {
        val obj = sendJson("/api/campaigns/$campaignId/combat/end-turn", "POST", JSONObject())
        CombatActionResponse(
            campaign = parseCampaign(obj.getJSONObject("campaign")),
            messages = parseMessages(obj.optJSONArray("messages") ?: JSONArray()),
            rollSummary = summarizeRolls(obj.optJSONArray("rolls"))
        )
    }

    suspend fun resolveReaction(
        campaignId: String,
        useReaction: Boolean,
        choice: String? = null
    ): CombatActionResponse = withContext(Dispatchers.IO) {
        val body = JSONObject().apply {
            put("useReaction", useReaction)
            if (!choice.isNullOrBlank()) put("reactionChoice", choice)
        }
        val obj = sendJson("/api/campaigns/$campaignId/combat/reaction", "POST", body)
        CombatActionResponse(
            campaign = parseCampaign(obj.getJSONObject("campaign")),
            messages = parseMessages(obj.optJSONArray("messages") ?: JSONArray()),
            rollSummary = summarizeRolls(obj.optJSONArray("rolls"))
        )
    }

    private fun getJson(path: String): JSONObject {
        val req = Request.Builder().url("$baseUrl$path").get().build()
        client.newCall(req).execute().use { res ->
            val text = res.body?.string().orEmpty()
            val obj = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            if (!res.isSuccessful) {
                throw IllegalStateException(obj.optString("error", "HTTP ${res.code}"))
            }
            return obj
        }
    }

    private fun sendJson(path: String, method: String, bodyObj: JSONObject): JSONObject {
        val body = bodyObj.toString().toRequestBody(jsonType)
        val builder = Request.Builder().url("$baseUrl$path")
        when (method) {
            "POST" -> builder.post(body)
            "PUT" -> builder.put(body)
            else -> builder.method(method, body)
        }
        client.newCall(builder.build()).execute().use { res ->
            val text = res.body?.string().orEmpty()
            val obj = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            if (!res.isSuccessful) {
                throw IllegalStateException(obj.optString("error", "HTTP ${res.code}"))
            }
            return obj
        }
    }

    private fun parseCharacter(o: JSONObject): CharacterSummary {
        val clsArr = o.optJSONArray("classes") ?: JSONArray()
        val classNames = (0 until clsArr.length()).map { i ->
            val c = clsArr.getJSONObject(i)
            "${c.optString("name")} ${c.optInt("level", 1)}"
        }.joinToString(" / ")

        val featArr = o.optJSONArray("features") ?: JSONArray()
        val baList = mutableListOf<String>()
        val rxList = mutableListOf<String>()
        for (i in 0 until featArr.length()) {
            val f = featArr.getJSONObject(i)
            when (f.optString("actionType")) {
                "bonus_action" -> baList.add(f.optString("name"))
                "reaction" -> rxList.add(f.optString("name"))
            }
        }

        return CharacterSummary(
            id = o.getString("id"),
            name = o.getString("name"),
            playerName = o.optString("playerName", "Player"),
            source = o.optString("source", "custom"),
            species = o.optString("species", "Human"),
            classLabel = classNames.ifBlank { "Adventurer" },
            level = o.optInt("level", 1),
            maxHp = o.optInt("maxHp", 10),
            currentHp = o.optInt("currentHp", 10),
            ac = o.optInt("ac", 10),
            speedFt = o.optInt("speedFt", 30),
            bonusActions = baList,
            reactions = rxList
        )
    }

    private fun parseCampaign(o: JSONObject): CampaignSummary {
        val combatObj = o.optJSONObject("combat")
        val combat = if (combatObj != null) {
            val combArr = combatObj.optJSONArray("combatants") ?: JSONArray()
            val combatants = (0 until combArr.length()).map { i ->
                val c = combArr.getJSONObject(i)
                val eco = c.optJSONObject("turnEconomy") ?: JSONObject()
                CombatantSummary(
                    id = c.getString("id"),
                    name = c.getString("name"),
                    playerName = c.optString("playerName").takeIf { it.isNotBlank() },
                    isPlayer = c.optBoolean("isPlayer", true),
                    initiative = c.optInt("initiative", 10),
                    maxHp = c.optInt("maxHp", 10),
                    currentHp = c.optInt("currentHp", 10),
                    ac = c.optInt("ac", 10),
                    bloodied = c.optBoolean("bloodied", false),
                    turnEconomy = TurnEconomySummary(
                        actionUsed = eco.optBoolean("actionUsed", false),
                        bonusActionUsed = eco.optBoolean("bonusActionUsed", false),
                        movementRemainingFt = eco.optInt("movementRemainingFt", 30),
                        movementMaxFt = eco.optInt("movementMaxFt", 30),
                        reactionAvailable = eco.optBoolean("reactionAvailable", true)
                    )
                )
            }
            val rxObj = combatObj.optJSONObject("pendingReaction")
            val rx = if (rxObj != null) {
                val rxArr = rxObj.optJSONArray("availableReactions") ?: JSONArray()
                PendingReactionSummary(
                    id = rxObj.getString("id"),
                    targetName = rxObj.getString("targetName"),
                    triggerDescription = rxObj.getString("triggerDescription"),
                    availableReactions = (0 until rxArr.length()).map { rxArr.getString(it) }
                )
            } else null

            CombatSummary(
                active = combatObj.optBoolean("active", false),
                round = combatObj.optInt("round", 0),
                turnIndex = combatObj.optInt("turnIndex", 0),
                combatants = combatants,
                pendingReaction = rx
            )
        } else CombatSummary()

        return CampaignSummary(
            id = o.getString("id"),
            title = o.getString("title"),
            location = o.optString("location", "Open Road"),
            premise = o.optString("premise", ""),
            summaryRecap = o.optString("summaryRecap", ""),
            combat = combat
        )
    }

    private fun parseMessages(arr: JSONArray): List<TranscriptEntry> {
        return (0 until arr.length()).map { parseMessage(arr.getJSONObject(it)) }
    }

    private fun parseMessage(o: JSONObject): TranscriptEntry {
        val rollSummary = summarizeRolls(o.optJSONArray("rolls"))
        return TranscriptEntry(
            id = o.getString("id"),
            role = o.optString("role", "dm"),
            speakerName = o.optString("speakerName", "Road Trip DM"),
            content = o.optString("content", ""),
            rollSummary = rollSummary
        )
    }

    private fun summarizeRolls(arr: JSONArray?): String? {
        if (arr == null || arr.length() == 0) return null
        val parts = (0 until arr.length()).map { i ->
            val r = arr.getJSONObject(i)
            "${r.optString("rollerName")}: ${r.optString("label")} = ${r.optInt("total")}"
        }
        return parts.joinToString(" • ")
    }

    private fun parseSettings(o: JSONObject): ServerSettings {
        return ServerSettings(
            provider = o.optString("provider", "demo"),
            geminiModel = o.optString("geminiModel", "gemini-2.5-flash"),
            openaiModel = o.optString("openaiModel", "gpt-4o-mini"),
            voiceMode = o.optString("voiceMode", "conversational"),
            wakeWord = o.optString("wakeWord", "hey dm"),
            manualRollOverride = o.optBoolean("manualRollOverride", false),
            ttsRate = o.optDouble("ttsRate", 1.0).toFloat(),
            hasGeminiKey = o.optBoolean("hasGeminiKey", false),
            hasOpenaiKey = o.optBoolean("hasOpenaiKey", false)
        )
    }
}
