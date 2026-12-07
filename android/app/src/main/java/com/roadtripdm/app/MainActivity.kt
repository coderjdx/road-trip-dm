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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.roadtripdm.app.model.CharacterSummary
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

private enum class AppScreen {
    WELCOME,
    CONTINUE,
    NEW_ADVENTURE,
    CHARACTERS,
    CHARACTER_SHEET,
    DRIVE,
    HELP,
    SETTINGS
}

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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RoadTripPhoneApp(controller: HandsFreeVoiceController) {
    val state by controller.uiState.collectAsState()
    var screen by remember { mutableStateOf(AppScreen.WELCOME) }
    var selectedCharacterId by remember { mutableStateOf<String?>(null) }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            controller.startHandsFree()
        }
    }

    Scaffold(
        containerColor = Obsidian,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = SlateCard,
                    titleContentColor = Color.White
                ),
                navigationIcon = {
                    if (screen != AppScreen.WELCOME) {
                        IconButton(onClick = {
                            screen = if (screen == AppScreen.CHARACTER_SHEET) AppScreen.CHARACTERS else AppScreen.WELCOME
                        }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = LanternGold)
                        }
                    }
                },
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable { screen = AppScreen.WELCOME }
                    ) {
                        Text("Road Trip ", fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                        Text("DM", fontWeight = FontWeight.ExtraBold, fontSize = 19.sp, color = LanternGold)
                    }
                },
                actions = {
                    if (state.activeCampaign != null && screen != AppScreen.DRIVE) {
                        TextButton(onClick = { screen = AppScreen.DRIVE }) {
                            Text("Drive", color = EmeraldMic, fontWeight = FontWeight.Bold)
                        }
                    }
                    IconButton(onClick = { screen = AppScreen.HELP }) {
                        Icon(Icons.AutoMirrored.Filled.HelpOutline, contentDescription = "Help", tint = Color(0xFFCBD5E1))
                    }
                    IconButton(onClick = { screen = AppScreen.SETTINGS }) {
                        Icon(Icons.Default.Settings, contentDescription = "Settings", tint = Color(0xFFCBD5E1))
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = SlateCard) {
                NavigationBarItem(
                    selected = screen == AppScreen.WELCOME || screen == AppScreen.CONTINUE || screen == AppScreen.NEW_ADVENTURE,
                    onClick = { screen = AppScreen.WELCOME },
                    icon = { Icon(Icons.Default.Home, contentDescription = "Home") },
                    label = { Text("Home") }
                )
                NavigationBarItem(
                    selected = screen == AppScreen.DRIVE,
                    onClick = { screen = AppScreen.DRIVE },
                    icon = { Icon(Icons.Default.DirectionsCar, contentDescription = "Drive") },
                    label = { Text("Drive") }
                )
                NavigationBarItem(
                    selected = screen == AppScreen.CHARACTERS || screen == AppScreen.CHARACTER_SHEET,
                    onClick = { screen = AppScreen.CHARACTERS },
                    icon = { Icon(Icons.Default.Group, contentDescription = "Heroes") },
                    label = { Text("Heroes") }
                )
                NavigationBarItem(
                    selected = screen == AppScreen.HELP,
                    onClick = { screen = AppScreen.HELP },
                    icon = { Icon(Icons.AutoMirrored.Filled.HelpOutline, contentDescription = "Help") },
                    label = { Text("Help") }
                )
            }
        }
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when (screen) {
                AppScreen.WELCOME -> WelcomeScreen(
                    state = state,
                    onContinue = { screen = AppScreen.CONTINUE },
                    onResumeLatest = { id -> controller.resumeCampaign(id) { screen = AppScreen.DRIVE } },
                    onReturnActive = { screen = AppScreen.DRIVE },
                    onNewAdventure = { screen = AppScreen.NEW_ADVENTURE },
                    onManageCharacters = { screen = AppScreen.CHARACTERS },
                    onOpenHelp = { screen = AppScreen.HELP },
                    onOpenSettings = { screen = AppScreen.SETTINGS },
                    onRefresh = { controller.refreshAll() }
                )
                AppScreen.CONTINUE -> ContinueScreen(
                    state = state,
                    onResume = { id -> controller.resumeCampaign(id) { screen = AppScreen.DRIVE } },
                    onNewAdventure = { screen = AppScreen.NEW_ADVENTURE }
                )
                AppScreen.NEW_ADVENTURE -> NewAdventureScreen(
                    state = state,
                    onManageCharacters = { screen = AppScreen.CHARACTERS },
                    onLaunchAdventure = { advId, partyIds ->
                        controller.launchAdventure(advId, partyIds) { screen = AppScreen.DRIVE }
                    },
                    onCreateCustom = { title, premise, partyIds ->
                        controller.createCustomCampaign(title, premise, partyIds) { screen = AppScreen.DRIVE }
                    }
                )
                AppScreen.CHARACTERS -> PartyTab(
                    state = state,
                    onViewSheet = { id ->
                        selectedCharacterId = id
                        screen = AppScreen.CHARACTER_SHEET
                    },
                    onImportDdb = { url, player, cb -> controller.importDndBeyond(url, player, cb) },
                    onCreateChar = { name, player, cls, lvl, hp, ac, cb ->
                        controller.createCharacter(name, player, cls, lvl, hp, ac, cb)
                    }
                )
                AppScreen.CHARACTER_SHEET -> {
                    val ch = state.characters.firstOrNull { it.id == selectedCharacterId }
                    if (ch != null) {
                        CharacterSheetScreen(
                            character = ch,
                            onBack = { screen = AppScreen.CHARACTERS }
                        )
                    } else {
                        screen = AppScreen.CHARACTERS
                    }
                }
                AppScreen.DRIVE -> DriveTab(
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
                    onChooseAdventure = { screen = AppScreen.NEW_ADVENTURE }
                )
                AppScreen.HELP -> HelpScreen()
                AppScreen.SETTINGS -> SettingsTab(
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
private fun WelcomeScreen(
    state: DriveUiState,
    onContinue: () -> Unit,
    onResumeLatest: (String) -> Unit,
    onReturnActive: () -> Unit,
    onNewAdventure: () -> Unit,
    onManageCharacters: () -> Unit,
    onOpenHelp: () -> Unit,
    onOpenSettings: () -> Unit,
    onRefresh: () -> Unit
) {
    val latest = state.campaigns.firstOrNull()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Hero Card
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = SlateCard),
                border = BorderStroke(1.dp, LanternGold.copy(alpha = 0.35f)),
                shape = RoundedCornerShape(22.dp)
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Text(
                        "D&D 5.5e • HANDS-FREE VOICE DM",
                        color = LanternGold,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.sp
                    )
                    Spacer(Modifier.height(6.dp))
                    Text("Welcome to Road Trip DM", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Pick up a saved drive, launch a new adventure with your pre-made heroes, or manage your character roster.",
                        color = Color(0xFF94A3B8),
                        fontSize = 14.sp
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            if (state.connected) "Server Connected • ${state.settings.provider.uppercase()} DM"
                            else "Connecting to server...",
                            color = if (state.connected) EmeraldMic else Color(0xFFFBBF24),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (!state.connected) {
                            TextButton(onClick = onRefresh) { Text("Retry") }
                        }
                    }
                }
            }
        }

        // Active Drive Resume Banner
        if (state.activeCampaign != null) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF062E24)),
                    border = BorderStroke(1.dp, EmeraldMic),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth().clickable { onReturnActive() }
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("ACTIVE DRIVE LOADED", color = EmeraldMic, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Text(state.activeCampaign.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        }
                        Button(
                            onClick = onReturnActive,
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldMic, contentColor = Obsidian)
                        ) {
                            Text("Resume", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Primary Option 1: Continue Saved Adventure
        item {
            WelcomeActionCard(
                icon = Icons.Default.History,
                accent = LanternGold,
                badge = "${state.campaigns.size} Saved",
                title = "Continue Saved Adventure",
                subtitle = if (latest != null) "Latest: ${latest.title} (${latest.location})" else "Resume any ongoing drive with a spoken recap.",
                buttonLabel = if (latest != null) "Resume Latest Drive" else "Browse Saved Drives",
                onPrimaryClick = { if (latest != null) onResumeLatest(latest.id) else onContinue() },
                secondaryLabel = if (latest != null) "All Saved Drives" else null,
                onSecondaryClick = if (latest != null) onContinue else null
            )
        }

        // Primary Option 2: Create New Adventure
        item {
            WelcomeActionCard(
                icon = Icons.Default.Explore,
                accent = EmeraldMic,
                badge = "Guided Setup",
                title = "Create New Adventure",
                subtitle = "Pick a starter road-trip one-shot or custom premise, then add characters you created beforehand.",
                buttonLabel = "Set Up New Adventure",
                onPrimaryClick = onNewAdventure
            )
        }

        // Primary Option 3: Manage Characters
        item {
            WelcomeActionCard(
                icon = Icons.Default.Group,
                accent = Color(0xFF38BDF8),
                badge = "${state.characters.size} Heroes",
                title = "Manage Characters",
                subtitle = "Build custom 5.5e heroes, browse the 5 pre-made characters, or import public sheets from D&D Beyond.",
                buttonLabel = "Open Character Roster",
                onPrimaryClick = onManageCharacters
            )
        }

        // Secondary Help & Settings
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onOpenHelp,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Icon(Icons.AutoMirrored.Filled.HelpOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Help & Basics")
                }
                OutlinedButton(
                    onClick = onOpenSettings,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Icon(Icons.Default.Settings, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("AI & Voice")
                }
            }
        }
    }
}

@Composable
private fun WelcomeActionCard(
    icon: ImageVector,
    accent: Color,
    badge: String,
    title: String,
    subtitle: String,
    buttonLabel: String,
    onPrimaryClick: () -> Unit,
    secondaryLabel: String? = null,
    onSecondaryClick: (() -> Unit)? = null
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = SlateCard),
        border = BorderStroke(1.dp, Color(0xFF1E293B)),
        shape = RoundedCornerShape(20.dp)
    ) {
        Column(modifier = Modifier.padding(18.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(28.dp))
                Text(badge, color = accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(10.dp))
            Text(title, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(subtitle, color = Color(0xFF94A3B8), fontSize = 13.sp)
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = onPrimaryClick,
                    colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Obsidian),
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(buttonLabel, fontWeight = FontWeight.Bold)
                }
                if (secondaryLabel != null && onSecondaryClick != null) {
                    OutlinedButton(
                        onClick = onSecondaryClick,
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text(secondaryLabel)
                    }
                }
            }
        }
    }
}

@Composable
private fun ContinueScreen(
    state: DriveUiState,
    onResume: (String) -> Unit,
    onNewAdventure: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Continue Saved Adventure", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text("Resuming speaks a “Previously on…” recap automatically.", color = Color(0xFF94A3B8), fontSize = 13.sp)
        }

        if (state.campaigns.isEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Text("No Saved Drives Yet", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 16.sp)
                        Spacer(Modifier.height(6.dp))
                        Text("Start a new adventure and your progress will appear here automatically.", color = Color(0xFF94A3B8), fontSize = 13.sp)
                        Spacer(Modifier.height(12.dp))
                        Button(onClick = onNewAdventure) { Text("Create New Adventure") }
                    }
                }
            }
        } else {
            items(state.campaigns) { camp ->
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(18.dp)) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            if (camp.combat.active) "IN COMBAT • ROUND ${camp.combat.round}" else camp.location.uppercase(),
                            color = LanternGold,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(camp.title, fontWeight = FontWeight.Bold, color = Color.White, fontSize = 18.sp)
                        if (camp.summaryRecap.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(camp.summaryRecap, color = Color(0xFFCBD5E1), fontSize = 13.sp, maxLines = 3)
                        }
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = { onResume(camp.id) },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Default.PlayArrow, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Resume Drive (with Recap)", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NewAdventureScreen(
    state: DriveUiState,
    onManageCharacters: () -> Unit,
    onLaunchAdventure: (String, List<String>) -> Unit,
    onCreateCustom: (String, String, List<String>) -> Unit
) {
    var setupStep by remember { mutableStateOf(1) }
    var useCustom by remember { mutableStateOf(false) }
    var levelFilter by remember { mutableStateOf(0) }
    var selectedAdvId by remember(state.adventures) {
        mutableStateOf(state.adventures.firstOrNull()?.id.orEmpty())
    }
    val filteredAdventures = remember(state.adventures, levelFilter) {
        if (levelFilter == 0) state.adventures else state.adventures.filter { it.recommendedLevel == levelFilter }
    }
    var customTitle by remember { mutableStateOf("") }
    var customPremise by remember { mutableStateOf("") }
    val selectedIds = remember { mutableStateListOf<String>() }
    if (selectedIds.isEmpty() && state.characters.isNotEmpty()) {
        selectedIds.addAll(state.characters.take(2).map { it.id })
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                if (setupStep == 1) "Step 1 of 2: Choose Adventure" else "Step 2 of 2: Add Pre-Created Heroes",
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
        }

        if (setupStep == 1) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { useCustom = false },
                        border = BorderStroke(1.dp, if (!useCustom) LanternGold else Color.Gray),
                        modifier = Modifier.weight(1f)
                    ) { Text("Starter One-Shots", color = if (!useCustom) LanternGold else Color.White) }
                    OutlinedButton(
                        onClick = { useCustom = true },
                        border = BorderStroke(1.dp, if (useCustom) LanternGold else Color.Gray),
                        modifier = Modifier.weight(1f)
                    ) { Text("Custom Story", color = if (useCustom) LanternGold else Color.White) }
                }
            }

            if (!useCustom) {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf(0, 1, 3, 5, 6, 8, 9)) { lvl ->
                            val selected = levelFilter == lvl
                            OutlinedButton(
                                onClick = {
                                    levelFilter = lvl
                                    if (lvl != 0) {
                                        state.adventures.firstOrNull { it.recommendedLevel == lvl }?.let {
                                            selectedAdvId = it.id
                                        }
                                    }
                                },
                                border = BorderStroke(1.dp, if (selected) EmeraldMic else Color.Gray),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    if (lvl == 0) "All" else "Lv $lvl",
                                    fontSize = 12.sp,
                                    color = if (selected) EmeraldMic else Color.White
                                )
                            }
                        }
                    }
                }
                items(filteredAdventures) { adv ->
                    val picked = selectedAdvId == adv.id
                    Card(
                        colors = CardDefaults.cardColors(containerColor = if (picked) Color(0xFF292111) else SlateCard),
                        border = BorderStroke(1.dp, if (picked) LanternGold else Color(0xFF1E293B)),
                        modifier = Modifier.fillMaxWidth().clickable { selectedAdvId = adv.id }
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text("Level ${adv.recommendedLevel} • ~${adv.estimatedDriveMinutes} min", color = LanternGold, fontSize = 12.sp)
                            Text(adv.title, fontWeight = FontWeight.Bold, color = Color.White, fontSize = 17.sp)
                            Text(adv.subtitle, color = Color(0xFF94A3B8), fontSize = 13.sp)
                        }
                    }
                }
            } else {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = SlateCard)) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedTextField(
                                value = customTitle,
                                onValueChange = { customTitle = it },
                                label = { Text("Adventure Title") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = customPremise,
                                onValueChange = { customPremise = it },
                                label = { Text("Premise / Opening Hook") },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }

            item {
                Button(
                    onClick = { setupStep = 2 },
                    enabled = if (useCustom) customTitle.isNotBlank() else selectedAdvId.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Next: Select Party (${selectedIds.size})", fontWeight = FontWeight.Bold)
                }
            }
        } else {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Tap heroes to add (${selectedIds.size} selected):", color = Color(0xFF94A3B8), fontSize = 13.sp)
                    TextButton(onClick = onManageCharacters) {
                        Text("Manage Heroes →", color = Color(0xFF38BDF8))
                    }
                }
            }

            items(state.characters) { ch ->
                val checked = selectedIds.contains(ch.id)
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = if (checked) Color(0xFF062E24) else SlateCard
                    ),
                    border = BorderStroke(1.dp, if (checked) EmeraldMic else Color(0xFF1E293B)),
                    modifier = Modifier.fillMaxWidth().clickable {
                        if (checked) selectedIds.remove(ch.id) else selectedIds.add(ch.id)
                    }
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${ch.name} (${ch.classLabel})", color = Color.White, fontWeight = FontWeight.Bold)
                            Text("HP ${ch.maxHp} • AC ${ch.ac} • Player: ${ch.playerName}", color = Color(0xFF94A3B8), fontSize = 12.sp)
                        }
                        if (checked) {
                            Icon(Icons.Default.CheckCircle, contentDescription = "Selected", tint = EmeraldMic)
                        }
                    }
                }
            }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick = { setupStep = 1 }, modifier = Modifier.weight(1f)) {
                        Text("← Back")
                    }
                    Button(
                        enabled = selectedIds.isNotEmpty() && !state.busy,
                        onClick = {
                            val party = selectedIds.toList()
                            if (useCustom) {
                                onCreateCustom(customTitle.trim(), customPremise.trim(), party)
                            } else {
                                onLaunchAdventure(selectedAdvId, party)
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = EmeraldMic, contentColor = Obsidian),
                        modifier = Modifier.weight(2f)
                    ) {
                        Text("Start Hands-Free Drive", fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun HelpScreen() {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Help & How to Play", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text("Road Trip DM basics for hands-free D&D 5.5e.", color = Color(0xFF94A3B8), fontSize = 13.sp)
        }

        item {
            HelpCard(
                title = "1. Getting Started",
                body = "• Manage Heroes first: build custom 5.5e characters, pick from 5 pre-mades, or import public sheets from D&DBeyond.com.\n" +
                    "• Create or Continue an Adventure from the Home screen.\n" +
                    "• Once Drive Mode starts, tap the Voice Orb once to begin the hands-free voice loop."
            )
        }
        item {
            HelpCard(
                title = "2. Voice Commands While Driving",
                body = "• \"Pause DM\" / \"Hold on\" — pause for car conversation.\n" +
                    "• \"Hey DM\" / \"Resume DM\" — wake the DM back up.\n" +
                    "• \"End turn\" / \"That's my turn\" — skip remaining Bonus Action or Movement.\n" +
                    "• \"Recap\" — hear a \"Previously on...\" summary.\n" +
                    "• \"Repeat\" — hear the DM's last line again."
            )
        }
        item {
            HelpCard(
                title = "3. D&D 5.5e Rules & Dice",
                body = "• The app rolls all dice automatically by default (you can enable Manual Roll Override in Settings).\n" +
                    "• After your Action, the DM follows up if you still have unused Bonus Actions or Movement.\n" +
                    "• When a Reaction triggers (like Shield or Opportunity Attack), the DM pauses and asks if you want to use it."
            )
        }
        item {
            HelpCard(
                title = "4. Android Auto One-Time Setup",
                body = "• On your phone, open Settings → Android Auto.\n" +
                    "• Tap Version 10 times to enable Developer Mode.\n" +
                    "• Open ⋮ → Developer settings → check Unknown sources."
            )
        }
    }
}

@Composable
private fun HelpCard(title: String, body: String) {
    Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(18.dp)) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(title, fontWeight = FontWeight.Bold, color = LanternGold, fontSize = 16.sp)
            Spacer(Modifier.height(6.dp))
            Text(body, color = Color(0xFFE2E8F0), fontSize = 13.sp, lineHeight = 19.sp)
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
            Text("No Active Drive", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = LanternGold)
            Spacer(Modifier.height(8.dp))
            Text(
                if (state.connected) "Start a new adventure or resume a saved one from Home."
                else "Connecting to ${state.serverUrl}...",
                color = Color(0xFF94A3B8)
            )
            Spacer(Modifier.height(20.dp))
            Button(onClick = onChooseAdventure) {
                Text("Set Up New Adventure", fontWeight = FontWeight.Bold)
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
private fun PartyTab(
    state: DriveUiState,
    onViewSheet: (String) -> Unit,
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
            Text("Manage Characters", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text("Create or import heroes here, then add them when starting an adventure.", color = Color(0xFF94A3B8), fontSize = 13.sp)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { showDdbDialog = true }, modifier = Modifier.weight(1f)) {
                    Text("Import D&D Beyond")
                }
                OutlinedButton(onClick = { showCreateDialog = true }, modifier = Modifier.weight(1f)) {
                    Text("New 5.5e Hero")
                }
            }
            if (!statusBanner.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(statusBanner!!, color = EmeraldMic, fontSize = 13.sp)
            }
        }

        items(state.characters) { ch ->
            Card(
                colors = CardDefaults.cardColors(containerColor = SlateCard),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth().clickable { onViewSheet(ch.id) }
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("${ch.name} (${ch.source.uppercase()})", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 16.sp)
                    Text("Lv ${ch.level} ${ch.species} ${ch.classLabel} • Player: ${ch.playerName}", color = Color(0xFF94A3B8), fontSize = 13.sp)
                    Text("HP ${ch.currentHp}/${ch.maxHp} • AC ${ch.ac} • Speed ${ch.speedFt} ft", color = LanternGold, fontSize = 13.sp)
                    if (ch.bonusActions.isNotEmpty()) {
                        Text("Bonus Actions: ${ch.bonusActions.joinToString(", ")}", color = EmeraldMic, fontSize = 12.sp)
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(onClick = { onViewSheet(ch.id) }, modifier = Modifier.fillMaxWidth()) {
                        Text("View Full Character Sheet", fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
                    Text("Set Character Privacy to Public on dndbeyond.com first.", fontSize = 12.sp, color = Color(0xFF94A3B8))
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
                    Text("Pre-configured for https://road-trip-dm.onrender.com.", color = Color(0xFF94A3B8), fontSize = 12.sp)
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

private val SKILL_ABILITIES_55E = listOf(
    "Acrobatics" to "dex",
    "Animal Handling" to "wis",
    "Arcana" to "int",
    "Athletics" to "str",
    "Deception" to "cha",
    "History" to "int",
    "Insight" to "wis",
    "Intimidation" to "cha",
    "Investigation" to "int",
    "Medicine" to "wis",
    "Nature" to "int",
    "Perception" to "wis",
    "Performance" to "cha",
    "Persuasion" to "cha",
    "Religion" to "int",
    "Sleight of Hand" to "dex",
    "Stealth" to "dex",
    "Survival" to "wis"
)

private fun fmtSigned(n: Int): String = if (n >= 0) "+$n" else "$n"
private fun abMod(score: Int): Int = kotlin.math.floor((score - 10) / 2.0).toInt()

@Composable
private fun CharacterSheetScreen(
    character: CharacterSummary,
    onBack: () -> Unit
) {
    val percMod = abMod(character.abilities["wis"] ?: 10) + when {
        character.skillExpertise.any { it.equals("Perception", true) } -> character.proficiencyBonus * 2
        character.skillProficiencies.any { it.equals("Perception", true) } -> character.proficiencyBonus
        else -> 0
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = SlateCard),
                border = BorderStroke(1.dp, LanternGold.copy(alpha = 0.4f)),
                shape = RoundedCornerShape(18.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            when (character.source) {
                                "premade" -> "PRE-MADE 5.5E"
                                "dndbeyond" -> "D&D BEYOND${character.dndBeyondId?.let { " #$it" } ?: ""}"
                                else -> "CUSTOM 5.5E"
                            },
                            color = LanternGold,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                        TextButton(onClick = onBack) { Text("← Roster") }
                    }
                    Text(character.name, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                    Text(
                        "Lv ${character.level} ${character.species} • ${character.classLabel} • ${character.background}",
                        color = Color(0xFFCBD5E1),
                        fontSize = 13.sp
                    )
                    Text("Player: ${character.playerName}", color = EmeraldMic, fontSize = 12.sp)
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "HP ${character.currentHp}/${character.maxHp}" +
                            (if (character.tempHp > 0) " (+${character.tempHp} Temp)" else "") +
                            " • AC ${character.ac} • Init ${fmtSigned(character.initiativeBonus)} • Speed ${character.speedFt}ft",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                    Text(
                        "Prof Bonus ${fmtSigned(character.proficiencyBonus)} • Passive Perception ${10 + percMod} • Bloodied ≤${character.maxHp / 2}",
                        color = Color(0xFF94A3B8),
                        fontSize = 12.sp
                    )
                }
            }
        }

        // Abilities & Saves
        item {
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Ability Scores & Saving Throws", fontWeight = FontWeight.Bold, color = LanternGold)
                    listOf("str", "dex", "con", "int", "wis", "cha").chunked(3).forEach { rowKeys ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            rowKeys.forEach { key ->
                                val score = character.abilities[key] ?: 10
                                val mod = abMod(score)
                                val saveProf = character.savingThrowProficiencies.contains(key)
                                val saveMod = mod + if (saveProf) character.proficiencyBonus else 0
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = Obsidian),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Text(key.uppercase(), fontSize = 11.sp, color = Color(0xFF94A3B8), fontWeight = FontWeight.Bold)
                                        Text("$score (${fmtSigned(mod)})", fontSize = 14.sp, color = Color.White, fontWeight = FontWeight.Bold)
                                        Text(
                                            "Save ${fmtSigned(saveMod)}${if (saveProf) " •" else ""}",
                                            fontSize = 11.sp,
                                            color = if (saveProf) EmeraldMic else Color(0xFF64748B)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Weapons
        if (character.weapons.isNotEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Weapons & 2024 Mastery", fontWeight = FontWeight.Bold, color = LanternGold)
                        character.weapons.forEach { w ->
                            Text(
                                "• ${w.name}: ${fmtSigned(w.attackBonus)} to hit, ${w.damageDice} ${w.damageType}" +
                                    (w.mastery?.let { " [Mastery: $it]" } ?: ""),
                                color = Color.White,
                                fontSize = 13.sp
                            )
                        }
                    }
                }
            }
        }

        // Features
        if (character.features.isNotEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Features & Turn Economy", fontWeight = FontWeight.Bold, color = LanternGold)
                        character.features.forEach { f ->
                            val tag = when (f.actionType) {
                                "bonus_action" -> "[BONUS]"
                                "reaction" -> "[REACTION]"
                                "action" -> "[ACTION]"
                                else -> "[TRAIT]"
                            }
                            Column {
                                Text("$tag ${f.name}", color = if (f.actionType == "bonus_action") EmeraldMic else Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                if (f.summary.isNotBlank()) {
                                    Text(f.summary, color = Color(0xFF94A3B8), fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Spells & Slots
        if (character.spells.isNotEmpty() || character.spellSlots.isNotEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Spellcasting & Slots", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8))
                        if (character.spellSlots.isNotEmpty()) {
                            Text(
                                character.spellSlots.joinToString(" • ") { "Lv ${it.level}: ${it.max - it.used}/${it.max}" },
                                color = LanternGold,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        character.spells.forEach { s ->
                            Text(
                                "• ${s.name} (${if (s.level == 0) "Cantrip" else "Lv ${s.level}"}, ${s.castingTime.replace('_', ' ')})" +
                                    if (s.concentration) " [Conc]" else "",
                                color = Color.White,
                                fontSize = 13.sp
                            )
                        }
                    }
                }
            }
        }

        // 18 Skills
        item {
            Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Skills (• Prof, ★ Expertise)", fontWeight = FontWeight.Bold, color = LanternGold)
                    SKILL_ABILITIES_55E.forEach { (skillName, ab) ->
                        val isExpert = character.skillExpertise.any { it.equals(skillName, true) }
                        val isProf = character.skillProficiencies.any { it.equals(skillName, true) }
                        val total = abMod(character.abilities[ab] ?: 10) + when {
                            isExpert -> character.proficiencyBonus * 2
                            isProf -> character.proficiencyBonus
                            else -> 0
                        }
                        val mark = when {
                            isExpert -> "★"
                            isProf -> "•"
                            else -> "○"
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                "$mark $skillName (${ab.uppercase()})",
                                color = if (isExpert || isProf) Color.White else Color(0xFF94A3B8),
                                fontSize = 13.sp
                            )
                            Text(
                                fmtSigned(total),
                                color = if (isExpert) LanternGold else if (isProf) EmeraldMic else Color(0xFF94A3B8),
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                        }
                    }
                }
            }
        }

        // Inventory & Notes
        if (character.inventory.isNotEmpty() || character.notes.isNotBlank()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = SlateCard), shape = RoundedCornerShape(16.dp)) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Equipment & Notes", fontWeight = FontWeight.Bold, color = LanternGold)
                        character.inventory.forEach { item ->
                            Text(
                                "• ${item.name}" + (if (item.quantity > 1) " ×${item.quantity}" else "") +
                                    (if (item.bonusActionUsable) " [Bonus Action]" else ""),
                                color = Color.White,
                                fontSize = 13.sp
                            )
                        }
                        if (character.notes.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(character.notes, color = Color(0xFF94A3B8), fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}
