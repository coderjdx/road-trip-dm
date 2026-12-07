package com.roadtripdm.app.car

import android.content.Intent
import androidx.car.app.Screen
import androidx.car.app.Session
import com.roadtripdm.app.RoadTripApplication

class RoadTripCarSession : Session() {
    override fun onCreateScreen(intent: Intent): Screen {
        val controller = (carContext.applicationContext as RoadTripApplication).voiceController
        return if (controller.uiState.value.activeCampaign != null) {
            ActiveDriveCarScreen(carContext, controller)
        } else {
            CampaignSelectCarScreen(carContext, controller)
        }
    }
}
