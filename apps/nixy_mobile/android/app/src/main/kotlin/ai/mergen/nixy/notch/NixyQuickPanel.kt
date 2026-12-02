package ai.mergen.nixy.notch

import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/**
 * Cenik uzun basinca acilan hizli eylem paneli: not, hatirlatici, yapilacak ve medya tuslari.
 * Arkadaki uygulama yerinde kalir. Dogrudan bilgisayardaki /api/mobile/... uclarina konusur.
 */
class NixyQuickPanel(context: Context, private val onClose: () -> Unit) : LinearLayout(context) {
    private val dp = context.resources.displayMetrics.density
    private fun dp(v: Int) = (v * dp).toInt()

    private val kinds = listOf("note" to "Not", "remind" to "Hatırlatıcı", "todo" to "Yapılacak", "ask" to "Sor")
    private val whens = listOf("w_1h" to "1 saat", "w_eve" to "Bu akşam", "w_tom" to "Yarın")
    private var kind = "note"
    private var whenKey = "w_1h"

    private val input = EditText(context)
    private val status = TextView(context)
    private val nowPlaying = TextView(context)
    private val playPause = TextView(context)
    private val kindViews = HashMap<String, TextView>()
    private val whenViews = HashMap<String, TextView>()
    private val whenRow = LinearLayout(context)
    private val reply = TextView(context)
    private val recorder = NixyRecorder(context)
    private val micBtn = TextView(context)
    private lateinit var saveBtn: TextView

    init {
        orientation = VERTICAL
        setPadding(dp(14), dp(12), dp(14), dp(12))
        background = GradientDrawable().apply {
            setColor(0xF2080C13.toInt()); cornerRadius = dp(18).toFloat(); setStroke(dp(1), NixyNotchView.COLOR_CYAN)
        }
        val header = LinearLayout(context).apply { orientation = HORIZONTAL }
        header.addView(label("HIZLI EYLEMLER", 11f, NixyNotchView.COLOR_CYAN, bold = true), LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        header.addView(btn("✕", 16f) { onClose() })
        addView(header)

        val tabs = LinearLayout(context).apply { orientation = HORIZONTAL }
        kinds.forEach { (k, name) -> val v = chip(name) { select(k) }; kindViews[k] = v; tabs.addView(v) }
        addView(tabs, lp(top = 8))

        input.apply {
            setTextColor(0xFFF0F4F8.toInt()); setHintTextColor(NixyNotchView.COLOR_TEXT_MUTED); textSize = 14f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            imeOptions = EditorInfo.IME_ACTION_SEND; maxLines = 4
            background = GradientDrawable().apply { setColor(0xFF12161F.toInt()); cornerRadius = dp(8).toFloat() }
            setPadding(dp(10), dp(8), dp(10), dp(8))
            setOnEditorActionListener { _, a, _ -> if (a == EditorInfo.IME_ACTION_SEND) { save(); true } else false }
        }
        addView(input, lp(top = 8))

        whens.forEach { (k, name) -> val v = chip(name) { whenKey = k; paint() }; whenViews[k] = v; whenRow.addView(v) }
        addView(whenRow, lp(top = 6))

        val actions = LinearLayout(context).apply { orientation = HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL }
        micBtn.apply { text = "🎤"; textSize = 20f; setPadding(dp(14), dp(6), dp(14), dp(6)); setOnClickListener { toggleMic() }
            background = GradientDrawable().apply { setColor(0xFF12161F.toInt()); cornerRadius = dp(8).toFloat() } }
        actions.addView(micBtn)
        saveBtn = btn("KAYDET", 13f, NixyNotchView.COLOR_CYAN, filled = true) { save() }
        actions.addView(saveBtn, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply { leftMargin = dp(8) })
        addView(actions, lp(top = 8))
        status.apply { textSize = 12f; setTextColor(NixyNotchView.COLOR_EMERALD) }
        addView(status, lp(top = 4))
        reply.apply { textSize = 13f; setTextColor(0xFFF0F4F8.toInt()); maxLines = 8; movementMethod = android.text.method.ScrollingMovementMethod(); visibility = View.GONE }
        addView(reply, lp(top = 4))

        nowPlaying.apply { textSize = 12f; setTextColor(NixyNotchView.COLOR_TEXT_MUTED); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }
        addView(nowPlaying, lp(top = 10))
        val mediaRow = LinearLayout(context).apply { orientation = HORIZONTAL; gravity = android.view.Gravity.CENTER }
        mediaRow.addView(btn("⏮", 22f) { media("previous") })
        playPause.apply { text = "⏯"; textSize = 26f; setTextColor(NixyNotchView.COLOR_CYAN); setPadding(dp(22), dp(4), dp(22), dp(4)); setOnClickListener { media("play_pause") } }
        mediaRow.addView(playPause)
        mediaRow.addView(btn("⏭", 22f) { media("next") })
        addView(mediaRow)
        paint(); refreshGlance()
        isFocusableInTouchMode = true
    }

    private fun lp(top: Int = 0) = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) }
    private fun label(t: String, size: Float, color: Int, bold: Boolean = false) = TextView(context).apply {
        text = t; textSize = size; setTextColor(color); if (bold) typeface = Typeface.DEFAULT_BOLD; letterSpacing = 0.12f
    }
    private fun btn(t: String, size: Float, color: Int = 0xFFF0F4F8.toInt(), filled: Boolean = false, click: () -> Unit) = TextView(context).apply {
        text = t; textSize = size; setTextColor(if (filled) 0xFF010305.toInt() else color); gravity = android.view.Gravity.CENTER
        setPadding(dp(14), dp(8), dp(14), dp(8))
        if (filled) background = GradientDrawable().apply { setColor(color); cornerRadius = dp(8).toFloat() }
        setOnClickListener { click() }
    }
    private fun chip(t: String, click: () -> Unit) = TextView(context).apply {
        text = t; textSize = 12f; setPadding(dp(10), dp(6), dp(10), dp(6)); setOnClickListener { click() }
        layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) }
    }
    private fun style(v: TextView, on: Boolean) {
        v.setTextColor(if (on) 0xFF010305.toInt() else 0xFFF0F4F8.toInt())
        v.background = GradientDrawable().apply { setColor(if (on) NixyNotchView.COLOR_CYAN else 0xFF12161F.toInt()); cornerRadius = dp(14).toFloat() }
    }
    private fun paint() {
        kindViews.forEach { (k, v) -> style(v, k == kind) }
        whenViews.forEach { (k, v) -> style(v, k == whenKey) }
        whenRow.visibility = if (kind == "remind") View.VISIBLE else View.GONE
        input.hint = when (kind) { "note" -> "Not yaz…"; "remind" -> "Neyi hatırlatayım…"; "ask" -> "Mergen'e bir şey sor…"; else -> "Yapılacak iş…" }
        if (::saveBtn.isInitialized) saveBtn.text = if (kind == "ask") "GÖNDER" else "KAYDET"
    }
    private fun select(k: String) { kind = k; paint(); input.requestFocus() }

    private fun say(msg: String, ok: Boolean) { status.text = msg; status.setTextColor(if (ok) NixyNotchView.COLOR_EMERALD else NixyNotchView.COLOR_CRIMSON) }

    private fun save() {
        val t = input.text.toString().trim()
        if (t.length < 2) { say("En az 2 karakter yazın.", false); return }
        if (kind == "ask") { ask(t, false); return }
        val body = JSONObject().put("kind", kind).put("text", t).apply { if (kind == "remind") put("when", whenKey) }
        say("Kaydediliyor…", true)
        NixyApi.request(context, "POST", "/api/mobile/quick", body) { r ->
            if (r.ok) { say("Kaydedildi.", true); input.setText(""); refreshGlance() } else say(r.error(), false)
        }
    }

    private fun ask(text: String, voice: Boolean) {
        say(if (voice) "Anlaşıldı: $text" else "Mergen düşünüyor…", true); reply.visibility = View.GONE
        NixyApi.command(context, text, voice) { r ->
            if (r.ok) { say(if (voice) "Anlaşıldı: $text" else "Yanıt:", true); reply.text = NixyApi.replyText(r); reply.visibility = View.VISIBLE; input.setText("") }
            else say(r.error(), false)
        }
    }

    private fun toggleMic() {
        if (recorder.isRecording) {
            micBtn.text = "🎤"; val wav = recorder.stop()
            if (wav == null) { say("Ses çok kısa, tekrar deneyin.", false); return }
            say("Dinleniyor…", true)
            NixyApi.raw(context, "POST", "/api/stt", wav, "audio/wav", emptyMap(), 60000) { r ->
                val text = r.json()?.optString("text").orEmpty().trim()
                if (r.ok && text.isNotEmpty()) { kind = "ask"; paint(); ask(text, true) } else say(if (r.ok) "Bir şey duyulmadı." else r.error(), false)
            }
        } else if (!recorder.hasPermission()) say("Mikrofon izni yok: önce Nixy uygulamasında mikrofona izin verin.", false)
        else if (recorder.start()) { micBtn.text = "⏹"; say("Dinliyorum… bitince tekrar dokunun.", true) }
        else say("Mikrofon başlatılamadı.", false)
    }

    private fun media(action: String) {
        NixyApi.request(context, "POST", "/api/mobile/media", JSONObject().put("action", action)) { r ->
            if (!r.ok) say(r.error(), false) else postDelayed({ refreshGlance() }, 700)
        }
    }

    private fun refreshGlance() {
        NixyApi.request(context, "GET", "/api/mobile/glance", null) { r ->
            val m = r.json()?.optJSONObject("media")
            if (r.ok && m != null) {
                val title = m.optString("title"); val artist = m.optString("artist")
                nowPlaying.text = if (artist.isEmpty()) title else "$title — $artist"
                playPause.text = if (m.optBoolean("playing")) "⏸" else "▶"
            } else if (r.ok) { nowPlaying.text = "Bilgisayarda çalan bir şey yok"; playPause.text = "⏯" }
            else if (!NixyApi.isPaired(context)) say("Önce uygulamadan eşleştirin.", false)
        }
    }

    override fun dispatchKeyEvent(e: KeyEvent): Boolean {
        if (e.keyCode == KeyEvent.KEYCODE_BACK && e.action == KeyEvent.ACTION_UP) { onClose(); return true }
        return super.dispatchKeyEvent(e)
    }

    fun release() { if (recorder.isRecording) recorder.stop() }

    fun focusInput() { input.requestFocus() }
}
