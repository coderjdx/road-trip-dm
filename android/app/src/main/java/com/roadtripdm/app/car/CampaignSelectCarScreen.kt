package com.roadtripdm.app.car

import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.SectionedItemList
import androidx.car.app.model.Template
import androidx.lifecycle.lifecycleScope
import com.roadtripdm.app.voice.HandsFreeVoiceController
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class CampaignSelectCarScreen(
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
        val builder = ListTemplate.Builder()
            .setTitle("Road Trip DM — Adventures")
            .setHeaderAction(Action.APP_ICON)

        if (!state.connected) {
            val offlineList = ItemList.Builder()
                .addItem(
                    Row.Builder()
                        .setTitle("Reconnect to DM Server")
                        .addText(state.errorMessage ?: "Server: ${state.serverUrl}")
                        .setOnClickListener { controller.refreshAll() }
                        .build()
                )
                .build()
            return builder.setSingleList(offlineList).build()
        }

        if (state.campaigns.isNotEmpty()) {
            val savedBuilder = ItemList.Builder()
            state.campaigns.take(3).forEach { camp ->
                savedBuilder.addItem(
                    Row.Builder()
                        .setTitle(camp.title)
                        .addText("Resume: ${camp.location}")
                        .setOnClickListener {
                            controller.resumeCampaign(camp.id) {
                                screenManager.push(ActiveDriveCarScreen(carContext, controller))
                            }
                        }
                        .build()
                )
            }
            builder.addSectionedList(SectionedItemList.create(savedBuilder.build(), "Saved Drives"))
        }

        val advBuilder = ItemList.Builder()
        val defaultParty = state.characters.take(2).map { it.id }
        state.adventures.take(3).forEach { adv ->
            advBuilder.addItem(
                Row.Builder()
                    .setTitle(adv.title)
                    .addText("${adv.recommendedLevels} • ${adv.estimatedDriveMinutes} min")
                    .setOnClickListener {
                        controller.launchAdventure(adv.id, defaultParty) {
                            screenManager.push(ActiveDriveCarScreen(carContext, controller))
                        }
                    }
                    .build()
            )
        }
        builder.addSectionedList(SectionedItemList.create(advBuilder.build(), "Starter One-Shots"))

        return builder.build()
    }
}
