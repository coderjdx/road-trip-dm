package com.roadtripdm.app

import android.app.Application
import com.roadtripdm.app.voice.HandsFreeVoiceController

class RoadTripApplication : Application() {
    lateinit var voiceController: HandsFreeVoiceController
        private set

    override fun onCreate() {
        super.onCreate()
        voiceController = HandsFreeVoiceController(applicationContext)
    }
}
