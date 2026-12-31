package com.nguyentaiphat.mussy.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.audio.WidgetStateStore
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class MussyWidgetActionReceiver : BroadcastReceiver() {

    @Inject lateinit var playbackController: PlaybackController

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val pendingResult = goAsync()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        scope.launch {
            try {
                when (action) {
                    WidgetStateStore.ACTION_WIDGET_TOGGLE_PLAY -> playbackController.togglePlayPause()
                    WidgetStateStore.ACTION_WIDGET_NEXT -> playbackController.skipNext()
                    WidgetStateStore.ACTION_WIDGET_PREV -> playbackController.skipPrevious()
                    WidgetStateStore.ACTION_REFRESH_WIDGETS -> Unit
                }
                MussyWidgetUpdater.updateAll(context.applicationContext)
            } finally {
                pendingResult.finish()
            }
        }
    }
}
