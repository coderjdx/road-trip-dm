package com.roadsidedm.app.car

import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.lifecycle.lifecycleScope
import com.roadsidedm.app.voice.HandsFreeVoiceController
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class InitiativeCarScreen(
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
        val camp = controller.uiState.value.activeCampaign
        val listBuilder = ItemList.Builder()

        if (camp?.combat?.active == true) {
            camp.combat.combatants.forEachIndexed { idx, comb ->
                val isTurn = idx == camp.combat.turnIndex
                val prefix = if (isTurn) "▶ " else ""
                val bloodiedTag = if (comb.bloodied && comb.currentHp > 0) " • BLOODIED" else ""
                listBuilder.addItem(
                    Row.Builder()
                        .setTitle("$prefix[${comb.initiative}] ${comb.name}$bloodiedTag")
                        .addText("HP ${comb.currentHp}/${comb.maxHp} • AC ${comb.ac} • Move ${comb.turnEconomy.movementRemainingFt}ft")
                        .build()
                )
            }
        } else {
            listBuilder.addItem(
                Row.Builder()
                    .setTitle("No Active Combat")
                    .addText("Initiative will appear automatically when combat begins.")
                    .build()
            )
        }

        return ListTemplate.Builder()
            .setTitle("Initiative & Turn Order")
            .setHeaderAction(Action.BACK)
            .setSingleList(listBuilder.build())
            .build()
    }
}
