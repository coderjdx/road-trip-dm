package com.roadtripdm.app.car

import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.CarColor
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.lifecycleScope
import com.roadtripdm.app.model.VoiceState
import com.roadtripdm.app.voice.HandsFreeVoiceController
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class ActiveDriveCarScreen(
    carContext: CarContext,
    private val controller: HandsFreeVoiceController
) : Screen(carContext) {

    init {
        lifecycleScope.launch {
            controller.uiState.collectLatest {
                invalidate()
            }
        }
    }

    override fun onGetTemplate(): Template {
        val state = controller.uiState.value
        val camp = state.activeCampaign
        val activeComb = camp?.combat?.activeCombatant
        val pendingRx = camp?.combat?.pendingReaction

        val voiceLabel = when (state.voiceState) {
            VoiceState.LISTENING -> "Listening"
            VoiceState.SPEAKING -> "DM Speaking"
            VoiceState.THINKING -> "Thinking"
            VoiceState.PAUSED -> "Paused"
            VoiceState.WAKE_WAIT -> "Wake: ${state.wakeWord}"
            VoiceState.ERROR -> "Mic Permission Needed"
            VoiceState.IDLE -> "Voice Idle"
        }

        val paneBuilder = Pane.Builder()

        // Row 1: Scene / Latest DM Narration
        paneBuilder.addRow(
            Row.Builder()
                .setTitle(if (camp != null) "${camp.location} ($voiceLabel)" else "Road Trip DM")
                .addText(state.lastDmText.take(160))
                .build()
        )

        // Row 2: Pending Reaction or 5.5e Turn Economy
        if (pendingRx != null) {
            paneBuilder.addRow(
                Row.Builder()
                    .setTitle("REACTION: ${pendingRx.targetName}")
                    .addText(pendingRx.triggerDescription.take(140))
                    .build()
            )
        } else if (camp?.combat?.active == true && activeComb != null) {
            val ecoText =
                "Act:${if (activeComb.turnEconomy.actionUsed) "Used" else "Ready"} • " +
                    "BA:${if (activeComb.turnEconomy.bonusActionUsed) "Used" else "Ready"} • " +
                    "Move:${activeComb.turnEconomy.movementRemainingFt}ft • " +
                    "Rx:${if (activeComb.turnEconomy.reactionAvailable) "Ready" else "Spent"}"
            paneBuilder.addRow(
                Row.Builder()
                    .setTitle("Turn: ${activeComb.name} (Rd ${camp.combat.round})")
                    .addText(ecoText)
                    .build()
            )
        } else {
            paneBuilder.addRow(
                Row.Builder()
                    .setTitle("Exploration Mode")
                    .addText("Speak your action, or say \"Pause DM\" for side talk.")
                    .build()
            )
        }

        // Row 3: Party / Combatant HP summary
        val hpSummary = if (camp?.combat?.active == true) {
            camp.combat.combatants.take(4).joinToString(" | ") {
                "${it.name.split(" ").first()}:${it.currentHp}/${it.maxHp}${if (it.bloodied) "*" else ""}"
            }
        } else {
            state.characters.take(3).joinToString(" | ") {
                "${it.name.split(" ").first()}:${it.currentHp}/${it.maxHp}"
            }
        }
        paneBuilder.addRow(
            Row.Builder()
                .setTitle("Status (* = Bloodied)")
                .addText(hpSummary.ifBlank { "Party ready" })
                .build()
        )

        // Row 4: Latest Dice Roll
        paneBuilder.addRow(
            Row.Builder()
                .setTitle("Dice Rolls")
                .addText(state.lastRollSummary.take(120))
                .build()
        )

        // Max 2 Actions in Pane
        if (pendingRx != null) {
            val rxChoice = pendingRx.availableReactions.firstOrNull() ?: "Reaction"
            paneBuilder.addAction(
                Action.Builder()
                    .setTitle("Use $rxChoice")
                    .setBackgroundColor(CarColor.RED)
                    .setOnClickListener { controller.resolveReaction(true, rxChoice) }
                    .build()
            )
            paneBuilder.addAction(
                Action.Builder()
                    .setTitle("Decline")
                    .setOnClickListener { controller.resolveReaction(false, null) }
                    .build()
            )
        } else {
            val voiceBtnTitle = when (state.voiceState) {
                VoiceState.IDLE, VoiceState.ERROR -> "Start Voice"
                VoiceState.PAUSED -> "Resume DM"
                else -> "Pause DM"
            }
            paneBuilder.addAction(
                Action.Builder()
                    .setTitle(voiceBtnTitle)
                    .setBackgroundColor(CarColor.GREEN)
                    .setOnClickListener { controller.togglePauseHandsFree() }
                    .build()
            )

            if (camp?.combat?.active == true) {
                paneBuilder.addAction(
                    Action.Builder()
                        .setTitle("End Turn")
                        .setOnClickListener { controller.endCurrentTurn() }
                        .build()
                )
            } else {
                paneBuilder.addAction(
                    Action.Builder()
                        .setTitle("Recap")
                        .setOnClickListener { controller.requestRecap() }
                        .build()
                )
            }
        }

        val actionStrip = ActionStrip.Builder()
            .addAction(
                Action.Builder()
                    .setTitle("Order")
                    .setOnClickListener {
                        screenManager.push(InitiativeCarScreen(carContext, controller))
                    }
                    .build()
            )
            .addAction(
                Action.Builder()
                    .setTitle(if (state.voiceMode == "wake_word") "Wake:ON" else "Wake:OFF")
                    .setOnClickListener { controller.toggleVoiceMode() }
                    .build()
            )
            .build()

        return PaneTemplate.Builder(paneBuilder.build())
            .setTitle(camp?.title ?: "Road Trip DM")
            .setHeaderAction(Action.BACK)
            .setActionStrip(actionStrip)
            .build()
    }
}
