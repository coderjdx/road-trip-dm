package com.roadtripdm.app

import android.Manifest
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.roadtripdm.app.model.DriveUiState
import com.roadtripdm.app.model.VoiceState
import com.roadtripdm.app.ui.theme.ArcaneViolet
import com.roadtripdm.app.ui.theme.CrimsonRx
import com.roadtripdm.app.ui.theme.EmeraldMic
import com.roadtripdm.app.ui.theme.LanternGold
import com.roadtripdm.app.ui.theme.Obsidian
import com.roadtripdm.app.ui.theme.RoadTripTheme
import com.roadtripdm.app.ui.theme.SlateCard
import com.roadtripdm.app.voice.HandsFreeVoiceController

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val controller = (application as RoadTripApplication).voiceController
        setContent {
            RoadTripTheme {
                RoadTripPhoneApp(controller)
            }
        }
    }
}

@Composable
private fun RoadTripPhoneApp(controller: HandsFreeVoiceController) {
    val state by controller.uiState.collectAsState()
    var currentTab by remember { mutableStateOf(0) }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            controller.startHandsFree()
        }
    }

    Scaffold(
        containerColor = Obsidian,
        bottomBar = {
            NavigationBar(containerColor = SlateCard) {
                NavigationBarItem(
                    selected = currentTab == 0,
                    onClick = { currentTab = 0 },
                    icon = { Icon(Icons.Default.DirectionsCar, contentDescription = "Drive") },
                    label = { Text("Drive") }
                )
                NavigationBarItem(
                    selected = currentTab == 1,
                    onClick = { currentTab = 1 },
                    icon = { Icon(Icons.Default.Explore, contentDescription = "Adventures") },
                    label = { Text("Adventures") }
                )
                NavigationBarItem(
                    selected = currentTab == 2,
                    onClick = { currentTab = 2 },
                    icon = { Icon(Icons.Default.Group, contentDescription = "Party") },
                    label = { Text("Party") }
                )
                NavigationBarItem(
                    selected = currentTab == 3,
                    onClick = { currentTab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = "Settings") },
                    label = { Text("Settings") }
                )
            }
        }
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when (currentTab) {
                0 -> DriveTab(
                    state = state,
                    onStartOrStopVoice = {
                        if (state.voiceState == VoiceState.IDLE || state.voiceState == VoiceState.ERROR) {
                            if (controller.hasAudioPermission()) {
                                controller.startHandsFree()
                            } else {
                                micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                        } else {
                            controller.stopHandsFree()
                        }
                    },
                    onTogglePause = { controller.togglePauseHandsFree() },
                    onEndTurn = { controller.endCurrentTurn() },
                    onRecap = { controller.requestRecap() },
                    onRepeat = { controller.repeatLastDm() },
                    onResolveReaction = { useRx, choice -> controller.resolveReaction(useRx, choice) },
                    onSendText = { txt, roll -> controller.sendPlayerUtterance(txt, null, roll) },
                    onChooseAdventure = { currentTab = 1 }
                )
                1 -> CampaignsTab(
                    state = state,
                    onLaunchAdventure = { advId, partyIds ->
                        controller.launchAdventure(advId, partyIds) { currentTab = 0 }
                    },
                    onCreateCustom = { title, premise, partyIds ->
                        controller.createCustomCampaign(title, premise, partyIds) { currentTab = 0 }
                    },
                    onResumeCampaign = { campId ->
                        controller.resumeCampaign(campId) { currentTab = 0 }
                    }
                )
                2 -> PartyTab(
                    state = state,
                    onImportDdb = { url, player, cb -> controller.importDndBeyond(url, player, cb) },
                    onCreateChar = { name, player, cls, lvl, hp, ac, cb ->
                        controller.createCharacter(name, player, cls, lvl, hp, ac, cb)
                    }
                )
                3 -> SettingsTab(
                    state = state,
                    onUpdateUrl = { controller.updateServerUrl(it) },
                    onTestConnection = { controller.refreshAll() },
                    onSaveSettings = { provider, gemKey, oaiKey, mode, wake, manual ->
                        controller.saveSettings(provider, gemKey, oaiKey, mode, wake, manual)
                    }
                )
            }
        }
    }
}

@Composable
private fun DriveTab(
    state: DriveUiState,
    onStartOrStopVoice: () -> Unit,
    onTogglePause: () -> Unit,
    onEndTurn: () -> Unit,
    onRecap: () -> Unit,
    onRepeat: () -> Unit,
    onResolveReaction: (Boolean, String?) -> Unit,
    onSendText: (String, Int?) -> Unit,
    onChooseAdventure: () -> Unit
) {
    var typedInput by remember { mutableStateOf("") }
    var manualRollText by remember { mutableStateOf("") }

    val camp = state.activeCampaign
    if (camp == null) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Road Trip DM", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = LanternGold)
            Spacer(Modifier.height(8.dp))
            Text(
                if (state.connected) "Connected to server. Choose an adventure to start hands-free DM mode."
                else "Not connected yet (${state.serverUrl}). Open Settings to point to your server or Render URL.",
                color = Color(0xFF94A3B8)
            )
            Spacer(Modifier.height(20.dp))
            Button(onClick = onChooseAdventure) {
                Text("Browse Adventures", fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(camp.title, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    Text(
                        "${camp.location} • ${if (camp.combat.active) "Combat Round ${camp.combat.round}" else "Exploration"}",
                        color = LanternGold,
                        fontSize = 13.sp
                    )
                    if (!state.errorMessage.isNullOrBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text(state.errorMessage, color = CrimsonRx, fontSize = 12.sp)
                    }
                }
            }
        }

        // Reaction Alert
        val rx = camp.combat.pendingReaction
        if (rx != null) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF450A0A)),
                    border = BorderStroke(2.dp, CrimsonRx)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("REACTION TRIGGERED — ${rx.targetName}", fontWeight = FontWeight.Bold, color = Color(0xFFFCA5A5))
                        Spacer(Modifier.height(4.dp))
                        Text(rx.triggerDescription, color = Color.White)
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onResolveReaction(true, rx.availableReactions.firstOrNull()) },
                                colors = ButtonDefaults.buttonColors(containerColor = CrimsonRx, contentColor = Color.White)
                            ) {
                                Text("Use ${rx.availableReactions.firstOrNull() ?: "Reaction"}")
                            }
                            OutlinedButton(onClick = { onResolveReaction(false, null) }) {
                                Text("Decline")
                            }
                        }
                    }
                }
            }
        }

        // Voice Orb & Controls
        item {
            val orbColor = when (state.voiceState) {
                VoiceState.LISTENING -> EmeraldMic
                VoiceState.SPEAKING -> LanternGold
                VoiceState.THINKING -> ArcaneViolet
                VoiceState.ERROR -> CrimsonRx
                else -> Color(0xFF64748B)
            }
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Box(
                        modifier = Modifier
                            .size(136.dp)
                            .clip(CircleShape)
                            .background(orbColor.copy(alpha = 0.18f))
                            .clickable { onStartOrStopVoice() },
                        contentAlignment = Alignment.Center
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(
                                imageVector = if (state.voiceState == VoiceState.IDLE) Icons.Default.MicOff else Icons.Default.Mic,
                                contentDescription = "Voice Orb",
                                tint = orbColor,
                                modifier = Modifier.size(44.dp)
                            )
                            Text(
                                text = state.voiceState.name,
                                color = orbColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }

                    if (state.interimSpeech.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text("“${state.interimSpeech}”", color = EmeraldMic, fontSize = 13.sp)
                    }

                    Spacer(Modifier.height(12.dp))
                    Text(state.lastDmText, color = Color.White, fontSize = 15.sp)

                    Spacer(Modifier.height(14.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(onClick = onTogglePause, modifier = Modifier.weight(1f)) {
                            Text(if (state.voiceState == VoiceState.PAUSED) "Resume" else "Pause", maxLines = 1)
                        }
                        Button(
                            onClick = onEndTurn,
                            enabled = camp.combat.active && !state.busy,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("End Turn", maxLines = 1)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(onClick = onRecap, modifier = Modifier.weight(1f)) {
                            Text("Recap")
                        }
                        OutlinedButton(onClick = onRepeat, modifier = Modifier.weight(1f)) {
                            Text("Repeat")
                        }
                    }
                }
            }
        }

        // Combat Economy & Initiative
        val activeComb = camp.combat.activeCombatant
        if (camp.combat.active && activeComb != null) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Turn Economy — ${activeComb.name}", fontWeight = FontWeight.Bold, color = LanternGold)
                        Text(
                            "Action: ${if (activeComb.turnEconomy.actionUsed) "Used" else "Ready"}  •  " +
                                "Bonus: ${if (activeComb.turnEconomy.bonusActionUsed) "Used" else "Ready"}  •  " +
                                "Move: ${activeComb.turnEconomy.movementRemainingFt}/${activeComb.turnEconomy.movementMaxFt} ft  •  " +
                                "Rx: ${if (activeComb.turnEconomy.reactionAvailable) "Ready" else "Spent"}",
                            color = Color(0xFFCBD5E1),
                            fontSize = 13.sp
                        )
                        if (!state.unusedEconomyHint.isNullOrBlank()) {
                            Text(state.unusedEconomyHint, color = EmeraldMic, fontSize = 12.sp)
                        }
                        Text("Rolls: ${state.lastRollSummary}", color = Color(0xFF94A3B8), fontSize = 12.sp)
                    }
                }
            }
        }

        // Manual / Keyboard fallback
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = typedInput,
                    onValueChange = { typedInput = it },
                    placeholder = { Text("Speak or type action...") },
                    modifier = Modifier.weight(1f),
                    singleLine = true
                )
                if (state.manualRollOverride) {
                    OutlinedTextField(
                        value = manualRollText,
                        onValueChange = { manualRollText = it },
                        placeholder = { Text("d20") },
                        modifier = Modifier.size(width = 70.dp, height = 56.dp),
                        singleLine = true
                    )
                }
                Button(
                    enabled = typedInput.isNotBlank() && !state.busy,
                    onClick = {
                        val rollNum = manualRollText.trim().toIntOrNull()
                        val msg = typedInput.trim()
                        typedInput = ""
                        manualRollText = ""
                        onSendText(msg, rollNum)
                    }
                ) {
                    Text("Send")
                }
            }
        }

        items(state.transcript.takeLast(10).reversed()) { entry ->
            Card(
                colors = CardDefaults.cardColors(containerColor = SlateCard),
                shape = RoundedCornerShape(14.dp)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(entry.speakerName, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = LanternGold)
                    Text(entry.content, color = Color.White, fontSize = 14.sp)
                    if (!entry.rollSummary.isNullOrBlank()) {
                        Text("Dice: ${entry.rollSummary}", color = EmeraldMic, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun CampaignsTab(
    state: DriveUiState,
    onLaunchAdventure: (String, List<String>) -> Unit,
    onCreateCustom: (String, String, List<String>) -> Unit,
    onResumeCampaign: (String) -> Unit
) {
    val selectedIds = remember { mutableStateListOf<String>() }
    if (selectedIds.isEmpty() && state.characters.isNotEmpty()) {
        selectedIds.addAll(state.characters.take(2).map { it.id })
    }
    var showCustom by remember { mutableStateOf(false) }
    var customTitle by remember { mutableStateOf("") }
    var customPremise by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Party for New Adventures", fontWeight = FontWeight.Bold, color = LanternGold, fontSize = 16.sp)
            Spacer(Modifier.height(6.dp))
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                state.characters.forEach { ch ->
                    val checked = selectedIds.contains(ch.id)
                    Card(
                        colors = CardDefaults.cardColors(
                            containerColor = if (checked) Color(0xFF292111) else SlateCard
                        ),
                        modifier = Modifier.fillMaxWidth().clickable {
                            if (checked) selectedIds.remove(ch.id) else selectedIds.add(ch.id)
                        }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("${ch.name} (${ch.classLabel})", color = Color.White, fontWeight = FontWeight.SemiBold)
                            Text(if (checked) "Selected" else "Tap to add", color = if (checked) LanternGold else Color.Gray, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        if (state.campaigns.isNotEmpty()) {
            item {
                Text("Saved Drives", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 18.sp)
            }
            items(state.campaigns) { camp ->
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(camp.title, fontWeight = FontWeight.Bold, color = Color.White, fontSize = 16.sp)
                        Text(camp.location, color = EmeraldMic, fontSize = 12.sp)
                        Spacer(Modifier.height(8.dp))
                        Button(onClick = { onResumeCampaign(camp.id) }) {
                            Text("Resume Drive (with Recap)")
                        }
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Starter 5.5e One-Shots", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 18.sp)
                TextButton(onClick = { showCustom = true }) { Text("+ Custom") }
            }
        }

        items(state.adventures) { adv ->
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("${adv.recommendedLevels} • ~${adv.estimatedDriveMinutes} min", color = LanternGold, fontSize = 12.sp)
                    Text(adv.title, fontWeight = FontWeight.Bold, color = Color.White, fontSize = 17.sp)
                    Text(adv.subtitle, color = Color(0xFF94A3B8), fontSize = 13.sp)
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            val party = selectedIds.toList().ifEmpty { state.characters.take(2).map { it.id } }
                            onLaunchAdventure(adv.id, party)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = EmeraldMic, contentColor = Obsidian)
                    ) {
                        Text("Start Drive", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }

    if (showCustom) {
        AlertDialog(
            onDismissRequest = { showCustom = false },
            title = { Text("New Custom Campaign") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = customTitle, onValueChange = { customTitle = it }, label = { Text("Title") })
                    OutlinedTextField(value = customPremise, onValueChange = { customPremise = it }, label = { Text("Premise") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    val party = selectedIds.toList().ifEmpty { state.characters.take(2).map { it.id } }
                    onCreateCustom(customTitle.ifBlank { "Custom Road Quest" }, customPremise, party)
                    showCustom = false
                }) { Text("Launch") }
            },
            dismissButton = { TextButton(onClick = { showCustom = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun PartyTab(
    state: DriveUiState,
    onImportDdb: (String, String, (String) -> Unit) -> Unit,
    onCreateChar: (String, String, String, Int, Int, Int, (String) -> Unit) -> Unit
) {
    var showDdbDialog by remember { mutableStateOf(false) }
    var showCreateDialog by remember { mutableStateOf(false) }
    var statusBanner by remember { mutableStateOf<String?>(null) }

    var ddbUrl by remember { mutableStateOf("") }
    var ddbPlayer by remember { mutableStateOf("Driver") }

    var cName by remember { mutableStateOf("") }
    var cPlayer by remember { mutableStateOf("Driver") }
    var cClass by remember { mutableStateOf("Fighter") }
    var cLevel by remember { mutableStateOf("3") }
    var cHp by remember { mutableStateOf("28") }
    var cAc by remember { mutableStateOf("16") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { showDdbDialog = true }, modifier = Modifier.weight(1f)) {
                    Text("Import D&D Beyond")
                }
                OutlinedButton(onClick = { showCreateDialog = true }, modifier = Modifier.weight(1f)) {
                    Text("New Character")
                }
            }
            if (!statusBanner.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(statusBanner!!, color = EmeraldMic, fontSize = 13.sp)
            }
        }

        items(state.characters) { ch ->
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("${ch.name} (${ch.source.uppercase()})", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 16.sp)
                    Text("Lv ${ch.level} ${ch.species} ${ch.classLabel} • Player: ${ch.playerName}", color = Color(0xFF94A3B8), fontSize = 13.sp)
                    Text("HP ${ch.currentHp}/${ch.maxHp} • AC ${ch.ac} • Speed ${ch.speedFt} ft", color = LanternGold, fontSize = 13.sp)
                    if (ch.bonusActions.isNotEmpty()) {
                        Text("Bonus Actions: ${ch.bonusActions.joinToString(", ")}", color = EmeraldMic, fontSize = 12.sp)
                    }
                }
            }
        }
    }

    if (showDdbDialog) {
        AlertDialog(
            onDismissRequest = { showDdbDialog = false },
            title = { Text("Import Public D&D Beyond Sheet") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = ddbUrl,
                        onValueChange = { ddbUrl = it },
                        label = { Text("Character URL or Numeric ID") }
                    )
                    OutlinedTextField(
                        value = ddbPlayer,
                        onValueChange = { ddbPlayer = it },
                        label = { Text("Player Name") }
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    onImportDdb(ddbUrl, ddbPlayer) { msg -> statusBanner = msg }
                    showDdbDialog = false
                }) { Text("Import") }
            },
            dismissButton = { TextButton(onClick = { showDdbDialog = false }) { Text("Cancel") } }
        )
    }

    if (showCreateDialog) {
        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("Create 5.5e Character") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(value = cName, onValueChange = { cName = it }, label = { Text("Name") })
                    OutlinedTextField(value = cPlayer, onValueChange = { cPlayer = it }, label = { Text("Player") })
                    OutlinedTextField(value = cClass, onValueChange = { cClass = it }, label = { Text("Class") })
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(value = cLevel, onValueChange = { cLevel = it }, label = { Text("Lv") }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = cHp, onValueChange = { cHp = it }, label = { Text("HP") }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = cAc, onValueChange = { cAc = it }, label = { Text("AC") }, modifier = Modifier.weight(1f))
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onCreateChar(
                        cName.ifBlank { "Traveler" },
                        cPlayer.ifBlank { "Player" },
                        cClass.ifBlank { "Fighter" },
                        cLevel.toIntOrNull() ?: 3,
                        cHp.toIntOrNull() ?: 25,
                        cAc.toIntOrNull() ?: 15
                    ) { msg -> statusBanner = msg }
                    showCreateDialog = false
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showCreateDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun SettingsTab(
    state: DriveUiState,
    onUpdateUrl: (String) -> Unit,
    onTestConnection: () -> Unit,
    onSaveSettings: (String, String, String, String, String, Boolean) -> Unit
) {
    var serverUrl by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var provider by remember(state.settings.provider) { mutableStateOf(state.settings.provider) }
    var geminiKey by remember { mutableStateOf("") }
    var openaiKey by remember { mutableStateOf("") }
    var voiceMode by remember(state.voiceMode) { mutableStateOf(state.voiceMode) }
    var wakeWord by remember(state.wakeWord) { mutableStateOf(state.wakeWord) }
    var manualRoll by remember(state.manualRollOverride) { mutableStateOf(state.manualRollOverride) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Backend Server URL", fontWeight = FontWeight.Bold, color = LanternGold)
                    Text("Use http://10.0.2.2:3001 on Emulator, your Mac LAN IP on Wi-Fi, or your Render HTTPS URL.", color = Color(0xFF94A3B8), fontSize = 12.sp)
                    OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onUpdateUrl(serverUrl) }) { Text("Save & Connect") }
                        OutlinedButton(onClick = onTestConnection) {
                            Text(if (state.connected) "Connected ✓" else "Test")
                        }
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("AI DM & Voice Settings", fontWeight = FontWeight.Bold, color = LanternGold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("demo", "gemini", "openai").forEach { p ->
                            OutlinedButton(
                                onClick = { provider = p },
                                border = BorderStroke(1.dp, if (provider == p) LanternGold else Color.Gray)
                            ) {
                                Text(p.uppercase(), color = if (provider == p) LanternGold else Color.White)
                            }
                        }
                    }
                    OutlinedTextField(value = geminiKey, onValueChange = { geminiKey = it }, label = { Text("Gemini API Key (optional)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = openaiKey, onValueChange = { openaiKey = it }, label = { Text("OpenAI API Key (optional)") }, modifier = Modifier.fillMaxWidth())

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { voiceMode = "conversational" },
                            border = BorderStroke(1.dp, if (voiceMode == "conversational") EmeraldMic else Color.Gray)
                        ) { Text("Conversational") }
                        OutlinedButton(
                            onClick = { voiceMode = "wake_word" },
                            border = BorderStroke(1.dp, if (voiceMode == "wake_word") EmeraldMic else Color.Gray)
                        ) { Text("Wake-Word") }
                    }
                    OutlinedTextField(value = wakeWord, onValueChange = { wakeWord = it }, label = { Text("Wake Phrase") }, modifier = Modifier.fillMaxWidth())
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Allow Manual Roll Override", color = Color.White)
                        Switch(checked = manualRoll, onCheckedChange = { manualRoll = it })
                    }
                    Button(
                        onClick = { onSaveSettings(provider, geminiKey, openaiKey, voiceMode, wakeWord, manualRoll) },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Save Server Settings")
                    }
                }
            }
        }
    }
}
