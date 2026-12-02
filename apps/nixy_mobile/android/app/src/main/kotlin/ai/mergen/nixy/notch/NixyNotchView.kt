package ai.mergen.nixy.notch

import android.animation.ValueAnimator
import android.content.Context
import android.content.Intent
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.util.TypedValue
import android.view.*
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import ai.mergen.nixy.MainActivity

class NixyNotchView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    // Cyberpunk Colors
    companion object {
        const val COLOR_BG = 0xFF0B0D13.toInt()
        const val COLOR_CYAN = 0xFFFF3056.toInt()   // ad eski; deger Mergen kirmizisi
        const val COLOR_AMBER = 0xFFFFB800.toInt()
        const val COLOR_EYE = 0xFF28D9EC.toInt()          // orijinal Nixy gozu
        const val COLOR_ALERT_RED = 0xFFFF3056.toInt()
        const val COLOR_CRIMSON = 0xFFFF5A36.toInt()
        const val COLOR_EMERALD = 0xFF00FF9D.toInt()
        const val COLOR_TEXT_MUTED = 0xFF8A99AD.toInt()
    }

    private val dp = context.resources.displayMetrics.density
    private fun dp(v: Float) = (v * dp).toInt()

    private var isExpanded = false
    private var currentMood = "idle" // idle, work, alert, happy
    private var currentTask: String? = null
    private var pendingCount = 0
    private var latestApprovalId: Int? = null
    private var latestApprovalTool: String? = null

    // Notch Dimensions
    private val compactWidth = dp(140f)
    private val compactHeight = dp(36f)
    private val expandedWidth = dp(330f)
    private val expandedHeight = dp(88f)

    // UI Elements
    private val pillContainer: LinearLayout
    private val compactLayout: LinearLayout
    private val expandedLayout: LinearLayout

    private val eyesView: NixyEyesView
    private val statusText: TextView
    private val statusDot: View

    private val expandedTitle: TextView
    private val expandedSubtitle: TextView
    private val btnApprove: TextView
    private val btnReject: TextView
    var onRejectClicked: ((Int) -> Unit)? = null
    private val btnOpen: TextView

    private val bgDrawable: GradientDrawable

    // Drag / Touch coordinates
    private var initialX = 0
    private var initialY = 0
    private var initialTouchX = 0f
    private var initialTouchY = 0f
    private var isDragging = false

    var onPositionChanged: ((Int, Int) -> Unit)? = null
    var onApproveClicked: ((Int) -> Unit)? = null
    var onLongPress: (() -> Unit)? = null
    private var longPressed = false
    private val longPressRunnable = Runnable {
        longPressed = true
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        onLongPress?.invoke()
    }

    init {
        clipChildren = false
        clipToPadding = false

        bgDrawable = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(18f).toFloat()
            setColor(COLOR_BG)
            setStroke(dp(1.5f), COLOR_CYAN)
        }

        pillContainer = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = bgDrawable
            gravity = Gravity.CENTER
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
            layoutParams = LayoutParams(compactWidth, compactHeight).apply {
                gravity = Gravity.CENTER_HORIZONTAL or Gravity.TOP
            }
        }

        // --- 1. Compact Layout ---
        compactLayout = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        }

        eyesView = NixyEyesView(context).apply {
            layoutParams = LinearLayout.LayoutParams(dp(22f), dp(14f)).apply {
                marginEnd = dp(6f)
            }
        }

        statusText = TextView(context).apply {
            text = "Nixy"
            textSize = 11f
            setTextColor(Color.WHITE)
            typeface = Typeface.MONOSPACE
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f)
        }

        statusDot = View(context).apply {
            val dotDraw = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(COLOR_CYAN)
            }
            background = dotDraw
            layoutParams = LinearLayout.LayoutParams(dp(7f), dp(7f)).apply {
                marginStart = dp(6f)
            }
        }

        compactLayout.addView(eyesView)
        compactLayout.addView(statusText)
        compactLayout.addView(statusDot)

        // --- 2. Expanded Layout ---
        expandedLayout = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
            setPadding(dp(4f), dp(2f), dp(4f), dp(2f))
        }

        // Top Row: Title + Collapse Icon
        val expTopRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
        }

        expandedTitle = TextView(context).apply {
            text = "MERGEN MASAÜSTÜ ONAY"
            textSize = 10f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(COLOR_CYAN)
            layoutParams = LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f)
        }

        val btnCollapse = TextView(context).apply {
            text = "✕"
            textSize = 13f
            setTextColor(COLOR_TEXT_MUTED)
            setPadding(dp(6f), dp(2f), dp(6f), dp(2f))
            setOnClickListener { collapse() }
        }

        expTopRow.addView(expandedTitle)
        expTopRow.addView(btnCollapse)

        // Middle Row: Subtitle / Command details
        expandedSubtitle = TextView(context).apply {
            text = "Bekleyen onay yok"
            textSize = 11f
            setTextColor(Color.WHITE)
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(2f)
                bottomMargin = dp(6f)
            }
        }

        // Bottom Row: Actions
        val expActionsRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            layoutParams = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
        }

        btnOpen = TextView(context).apply {
            text = "AÇ / DETAY"
            textSize = 10f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(COLOR_CYAN)
            background = GradientDrawable().apply {
                cornerRadius = dp(4f).toFloat()
                setStroke(dp(1f), COLOR_CYAN)
                setColor(0x22FF3056)
            }
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
            setOnClickListener {
                launchApp()
                collapse()
            }
            layoutParams = LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginEnd = dp(8f)
            }
        }

        btnApprove = TextView(context).apply {
            text = "ONAYLA"
            textSize = 10f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(COLOR_BG)
            background = GradientDrawable().apply {
                cornerRadius = dp(4f).toFloat()
                setColor(COLOR_EMERALD)
            }
            setPadding(dp(12f), dp(4f), dp(12f), dp(4f))
            setOnClickListener {
                val id = latestApprovalId
                if (id != null) {
                    onApproveClicked?.invoke(id)
                    text = "ONAYLANDI ✓"
                    Handler(Looper.getMainLooper()).postDelayed({ collapse() }, 800)
                } else {
                    launchApp()
                }
            }
        }

        expActionsRow.addView(btnOpen)
        btnReject = TextView(context).apply {
            text = "REDDET"
            textSize = 10f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(COLOR_CRIMSON)
            background = GradientDrawable().apply { cornerRadius = dp(4f).toFloat(); setStroke(dp(1f), COLOR_CRIMSON) }
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
            visibility = View.GONE
            setOnClickListener {
                val id = latestApprovalId
                if (id != null) { onRejectClicked?.invoke(id); text = "REDDEDİLDİ"; Handler(Looper.getMainLooper()).postDelayed({ collapse(); text = "REDDET" }, 800) }
            }
            layoutParams = LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { marginEnd = dp(8f) }
        }
        expActionsRow.addView(btnReject)
        expActionsRow.addView(btnApprove)

        expandedLayout.addView(expTopRow)
        expandedLayout.addView(expandedSubtitle)
        expandedLayout.addView(expActionsRow)

        pillContainer.addView(compactLayout)
        pillContainer.addView(expandedLayout)
        addView(pillContainer)

        setupTouchEvents()
    }

    private fun setupTouchEvents() {
        pillContainer.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = (layoutParams as? WindowManager.LayoutParams)?.x ?: 0
                    initialY = (layoutParams as? WindowManager.LayoutParams)?.y ?: 0
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    isDragging = false
                    longPressed = false
                    removeCallbacks(longPressRunnable); postDelayed(longPressRunnable, 450)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - initialTouchX).toInt()
                    val dy = (event.rawY - initialTouchY).toInt()
                    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                        isDragging = true
                        removeCallbacks(longPressRunnable)
                        onPositionChanged?.invoke(initialX + dx, initialY + dy)
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    removeCallbacks(longPressRunnable)
                    if (!isDragging && !longPressed && event.action == MotionEvent.ACTION_UP) {
                        if (isExpanded) {
                            collapse()
                        } else {
                            expand()
                        }
                    }
                    true
                }
                else -> false
            }
        }
    }

    /** Yerel yoklamadan gelen onay sayisi; ruh hali ve gorev metni Flutter'dan gelenle korunur. */
    fun setApprovals(count: Int, id: Int?, tool: String?) {
        if (count == pendingCount && id == latestApprovalId) return
        updateState(currentMood, currentTask, count, id, tool)
    }

    fun updateState(
        mood: String,
        task: String?,
        approvalsCount: Int,
        approvalId: Int? = null,
        approvalTool: String? = null
    ) {
        post {
            currentMood = mood
            currentTask = task
            pendingCount = approvalsCount
            latestApprovalId = approvalId
            latestApprovalTool = approvalTool

            eyesView.setMood(mood)

            // Accent color based on mood / status
            val accentColor = when {
                pendingCount > 0 -> COLOR_CRIMSON
                mood == "work" -> COLOR_AMBER
                mood == "happy" -> COLOR_EMERALD
                else -> COLOR_CYAN
            }

            bgDrawable.setStroke(dp(1.5f), accentColor)
            (statusDot.background as? GradientDrawable)?.setColor(accentColor)

            if (pendingCount > 0) {
                statusText.text = "$pendingCount Onay!"
                statusText.setTextColor(COLOR_CRIMSON)
                expandedTitle.text = "ONAY BEKLİYOR (#$approvalId)"
                expandedTitle.setTextColor(COLOR_CRIMSON)
                expandedSubtitle.text = approvalTool ?: "Mergen masaüstü işlem onayı"
                btnApprove.visibility = View.VISIBLE
                btnReject.visibility = View.VISIBLE
                btnApprove.text = "ONAYLA"

                // Auto-expand on new critical approval!
                if (!isExpanded) {
                    expand()
                }
            } else {
                statusText.text = task ?: "Nixy Hazır"
                statusText.setTextColor(Color.WHITE)
                expandedTitle.text = "MERGEN MASAÜSTÜ"
                expandedTitle.setTextColor(accentColor)
                expandedSubtitle.text = task ?: "Sistem beklemede (Görev yok)"
                btnApprove.visibility = View.GONE
                btnReject.visibility = View.GONE
            }
        }
    }

    fun expand() {
        if (isExpanded) return
        isExpanded = true
        compactLayout.visibility = View.GONE
        expandedLayout.visibility = View.VISIBLE

        animateDimensions(compactWidth, expandedWidth, compactHeight, expandedHeight, 14f)
    }

    fun collapse() {
        if (!isExpanded) return
        isExpanded = false
        expandedLayout.visibility = View.GONE
        compactLayout.visibility = View.VISIBLE

        animateDimensions(expandedWidth, compactWidth, expandedHeight, compactHeight, 18f)
    }

    private fun animateDimensions(fromW: Int, toW: Int, fromH: Int, toH: Int, targetRadiusDp: Float) {
        val anim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 260
            interpolator = OvershootInterpolator(1.1f)
            addUpdateListener { va ->
                val f = va.animatedFraction
                val w = (fromW + (toW - fromW) * f).toInt()
                val h = (fromH + (toH - fromH) * f).toInt()
                val r = dp(18f - (18f - targetRadiusDp) * f).toFloat()

                bgDrawable.cornerRadius = r
                val lp = pillContainer.layoutParams
                lp.width = w
                lp.height = h
                pillContainer.layoutParams = lp
            }
        }
        anim.start()
    }

    private fun launchApp() {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        context.startActivity(intent)
    }

    // --- Embedded Cute Animated Nixy Vector Eyes ---
    class NixyEyesView(context: Context) : View(context) {
        private val eyePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_EYE
            style = Paint.Style.FILL
        }
        private var blinkScale = 1f
        private var eyeOffsetX = 0f
        private val handler = Handler(Looper.getMainLooper())

        init {
            scheduleBlink()
        }

        fun setMood(mood: String) {
            eyePaint.color = when (mood) {
                "alert" -> COLOR_ALERT_RED
                "work" -> COLOR_AMBER
                "happy" -> COLOR_EMERALD
                else -> COLOR_EYE
            }
            invalidate()
        }

        private fun scheduleBlink() {
            handler.postDelayed({
                triggerBlink()
                scheduleBlink()
            }, (3000..6000).random().toLong())
        }

        private fun triggerBlink() {
            val anim = ValueAnimator.ofFloat(1f, 0.1f, 1f).apply {
                duration = 180
                interpolator = DecelerateInterpolator()
                addUpdateListener {
                    blinkScale = it.animatedValue as Float
                    invalidate()
                }
            }
            eyeOffsetX = (-2..2).random().toFloat()
            anim.start()
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat()
            val h = height.toFloat()

            val eyeW = w * 0.28f
            val eyeH = (h * 0.7f) * blinkScale
            val cy = h / 2f

            // Left Eye
            val leftCx = w * 0.28f + eyeOffsetX
            canvas.drawOval(leftCx - eyeW / 2, cy - eyeH / 2, leftCx + eyeW / 2, cy + eyeH / 2, eyePaint)

            // Right Eye
            val rightCx = w * 0.72f + eyeOffsetX
            canvas.drawOval(rightCx - eyeW / 2, cy - eyeH / 2, rightCx + eyeW / 2, cy + eyeH / 2, eyePaint)
        }
    }
}
