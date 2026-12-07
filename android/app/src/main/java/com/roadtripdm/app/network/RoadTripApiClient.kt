package com.roadtripdm.app.network

import com.roadtripdm.app.model.AdventureSummary
import com.roadtripdm.app.model.CampaignSummary
import com.roadtripdm.app.model.CharacterSummary
import com.roadtripdm.app.model.CombatSummary
import com.roadtripdm.app.model.CombatantSummary
import com.roadtripdm.app.model.FeatureInfo
import com.roadtripdm.app.model.InventoryInfo
import com.roadtripdm.app.model.PendingReactionSummary
import com.roadtripdm.app.model.ServerSettings
import com.roadtripdm.app.model.SpellInfo
import com.roadtripdm.app.model.SpellSlotInfo
import com.roadtripdm.app.model.TranscriptEntry
import com.roadtripdm.app.model.TurnEconomySummary
import com.roadtripdm.app.model.WeaponInfo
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
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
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
                tier = a.optString("tier", "Tier 1"),
                recommendedLevel = a.optInt("recommendedLevel", 1),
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
            val sub = c.optString("subclass").takeIf { it.isNotBlank() }?.let { " ($it)" } ?: ""
            "${c.optString("name")}$sub ${c.optInt("level", 1)}"
        }.joinToString(" / ")

        val abilitiesObj = o.optJSONObject("abilities") ?: JSONObject()
        val abilities = mapOf(
            "str" to abilitiesObj.optInt("str", 10),
            "dex" to abilitiesObj.optInt("dex", 10),
            "con" to abilitiesObj.optInt("con", 10),
            "int" to abilitiesObj.optInt("int", 10),
            "wis" to abilitiesObj.optInt("wis", 10),
            "cha" to abilitiesObj.optInt("cha", 10)
        )

        fun strList(arr: JSONArray?): List<String> {
            if (arr == null) return emptyList()
            return (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
        }

        val weaponsArr = o.optJSONArray("weapons") ?: JSONArray()
        val weapons = (0 until weaponsArr.length()).map { i ->
            val w = weaponsArr.getJSONObject(i)
            WeaponInfo(
                name = w.optString("name", "Weapon"),
                attackBonus = w.optInt("attackBonus", 0),
                damageDice = w.optString("damageDice", "1d6"),
                damageType = w.optString("damageType", ""),
                mastery = w.optString("mastery").takeIf { it.isNotBlank() }
            )
        }

        val spellsArr = o.optJSONArray("spells") ?: JSONArray()
        val spells = (0 until spellsArr.length()).map { i ->
            val s = spellsArr.getJSONObject(i)
            SpellInfo(
                name = s.optString("name"),
                level = s.optInt("level", 0),
                castingTime = s.optString("castingTime", "action"),
                concentration = s.optBoolean("concentration", false),
                summary = s.optString("summary", "")
            )
        }

        val slotsObj = o.optJSONObject("spellSlots") ?: JSONObject()
        val spellSlots = slotsObj.keys().asSequence().map { lvl ->
            val s = slotsObj.getJSONObject(lvl)
            SpellSlotInfo(level = lvl, max = s.optInt("max", 0), used = s.optInt("used", 0))
        }.toList()

        val featArr = o.optJSONArray("features") ?: JSONArray()
        val features = mutableListOf<FeatureInfo>()
        val baList = mutableListOf<String>()
        val rxList = mutableListOf<String>()
        for (i in 0 until featArr.length()) {
            val f = featArr.getJSONObject(i)
            val fName = f.optString("name")
            val actType = f.optString("actionType", "passive")
            features.add(FeatureInfo(name = fName, actionType = actType, summary = f.optString("summary", "")))
            when (actType) {
                "bonus_action" -> baList.add(fName)
                "reaction" -> rxList.add(fName)
            }
        }

        val invArr = o.optJSONArray("inventory") ?: JSONArray()
        val inventory = (0 until invArr.length()).map { i ->
            val item = invArr.getJSONObject(i)
            InventoryInfo(
                name = item.optString("name"),
                quantity = item.optInt("quantity", 1),
                bonusActionUsable = item.optBoolean("bonusActionUsable", false)
            )
        }

        return CharacterSummary(
            id = o.getString("id"),
            name = o.getString("name"),
            playerName = o.optString("playerName", "Player"),
            source = o.optString("source", "custom"),
            dndBeyondId = o.optString("dndBeyondId").takeIf { it.isNotBlank() },
            species = o.optString("species", "Human"),
            background = o.optString("background", "Adventurer"),
            classLabel = classNames.ifBlank { "Adventurer" },
            level = o.optInt("level", 1),
            proficiencyBonus = o.optInt("proficiencyBonus", 2),
            initiativeBonus = o.optInt("initiativeBonus", 0),
            maxHp = o.optInt("maxHp", 10),
            currentHp = o.optInt("currentHp", 10),
            tempHp = o.optInt("tempHp", 0),
            ac = o.optInt("ac", 10),
            speedFt = o.optInt("speedFt", 30),
            heroicInspiration = o.optBoolean("heroicInspiration", false),
            abilities = abilities,
            savingThrowProficiencies = strList(o.optJSONArray("savingThrowProficiencies")),
            skillProficiencies = strList(o.optJSONArray("skillProficiencies")),
            skillExpertise = strList(o.optJSONArray("skillExpertise")),
            weapons = weapons,
            spells = spells,
            spellSlots = spellSlots,
            features = features,
            inventory = inventory,
            notes = o.optString("notes", ""),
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
            geminiModel = o.optString("geminiModel", "gemini-3.5-flash-lite"),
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
