package ai.mergen.nixy.notch

import android.app.*
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import ai.mergen.nixy.MainActivity

class NixyNotchService : Service() {

    companion object {
        const val CHANNEL_ID = "nixy_notch_channel"
        const val NOTIFICATION_ID = 202610
        const val PREFS_NAME = "nixy_notch_prefs"

        var isRunning = false
            private set

        private var instance: NixyNotchService? = null

        fun updateState(
            mood: String,
            task: String?,
            pendingApprovals: Int,
            approvalId: Int? = null,
            approvalTool: String? = null
        ) {
            instance?.notchView?.updateState(mood, task, pendingApprovals, approvalId, approvalTool)
        }

        fun applyPreset(preset: String) {
            instance?.setPreset(preset)
        }

        var onActionCallback: ((String, Map<String, Any?>) -> Unit)? = null
    }

    private var windowManager: WindowManager? = null
    private var notchView: NixyNotchView? = null
    private var layoutParams: WindowManager.LayoutParams? = null
    private var quickPanel: NixyQuickPanel? = null
    private val pollHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val notified = HashSet<Int>()
    private val poller = object : Runnable {
        override fun run() { pollApprovals(); pollHandler.postDelayed(this, 12000) }
    }

    /** Flutter acik olmasa da bekleyen onaylari yoklar: cenik kirmizi olur, kilit ekraninda Onayla/Reddet bildirimi cikar. */
    private fun pollApprovals() {
        if (!NixyApi.isPaired(this)) return
        NixyApi.request(this, "GET", "/api/approvals", null) { r ->
            if (!r.ok) return@request
            val arr = try { org.json.JSONArray(r.body) } catch (_: Exception) { return@request }
            var count = 0; var firstId: Int? = null; var firstTool: String? = null
            val live = HashSet<Int>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                if (o.optString("status") != "pending") continue
                val id = o.optInt("id", -1); if (id < 0) continue
                count++; live.add(id)
                if (firstId == null) { firstId = id; firstTool = o.optString("tool").ifEmpty { null } }
                if (notified.add(id)) NixyActions.approvalNotice(this, id, o.optString("tool").ifEmpty { null })
            }
            notified.filter { it !in live }.forEach { NixyActions.cancel(this, NixyActions.approvalNotifId(it)) }
            notified.retainAll(live)
            notchView?.setApprovals(count, firstId, firstTool)
        }
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        isRunning = true
        createNotificationChannel()
        NixyActions.ensureChannels(this)
        val micOk = androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED
        if (Build.VERSION.SDK_INT >= 29) {
            // Mikrofon izni verilmisse kaplamadan sesli komut icin 'microphone' turu de eklenir; yoksa eklenmez (yoksa Android 14 reddeder).
            var type = android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            if (micOk) type = type or android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            startForeground(NOTIFICATION_ID, buildNotification(), type)
        } else startForeground(NOTIFICATION_ID, buildNotification())
        setupOverlay()
        pollHandler.postDelayed(poller, 3000)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    private fun setupOverlay() {
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

        val statusBarHeight = getStatusBarHeight()
        // Redmi Note 14 Pro & HyperOS Island clearance: Place comfortably below front punch-hole
        val defaultTopMargin = if (statusBarHeight > 0) statusBarHeight + dp(2f) else dp(38f)

        val savedX = prefs.getInt("notch_x", 0)
        val savedY = prefs.getInt("notch_y", defaultTopMargin)

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        layoutParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            x = savedX
            y = savedY
        }

        notchView = NixyNotchView(this).apply {
            onPositionChanged = { newX, newY ->
                this@NixyNotchService.layoutParams?.let { lp ->
                    lp.x = newX
                    lp.y = Math.max(0, newY)
                    windowManager?.updateViewLayout(this@apply, lp)
                    prefs.edit().putInt("notch_x", lp.x).putInt("notch_y", lp.y).apply()
                }
            }
            onLongPress = { showQuickPanel() }
            onApproveClicked = { id -> NixyActions.decide(this@NixyNotchService, id, "approve") { msg -> NixyActions.result(this@NixyNotchService, "Onay", msg); pollApprovals() } }
            onRejectClicked = { id -> NixyActions.decide(this@NixyNotchService, id, "reject") { msg -> NixyActions.result(this@NixyNotchService, "Onay", msg); pollApprovals() } }
        }

        try {
            windowManager?.addView(notchView, layoutParams)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /** Cenige uzun basinca: not/hatirlatici/yapilacak + medya paneli. Arka plandaki uygulama yerinde kalir; yalniz klavye icin pencere odak alir. */
    private fun showQuickPanel() {
        if (quickPanel != null) { hideQuickPanel(); return }
        val wm = windowManager ?: return
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val top = (layoutParams?.y ?: dp(38f)) + dp(48f)
        val lp = WindowManager.LayoutParams(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(), WindowManager.LayoutParams.WRAP_CONTENT, type,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = top
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN or WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
        }
        val panel = NixyQuickPanel(this) { hideQuickPanel() }
        panel.setOnTouchListener { _, ev -> if (ev.action == android.view.MotionEvent.ACTION_OUTSIDE) { hideQuickPanel(); true } else false }
        try { wm.addView(panel, lp); quickPanel = panel } catch (e: Exception) { e.printStackTrace() }
    }

    private fun hideQuickPanel() {
        quickPanel?.let { it.release(); try { windowManager?.removeView(it) } catch (_: Exception) {} }
        quickPanel = null
    }

    fun setPreset(preset: String) {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val statusBarHeight = getStatusBarHeight()

        val targetY = when (preset) {
            "redmi_hyperos" -> if (statusBarHeight > 0) statusBarHeight + dp(4f) else dp(40f)
            "compact_top" -> dp(6f)
            else -> if (statusBarHeight > 0) statusBarHeight else dp(32f)
        }

        layoutParams?.let { lp ->
            lp.x = 0
            lp.y = targetY
            windowManager?.updateViewLayout(notchView, lp)
            prefs.edit().putInt("notch_x", 0).putInt("notch_y", targetY).apply()
        }
    }

    private fun getStatusBarHeight(): Int {
        var result = 0
        val resourceId = resources.getIdentifier("status_bar_height", "dimen", "android")
        if (resourceId > 0) {
            result = resources.getDimensionPixelSize(resourceId)
        }
        return result
    }

    private fun dp(v: Float): Int {
        return (v * resources.displayMetrics.density).toInt()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Nixy Mobil Çentik",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Nixy canlı çentik arka plan servisi"
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NixyActions.addReplyActions(this, NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Nixy Çentik Aktif")
            .setContentText("Redmi Note 14 Pro / HyperOS uyumlu canlı çentik izlemede.")
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)).build()
    }

    override fun onDestroy() {
        pollHandler.removeCallbacks(poller)
        hideQuickPanel()
        super.onDestroy()
        if (notchView != null && windowManager != null) {
            try {
                windowManager?.removeView(notchView)
            } catch (e: Exception) {}
        }
        instance = null
        isRunning = false
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
