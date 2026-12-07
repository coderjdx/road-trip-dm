package com.roadsidedm.app.car

import android.content.Intent
import androidx.car.app.CarAppService
import androidx.car.app.Session
import androidx.car.app.validation.HostValidator

class RoadsideCarAppService : CarAppService() {
    override fun createHostValidator(): HostValidator {
        // Allows testing on Desktop Head Unit & Android Auto Developer Mode.
        // For Google Play production release, use HostValidator.Builder(applicationContext)
        // with R.array.hosts_allowlist_sample from androidx.car.app.
        return HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
    }

    override fun onCreateSession(): Session {
        return RoadsideCarSession()
    }
}
