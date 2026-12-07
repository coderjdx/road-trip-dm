package com.roadsidedm.app

import android.app.Application
import com.roadsidedm.app.voice.HandsFreeVoiceController

class RoadsideApplication : Application() {
    lateinit var voiceController: HandsFreeVoiceController
        private set

    override fun onCreate() {
        super.onCreate()
        voiceController = HandsFreeVoiceController(applicationContext)
    }
}
