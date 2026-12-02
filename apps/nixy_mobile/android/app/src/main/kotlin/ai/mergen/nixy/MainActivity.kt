package ai.mergen.nixy

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import ai.mergen.nixy.notch.NixyApi
import ai.mergen.nixy.notch.NixyNotchService
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterFragmentActivity() {

    companion object {
        const val CHANNEL_NOTCH = "ai.mergen.nixy/notch"
    }

    private var methodChannel: MethodChannel? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        methodChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL_NOTCH).apply {
            setMethodCallHandler { call, result ->
                when (call.method) {
                    "hasOverlayPermission" -> {
                        val hasPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            Settings.canDrawOverlays(this@MainActivity)
                        } else {
                            true
                        }
                        result.success(hasPerm)
                    }
                    "requestOverlayPermission" -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            val intent = Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:$packageName")
                            )
                            startActivity(intent)
                        }
                        result.success(true)
                    }
                    "startNotch" -> {
                        val hasPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            Settings.canDrawOverlays(this@MainActivity)
                        } else {
                            true
                        }
                        if (hasPerm) {
                            // Bildirim eylemleri (Sor/Not al/Onayla) ve kaplamadan sesli komut icin izinler; ilk acilista sorulur.
                            val need = ArrayList<String>()
                            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) need.add(android.Manifest.permission.POST_NOTIFICATIONS)
                            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) need.add(android.Manifest.permission.RECORD_AUDIO)
                            if (need.isNotEmpty()) requestPermissions(need.toTypedArray(), 7)
                            val intent = Intent(this@MainActivity, NixyNotchService::class.java)
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                startForegroundService(intent)
                            } else {
                                startService(intent)
                            }
                            result.success(true)
                        } else {
                            result.success(false)
                        }
                    }
                    "saveNotchAuth" -> {
                        NixyApi.save(
                            this@MainActivity,
                            call.argument<String>("host") ?: "",
                            call.argument<Int>("port") ?: 3000,
                            call.argument<String>("cookie"),
                            call.argument<String>("csrf")
                        )
                        result.success(true)
                    }
                    "stopNotch" -> {
                        val intent = Intent(this@MainActivity, NixyNotchService::class.java)
                        stopService(intent)
                        result.success(true)
                    }
                    "isNotchRunning" -> {
                        result.success(NixyNotchService.isRunning)
                    }
                    "setNotchPreset" -> {
                        val preset = call.argument<String>("preset") ?: "redmi_hyperos"
                        NixyNotchService.applyPreset(preset)
                        result.success(true)
                    }
                    "updateNotchState" -> {
                        val mood = call.argument<String>("mood") ?: "idle"
                        val task = call.argument<String>("task")
                        val pendingApprovals = call.argument<Int>("pendingApprovals") ?: 0
                        val approvalId = call.argument<Int>("approvalId")
                        val approvalTool = call.argument<String>("approvalTool")

                        NixyNotchService.updateState(
                            mood = mood,
                            task = task,
                            pendingApprovals = pendingApprovals,
                            approvalId = approvalId,
                            approvalTool = approvalTool
                        )
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
        }

        NixyNotchService.onActionCallback = { action, data ->
            runOnUiThread {
                methodChannel?.invokeMethod("onNotchAction", mapOf("action" to action, "data" to data))
            }
        }
    }
}
