package com.roadtripdm.app.model

enum class VoiceState {
    IDLE,
    SPEAKING,
    LISTENING,
    THINKING,
    PAUSED,
    WAKE_WAIT,
    ERROR
}

data class WeaponInfo(
    val name: String,
    val attackBonus: Int,
    val damageDice: String,
    val damageType: String,
    val mastery: String? = null
)

data class SpellInfo(
    val name: String,
    val level: Int,
    val castingTime: String,
    val concentration: Boolean,
    val summary: String
)

data class SpellSlotInfo(
    val level: String,
    val max: Int,
    val used: Int
)

data class FeatureInfo(
    val name: String,
    val actionType: String,
    val summary: String
)

data class InventoryInfo(
    val name: String,
    val quantity: Int,
    val bonusActionUsable: Boolean = false
)

data class CharacterSummary(
    val id: String,
    val name: String,
    val playerName: String,
    val source: String,
    val dndBeyondId: String? = null,
    val species: String,
    val background: String = "Adventurer",
    val classLabel: String,
    val level: Int,
    val proficiencyBonus: Int = 2,
    val initiativeBonus: Int = 0,
    val maxHp: Int,
    val currentHp: Int,
    val tempHp: Int = 0,
    val ac: Int,
    val speedFt: Int,
    val heroicInspiration: Boolean = false,
    val abilities: Map<String, Int> = emptyMap(),
    val savingThrowProficiencies: List<String> = emptyList(),
    val skillProficiencies: List<String> = emptyList(),
    val skillExpertise: List<String> = emptyList(),
    val weapons: List<WeaponInfo> = emptyList(),
    val spells: List<SpellInfo> = emptyList(),
    val spellSlots: List<SpellSlotInfo> = emptyList(),
    val features: List<FeatureInfo> = emptyList(),
    val inventory: List<InventoryInfo> = emptyList(),
    val notes: String = "",
    val bonusActions: List<String> = emptyList(),
    val reactions: List<String> = emptyList()
)

data class AdventureSummary(
    val id: String,
    val tier: String = "Tier 1",
    val recommendedLevel: Int = 1,
    val title: String,
    val subtitle: String,
    val recommendedLevels: String,
    val estimatedDriveMinutes: Int
)

data class TurnEconomySummary(
    val actionUsed: Boolean,
    val bonusActionUsed: Boolean,
    val movementRemainingFt: Int,
    val movementMaxFt: Int,
    val reactionAvailable: Boolean
)

data class CombatantSummary(
    val id: String,
    val name: String,
    val playerName: String?,
    val isPlayer: Boolean,
    val initiative: Int,
    val maxHp: Int,
    val currentHp: Int,
    val ac: Int,
    val bloodied: Boolean,
    val turnEconomy: TurnEconomySummary
)

data class PendingReactionSummary(
    val id: String,
    val targetName: String,
    val triggerDescription: String,
    val availableReactions: List<String>
)

data class CombatSummary(
    val active: Boolean = false,
    val round: Int = 0,
    val turnIndex: Int = 0,
    val combatants: List<CombatantSummary> = emptyList(),
    val pendingReaction: PendingReactionSummary? = null
) {
    val activeCombatant: CombatantSummary?
        get() = if (active && turnIndex in combatants.indices) combatants[turnIndex] else null
}

data class CampaignSummary(
    val id: String,
    val title: String,
    val location: String,
    val premise: String,
    val summaryRecap: String,
    val combat: CombatSummary = CombatSummary()
)

data class TranscriptEntry(
    val id: String,
    val role: String,
    val speakerName: String,
    val content: String,
    val rollSummary: String? = null
)

data class ServerSettings(
    val provider: String = "demo",
    val geminiModel: String = "gemini-3.5-flash-lite",
    val openaiModel: String = "gpt-4o-mini",
    val voiceMode: String = "conversational",
    val wakeWord: String = "hey dm",
    val manualRollOverride: Boolean = false,
    val ttsRate: Float = 1.0f,
    val hasGeminiKey: Boolean = false,
    val hasOpenaiKey: Boolean = false
)

data class DriveUiState(
    val serverUrl: String = "https://road-trip-dm.onrender.com",
    val connected: Boolean = false,
    val voiceState: VoiceState = VoiceState.IDLE,
    val voiceMode: String = "conversational",
    val wakeWord: String = "hey dm",
    val manualRollOverride: Boolean = false,
    val activeCampaign: CampaignSummary? = null,
    val lastDmText: String = "Select or start an adventure to begin your hands-free drive.",
    val lastRollSummary: String = "App handles all rolls automatically.",
    val unusedEconomyHint: String? = null,
    val interimSpeech: String = "",
    val transcript: List<TranscriptEntry> = emptyList(),
    val characters: List<CharacterSummary> = emptyList(),
    val campaigns: List<CampaignSummary> = emptyList(),
    val adventures: List<AdventureSummary> = emptyList(),
    val settings: ServerSettings = ServerSettings(),
    val busy: Boolean = false,
    val errorMessage: String? = null
)
