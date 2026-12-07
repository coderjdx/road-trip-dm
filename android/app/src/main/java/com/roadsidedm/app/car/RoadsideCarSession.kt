package com.roadsidedm.app.car

import android.content.Intent
import androidx.car.app.Screen
import androidx.car.app.Session
import com.roadsidedm.app.RoadsideApplication

class RoadsideCarSession : Session() {
    override fun onCreateScreen(intent: Intent): Screen {
        val controller = (carContext.applicationContext as RoadsideApplication).voiceController
        return if (controller.uiState.value.activeCampaign != null) {
            ActiveDriveCarScreen(carContext, controller)
        } else {
            CampaignSelectCarScreen(carContext, controller)
        }
    }
}
